/** 白板界面用的接口：读进度、开课、报告讲到哪、回答提问、插话、请导师接着准备。 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'

import { splitKey } from '../../model/course/types.js'
import { continueText, followThrough } from './resume.js'
import { trialFacts } from './trial.js'
import { artUrl, coverUrl } from './art.js'
import { prepAfter, progressOf, stepAt } from '../../model/lecture/guide.js'
import { TELL_LINES } from '../../model/lecture/retell.js'
import { LAB_INPUTS, CircledSchema, CursorSchema, LocaleSchema, QUESTION_MAX, SAFE_KEY, ToldLineSchema } from '../../model/lecture/schema.js'
import type { LectureView } from '../../model/lecture/types.js'
import type { AskEfforts } from './effort.js'
import type { Waits, WakeResult } from './prompt.js'
import { LectureError } from './store.js'
import type { LectureStore } from './store.js'

export const API_PREFIX = '/diagnostic-tutor/lecture'
const MAX_BODY = 64 * 1024

type Handler = (req: IncomingMessage, res: ServerResponse, peer?: unknown) => Promise<void>
export interface WebServerLike {
  register(route: { kind: 'prefix'; path: string; auth: 'required'; handler: Handler }): () => void
}
export interface HttpDeps {
  readonly store: LectureStore
  readonly log?: (message: string) => void
  /** 学习者正干等着的，带上 `waits`。 */
  readonly wake: (sessionId: string, text: string, waits?: Waits) => WakeResult
  readonly running: (sessionId: string) => boolean
  /** 这个会话还在教学模式。切走以后，迟到的进度报告不能再叫导师备课。 */
  readonly teaching?: (sessionId: string) => boolean
  /** 选了这一项，是不是在同一个知识点上又错了：是哪一个（`l3:2`），和要对导师说的话。不在一门课里就没有。 */
  readonly wrongAgain?: (key: string, segmentId: string, choice: string) => { readonly mends: string; readonly text: string } | undefined
  /** 学习者请导师补讲这一节的第几个知识点：它要是反复错的，就记下这是专门去补的。 */
  readonly mendsOf?: (key: string, point: number) => string | undefined
  /** 最后那道自己写的题跳过了，没有回应可等：该请导师出小测了。返回要对它说的话。不在一门课里就没有。 */
  readonly quizNext?: (key: string) => string | undefined
  /** 举手问的这一句想多深。 */
  readonly efforts?: Pick<AskEfforts, 'list' | 'turn'> | undefined
  /** 听了一步、答了一题，记进当天的活跃度。 */
  readonly onStudied?: (what: 'steps' | 'answers') => void
}

const Session = z.object({ sessionId: z.string().regex(SAFE_KEY) })
/** 不写就是现在这一遍。 */
const Look = Session.extend({ telling: z.coerce.number().int().positive().optional() })
const Start = Session.extend({ topic: z.string().trim().min(1).max(300), background: z.string().trim().max(500).optional(), locale: LocaleSchema })
const SetCursor = Session.extend({ cursor: CursorSchema, rate: z.number().min(0.25).max(4).optional() })
const Anchor = Session.extend({ segmentId: z.string().regex(SAFE_KEY), anchor: z.string().max(160) })
const Reply = Session.extend({ segmentId: z.string().regex(SAFE_KEY), text: z.string().trim().min(1).max(2000).nullable() })
const MakeGuess = Session.extend({ segmentId: z.string().regex(SAFE_KEY), target: z.string().regex(SAFE_KEY), guess: z.array(z.number()).max(60).nullable() })
/** `known`：问的是已经记下来的事（猜偏的图、小测里答错的题），下课的清单里不再多记一处。 */
const Frame = z.object({ at: z.string().regex(/^[A-Za-z0-9_-]{1,128}:\d{1,2}$/), setups: z.array(z.object({
  values: z.array(z.number()).max(LAB_INPUTS), time: z.number().nonnegative(),
})).min(1).max(2) })
const Question = Session.extend({ trial: Frame.optional(), effort: z.string().min(1).max(100).optional(), text: z.string().trim().min(1).max(2000), circled: CircledSchema.optional(), known: z.boolean().optional(), point: z.number().int().min(1).max(8).optional() })
const Tell = Session.extend({ lines: z.array(ToldLineSchema).min(1).max(TELL_LINES) })

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BODY) throw new LectureError('invalid-input', 'request body is too large')
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as unknown } catch { throw new LectureError('invalid-input', 'request body is not JSON') }
}

/** 叫导师的话会出现在对话里，所以用学习者自己的语言、像人说的话来写。 */
const say = (view: LectureView, zh: string, en: string): string => (view.lecture.locale === 'zh' ? zh : en)

export function createHandler(deps: HttpDeps): Handler & Pick<ReturnType<typeof followThrough>, 'ended' | 'forget'> {
  const { store, wake, running, teaching = () => true, wrongAgain, mendsOf, quizNext, onStudied } = deps
  const follow = followThrough(deps)
  const responseTo = (key: string, request: string): Waits => ({ tool: 'whiteboard_teach', lesson: splitKey(key).lessonId, request })
  const answer = (res: ServerResponse, view: LectureView | undefined, extra: Partial<WakeResult> = {}): void =>
    send(res, 200, { ok: true, view: view ?? null, tutorRunning: view ? running(view.lecture.sessionId) || extra.prompted === true : false, ...extra })

  /** 备好的快听完了，趁学习者在听，叫导师接着备。同一段后面只叫一次。 */
  const prepare = async (view: LectureView): Promise<LectureView> => {
    const { sessionId } = view.lecture
    const after = prepAfter(view)
    if (after === undefined || !teaching(sessionId) || running(sessionId)) return view
    const { current } = progressOf(view)
    const result = wake(sessionId, say(view, `正讲到「${current?.title}」，请接着准备下一段。`, `We are at "${current?.title}". Please prepare the next part.`))
    return result.prompted ? store.markWoken(sessionId, after) : view
  }

  const routes: Record<string, (body: unknown, res: ServerResponse) => Promise<void>> = {
    '/start': async (body, res) => {
      const { sessionId, topic, background, locale } = Start.parse(body)
      const view = await store.start({ sessionId, topic, background, locale })
      answer(res, view, wake(sessionId, say(view, `我想学「${topic}」。请开始在白板上讲。`, `I want to learn "${topic}". Please start teaching on the whiteboard.`), 'waits'))
    },
    '/cursor': async (body, res) => {
      const { sessionId, cursor, rate } = SetCursor.parse(body)
      const view = await store.setCursor(sessionId, cursor, rate)
      onStudied?.('steps')
      answer(res, await prepare(view))
    },
    '/anchor': async (body, res) => {
      const { sessionId, segmentId, anchor } = Anchor.parse(body)
      answer(res, await store.setAnchor(sessionId, segmentId, anchor))
    },
    // 只记下来，不叫导师：差在哪程序已经说了，导师备后面的课时看得到
    '/guess': async (body, res) => {
      const { sessionId, segmentId, target, guess } = MakeGuess.parse(body)
      answer(res, await store.setGuess(sessionId, segmentId, target, guess))
    },
    '/reply': async (body, res) => {
      const { sessionId, segmentId, text } = Reply.parse(body)
      // 同一个地方又选错了：备好的那一句是给头一回错的人写的，这回请导师当场专门补
      const again = text === null ? undefined : wrongAgain?.(sessionId, segmentId, text)
      const { view, owed } = await store.setReply(sessionId, segmentId, text, again?.mends)
      if (text !== null) onStudied?.('answers')
      if (owed) follow.track(view)
      if (again) {
        const sent = wake(sessionId, again.text, responseTo(sessionId, segmentId))
        return answer(res, sent.prompted ? view : await store.sayPrepared(sessionId, segmentId), sent.prompted ? sent : {})
      }
      // 导师出题时备好了回应，或者跳过了：不用再叫它，下一段多半也已经备好
      const quiz = text === null ? quizNext?.(sessionId) : undefined
      if (quiz && running(sessionId)) {
        follow.track(view, segmentId)
        return answer(res, view)
      }
      if (quiz) return answer(res, view, wake(sessionId, quiz))
      if (!owed) return answer(res, await prepare(view))
      const ask = view.segments.find(({ id }) => id === segmentId)?.steps.at(-1)?.do
      const question = ask?.type === 'ask' ? ask.question : ''
      answer(res, view, wake(sessionId, say(view, `「${question}」我的回答：${text}`, `My answer to "${question}": ${text}`), responseTo(sessionId, segmentId)))
    },
    '/question': async (body, res) => {
      const { sessionId, text, circled, known, point, trial, effort } = Question.parse(body)
      // 圈的那样东西已经不在板上了，就当没圈，问题照样送到
      const onBoard = (at: string): boolean => stepAt(store.need(sessionId), at) !== undefined
      const spot = circled && onBoard(circled.at) ? { ...circled, ...(circled.more ? { more: circled.more.filter(({ at }) => onBoard(at)) } : {}) } : undefined
      const view = await store.setAsked(sessionId, spot, known ? undefined : text.replace(/\s+/g, ' ').slice(0, QUESTION_MAX), point, point === undefined ? undefined : mendsOf?.(sessionId, point))
      follow.track(view)
      const at = view.lecture.cursor
      const title = view.segments.find(({ id }) => id === at?.segmentId)?.title ?? ''
      const reading = trial && (!circled || trial.at === spot?.at) ? trialFacts(view, trial) : ''
      const zh = spot ? `我在白板上圈住了${spot.words}。${text}` : text
      const en = spot ? `I circled ${spot.words} on the board. ${text}` : text
      await deps.efforts?.turn(sessionId, effort)
      answer(res, view, wake(sessionId, say(view, `我打断一下（正讲到「${title}」）：${zh}${reading}`, `Let me interrupt (we are at "${title}"): ${en}${reading}`), responseTo(sessionId, `q${view.lecture.handCount}`)))
    },
    // 换学习者来讲。他说的话原样进对话，导师听完用 `whiteboard_listen` 标在板上
    '/retell': async (body, res) => {
      const { sessionId, lines } = Tell.parse(body)
      const before = store.need(sessionId)
      if (!before.lecture.cursor) throw new LectureError('conflict', 'there is nothing to explain back yet')
      const onBoard = lines.map(({ text, circled, spoken }) => ({ text, ...(circled && stepAt(before, circled.at) ? { circled } : {}), ...(spoken ? { spoken } : {}) }))
      const view = await store.tell(sessionId, onBoard)
      onStudied?.('answers')
      const again = (view.lecture.retells?.length ?? 1) > 1
      const aloud = onBoard.some(({ spoken }) => spoken)
      answer(res, view, wake(sessionId, [
        again ? say(view, '我换更简单的话再讲一遍，你还是当没学过，听听看：', 'Let me explain it again in simpler words. Listen as if you never learned it:')
          : say(view, '换我来讲一遍。你就当没学过，听听哪里不对：', 'My turn to explain it. Listen as if you never learned it, and tell me what is off:'),
        ...(aloud ? [say(view, '（我是开口说的，字是自动转出来的，有的字可能听错了。）', '(I said this out loud. The words were typed automatically, so a few may be misheard.)')] : []),
        ...onBoard.map(({ text, circled }, i) => `${i + 1}. ${circled ? say(view, `（指着${circled.words}）`, `(pointing at ${circled.words}) `) : ''}${text}`),
      ].join('\n'), { tool: 'whiteboard_listen', lesson: splitKey(sessionId).lessonId }))
    },
    '/continue': async (body, res) => {
      const view = store.need(Session.parse(body).sessionId)
      const key = view.lecture.sessionId
      follow.forget(splitKey(key).sessionId)
      answer(res, view, wake(key, continueText(view)))
    },
  }

  const handle: Handler = async (req, res, peer) => {
    // 宿主按 auth: 'required' 查过登录才会给 peer，没有就是没登录
    if (peer === undefined) return send(res, 401, { ok: false, error: { code: 'unauthorized', message: 'sign in first' } })
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const path = url.pathname.startsWith(API_PREFIX) ? url.pathname.slice(API_PREFIX.length) : url.pathname
    try {
      if (path === '/lab-art' && req.method === 'GET') {
        const data = await artUrl(url.searchParams.get('key') ?? '')
        return data ? send(res, 200, { ok: true, data }) : send(res, 404, { ok: false })
      }
      if (path === '/cover' && req.method === 'GET') {
        const data = await coverUrl(url.searchParams.get('key') ?? '')
        return data ? send(res, 200, { ok: true, data }) : send(res, 404, { ok: false })
      }
      if (path === '/efforts' && req.method === 'GET') {
        const { sessionId } = Session.parse({ sessionId: url.searchParams.get('sessionId') })
        return send(res, 200, { ok: true, ...(await deps.efforts?.list(sessionId) ?? { efforts: [] }) })
      }
      if (path === '/state' && req.method === 'GET') {
        const { sessionId, telling } = Look.parse({ sessionId: url.searchParams.get('sessionId'), telling: url.searchParams.get('telling') ?? undefined })
        return answer(res, store.view(sessionId, telling), telling === undefined ? follow.poll(sessionId) : undefined)
      }
      const route = Object.hasOwn(routes, path) ? routes[path] : undefined
      if (!route) return send(res, 404, { ok: false, error: { code: 'not-found', message: 'no such route' } })
      if (req.method !== 'POST') return send(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use POST' } })
      await route(await readBody(req), res)
    } catch (error) {
      if (error instanceof z.ZodError) return send(res, 400, { ok: false, error: { code: 'invalid-input', message: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') } })
      if (error instanceof LectureError) return send(res, { 'not-found': 404, conflict: 409, 'invalid-input': 400 }[error.code], { ok: false, error: { code: error.code, message: error.message } })
      deps.log?.(`[diagnostic-tutor] lecture request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
      send(res, 500, { ok: false, error: { code: 'internal', message: 'the whiteboard could not save this' } })
    }
  }
  return Object.assign(handle, { ended: follow.ended, forget: follow.forget })
}
