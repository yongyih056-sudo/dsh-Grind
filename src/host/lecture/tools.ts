/**
 * 讲课的工具 `whiteboard_teach`：收下一小段课，检查通过才上板。找图片的在 `pictures-tool.ts`，听学习者讲的在 `listen-tool.ts`。
 *
 * - 只给正在上课的会话，普通对话和复习考试里看不到它。
 * - 写错了就退回，说清每一处怎么改；同一会话连着两次改不对，第三次去掉画不出来的动作，不靠画面的话照讲。
 * - 这里不执行模型写的任何代码：动作只有固定几种，画面全部由程序画。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ScopeKey } from '@deepseek-ai/dsh-scope'
import { parameterSchemaSpecToJsonSchema } from '@deepseek-ai/dsh-tools'
import type { ParameterSchemaSpec, ToolDefinition, ToolRegistry, ToolRunContext } from '@deepseek-ai/dsh-tools'
import katex from 'katex'

import { struck } from '../../model/text.js'
import { lessonKey, splitKey } from '../../model/course/types.js'
import { wrongWork } from '../../model/lecture/worked.js'
import { answerConflicts } from '../../model/lecture/ask.js'
import { actionsOf, checkSteps, elementsOf, issueLines, salvage } from '../../model/lecture/check.js'
import type { CheckInput, Element } from '../../model/lecture/check.js'
import { listeningMs, nextHint, progressOf } from '../../model/lecture/guide.js'
import { pending } from '../../model/lecture/pending.js'
import { MAX_STEPS, TeachArgsSchema } from '../../model/lecture/schema.js'
import type { TeachArgs } from '../../model/lecture/schema.js'
import { openRetell } from '../../model/lecture/retell.js'
import { labHint, omittedModel } from '../../model/lecture/physics/choose.js'
import { modelOf } from '../../model/lecture/physics/registry.js'
import { CALM_MS, unseen, unshown } from '../../model/lecture/seen.js'
import { cardOf, checkTalk } from '../../model/lecture/talk.js'
import { mended } from '../../model/lecture/said.js'
import type { LectureView, Step } from '../../model/lecture/types.js'
import type { AskEfforts } from './effort.js'
import { createListenTool } from './listen-tool.js'
import { mendAction } from './mend.js'
import type { Pictures } from './pictures.js'
import { createPictureTool } from './pictures-tool.js'
import { measurements, motionless } from './physics.js'
import { TOOL_DESCRIPTION } from './protocol.js'
import { discardable } from './store.js'
import type { LectureStore } from './store.js'
import { toSpec, unwrap } from './tool-spec.js'

export const TOOL_NAME = 'whiteboard_teach'
/** 前两次退回重写，第三次开始尽量救。 */
const STRICT_TRIES = 2

export function checkTex(tex: string): string | null {
  try {
    katex.renderToString(tex, { throwOnError: true, strict: 'ignore', trust: false, output: 'mathml' })
    return null
  } catch (error) {
    return (error instanceof Error ? error.message : String(error)).replace(/^KaTeX parse error:\s*/, '').slice(0, 160)
  }
}

/** 导师照抄教材时带进来的、拆成两截的「≠」，每一处文字都拼回去。 */
const whole = (value: unknown): unknown => (typeof value === 'string' ? struck(value)
  : Array.isArray(value) ? value.map(whole)
    : typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, whole(one)])) : value)

function tidy(sent: unknown): unknown {
  const raw = whole(sent)
  if (typeof raw !== 'object' || raw === null) return raw
  const steps = unwrap((raw as { steps?: unknown }).steps)
  if (!Array.isArray(steps)) return raw
  const { card: written, wonder, notes: sheet } = raw as { card?: unknown; wonder?: unknown; notes?: unknown }
  const [card, notes] = [unwrap(written), unwrap(sheet)]
  return {
    ...raw,
    ...(card == null ? { card: undefined } : { card: typeof card === 'object' && 'words' in card ? { ...card, words: unwrap(card.words) } : card }),
    ...(wonder == null ? { wonder: undefined } : { wonder: unwrap(wonder) }),
    ...(notes == null ? { notes: undefined } : { notes: typeof notes === 'object' ? Object.fromEntries(Object.entries(notes).map(([key, value]) => [key, unwrap(value)])) : notes }),
    steps: steps.map((step) => {
      const plain = unwrap(step)
      if (typeof plain !== 'object' || plain === null) return plain
      const { do: action, ...rest } = plain as Record<string, unknown>
      if (typeof rest['say'] === 'string') rest['say'] = mended(rest['say'])
      return action === undefined || action === null ? rest : { ...rest, do: mendAction(unwrap(action)) }
    }),
  }
}

/** 备课卡、现成的问题和课后笔记写歪了，头两次让导师改；再不行就不要它们，课照讲。 */
const ASIDE: ReadonlySet<unknown> = new Set(['card', 'wonder', 'notes'])
function readArgs(raw: unknown, forgive: boolean): TeachArgs {
  const args = tidy(raw)
  let parsed = TeachArgsSchema.safeParse(args)
  if (forgive && !parsed.success && parsed.error.issues.every(({ path }) => ASIDE.has(path[0]))) {
    const spoilt = new Set(parsed.error.issues.map(({ path }) => path[0]))
    parsed = TeachArgsSchema.safeParse(Object.fromEntries(Object.entries(args as object).filter(([key]) => !spoilt.has(key))))
  }
  if (parsed.success) return parsed.data
  const problems = parsed.error.issues.slice(0, 8).map((issue) => {
    const [root, index, ...rest] = issue.path
    const where = root === 'steps' && typeof index === 'number' ? `step ${index + 1}${rest.length ? ` ${rest.join('.')}` : ''}` : issue.path.join('.') || 'arguments'
    return `- ${where}: ${issue.message}`
  })
  throw new Error(`rejected, nothing was shown to the learner. Fix and send the whole part again:\n${problems.join('\n')}`)
}

/** 一门课里每一节各有一块白板：由课程说这一段写到哪块上、写完接着做什么。 */
export interface TeachRoute {
  has(sessionId: string): boolean
  /** 这门课已经确认、可以上白板了。没给就按可以处理。 */
  ready?(sessionId: string): boolean
  /** 没说是哪一节，就是正开着的那一节。那一节还没开始上就报错。 */
  keyOf(sessionId: string, lesson: string | undefined, kind?: 'answer' | 'lesson'): string
  hint(sessionId: string): string
  /** 学习者选的讲法和学法。没说就是 undefined。 */
  ways?(sessionId: string): { way: string | undefined; learn: string | undefined }
  /** 排课时说好这块白板要讲的几个知识点。 */
  points?(board: string): readonly string[]
  /** 学科和单元只用来消除歧义。 */
  subject?(board: string): (string | undefined)[]
  /** 学习者带了资料：这几步要用到的书页，和写明第几页以后的步子。 */
  pages?(sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['pageOf']>
  /** 学习者带了往年卷子：这几步要用到的题上印着哪些字。 */
  questions?(sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['questionOf']>
  /** 这几步要从论文上剪的几块，印着哪些字。 */
  clips?(sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['clipOf']>
  named?(sessionId: string, steps: readonly Step[]): Promise<Step[]>
}

/** 自写题可以考以前的课。按被回应的原题取点号范围。合答时一份错点不能同时记给两题。 */
export function missedIn(before: LectureView, replyTo: readonly string[] | undefined, missed: number[], course: TeachRoute): number[] {
  const written = replyTo ? before.segments.filter(s => !s.dropped && replyTo.includes(s.id) && typeof s.reply === 'string') : undefined
  if (written && written.length > 1) throw new Error('rejected: attach missed points to one written answer using replyTo')
  const target = written ? written[0] : progressOf(before).owed
  const question = target?.steps.at(-1)?.do
  const board = before.lecture.sessionId
  const home = question?.type === 'ask' && question.of ? lessonKey(splitKey(board).sessionId, question.of) : board
  const limit = course.points?.(home).length ?? 0
  return missed.filter(point => point <= limit)
}

export function createTeachTool(store: LectureStore, isLinked: (agent: Agent | undefined) => boolean, course?: TeachRoute, pictures?: Pictures, efforts?: Pick<AskEfforts, 'settle'>): ToolDefinition {
  const failures = new Map<string, number>()
  /** 这一段已经为讲法退过一次的会话。 */
  const nagged = new Set<string>()
  return {
    name: TOOL_NAME,
    description: TOOL_DESCRIPTION,
    parameters: { ...parameterSchemaSpecToJsonSchema((toSpec(TeachArgsSchema) as { properties: ParameterSchemaSpec }).properties) },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    presentCall: (args) => ({ card: 'generic', title: 'Whiteboard', kind: 'other', rawInput: args }),
    execute: async (raw: unknown, { agent }: ToolRunContext) => {
      if (!agent || !isLinked(agent)) throw new Error('this conversation is not in teaching mode; do not call whiteboard_teach here')
      const sessionId = String(agent.id)
      const tries = failures.get(sessionId) ?? 0
      try {
        const args = readArgs(raw, tries >= STRICT_TRIES)
        let { replyTo } = args
        if (replyTo !== undefined && args.kind !== 'answer') throw new Error('rejected: replyTo is only for an answer to a pending request')
        if (args.kind === 'answer' && args.steps.length > MAX_STEPS.answer) throw new Error(`rejected: an answer has at most ${MAX_STEPS.answer} steps; you sent ${args.steps.length}`)
        const inCourse = course?.has(sessionId) === true
        const board = inCourse ? course.keyOf(sessionId, args.lesson, args.kind) : sessionId
        const before = store.need(board)
        // 查图、页码或术语期间可能有另一问进来。先锁定答谁，写入时再核一次。
        const unbound = args.kind === 'answer' && replyTo === undefined
        if (unbound) {
          replyTo = pending(before).ids
          if (replyTo.length > 1) throw new Error(`rejected: specify replyTo with the pending IDs this answer addresses. Pending: ${JSON.stringify(replyTo)}`)
        }
        if (args.kind === 'answer' && !before.lecture.cursor) throw new Error('rejected: the learner has not started the lesson, so there is nothing to interrupt. Send kind "lesson"; to correct a part you prepared, send the parts again and set "replan": true on the first one.')
        // 图先拿到手再上板，不会讲到一半是个空框
        const missing = await pictures?.keep(args.steps.flatMap(({ do: action }) => (action?.type === 'picture' ? [action.pick] : [])))
        // 推倒重排时，作废的那几段上的东西不算在板上，编号也能再用
        const gone = args.replan ? new Set(discardable(before).map(({ id }) => id)) : undefined
        const standing = gone ? before.segments.filter(({ id }) => !gone.has(id)) : before.segments
        const onBoard = elementsOf(standing)
        const pageOf = inCourse ? await course.pages?.(sessionId, args.steps, onBoard) : undefined
        const questionOf = inCourse ? await course.questions?.(sessionId, args.steps, onBoard) : undefined
        const clipOf = inCourse ? await course.clips?.(sessionId, args.steps, onBoard) : undefined
        const input = { kind: args.kind, steps: args.steps, onBoard, pageOf, questionOf, clipOf, drawn: actionsOf(standing), locale: before.lecture.locale, checkTex, checkPick: (pick: string) => (missing ? missing.get(pick) ?? null : 'pictures are not available here; draw instead') }
        const issues = checkSteps(input)
        // 讲得好不好只退一次：再退，学习者就要一直等着
        const talk = nagged.has(sessionId) ? [] : checkTalk({ kind: args.kind, title: args.title, steps: args.steps, wonder: args.wonder, last: args.last, card: args.card, notes: args.notes, covers: args.covers, ...(inCourse ? { ...course.ways?.(sessionId), points: course.points?.(board) } : {}), topic: before.lecture.topic, zh: before.lecture.locale === 'zh', before: standing })
        // 有现成的实验没用上，或者从头到尾没东西看：他手上还有够听的，才请导师补；快听完了、正等着回答，就先照讲，下一段再补
        const opening = args.kind === 'lesson' && !standing.some((part) => part.kind === 'lesson' && !part.dropped)
        const lab = tries === 0 ? omittedModel(args.title, args.steps, opening ? before.lecture.topic : '',
          [before.lecture.topic, ...(inCourse ? course.subject?.(board) ?? [] : [])]) : undefined
        const bare = lab ? labHint(lab) : tries === 0 ? motionless(args.steps, onBoard) ?? unseen({ kind: args.kind, steps: args.steps, last: args.last, onBoard }) : undefined
        const calm = args.kind === 'lesson' && listeningMs(before) >= CALM_MS
        // 备课时自己写下「得亲眼看见」的，到收尾还没摆出来过：也只提一次，它改了主意就照旧
        const missingAtEnd = (steps: Step[]): string => {
          if (args.kind !== 'lesson' || !args.last) return ''
          const parts = [...standing.filter(part => !part.dropped), { ...args, steps }]
          const owes = unshown(args.card ?? cardOf(standing), parts, name => modelOf(name) !== undefined)
          return owes.length ? 'your card says the learner has to see this to get it: ' + owes.map(item => JSON.stringify(item.what) + ' (' + item.with + ')').join(', ') : ''
        }
        const owes = missingAtEnd(args.steps)
        if (owes && calm && !nagged.has(sessionId)) talk.push({ step: 0, message: `${owes}. Show each missing observation at the line that explains it, or in one more part before the last one. Keep the same example and conditions. If the lesson turned out not to need it, send the same part again unchanged` })
        if (bare && calm && !nagged.has(sessionId)) talk.push({ step: 0, message: `${bare}. If every line is clear without that, send the same part again unchanged` })
        if (talk.length > 0) nagged.add(sessionId)
        let steps = args.steps
        let dropped: number[] = []
        let lost: number[] = []
        if (issues.length + talk.length > 0) {
          const isLab = ({ step }: { step: number }) => {
            const a = args.steps[step - 1]?.do
            return a?.type === 'physics' || a?.type === 'tune'
          }
          // 参数不成立时，一次说全，再交还不成立就保住能用的板书。其余校验仍按原来的次数。
          const labOnly = issues.length > 0 && issues.every(isLab)
          if (tries < (labOnly ? 1 : STRICT_TRIES)) {
            const how = issues.some(isLab)
              ? " Keep the learner's numbers and units. If these conditions do not fit this model, use ordinary board actions for this part, without the experiment or its tune steps."
              : ''
            throw new Error(`rejected, nothing was shown to the learner. Fix and send the whole part again:${how}\n${issueLines([...issues, ...talk].sort((a, b) => a.step - b.step))}`)
          }
          ;({ steps, dropped, lost } = salvage(input))
        }
        if (inCourse && course.named) steps = await course.named(sessionId, steps)
        // 校验最终会存下来的句子。保底去掉了动作也可能令原先的划线失效。
        const facts = wrongWork(steps, args.notes)
        if (facts.length) throw new Error('rejected, nothing was shown to the learner. Fix these calculations before sending again:\n' + issueLines(facts))
        const conflicts = answerConflicts(steps)
        if (conflicts.length) throw new Error('rejected, nothing was shown to the learner. ' + conflicts.join('\n'))
        // 只有改动正式板书才自动算更正。答疑里现写现划的学生错例不能因此随课分享。
        const crossed = new Set(steps.flatMap(({ do: a }) => a?.type === 'cross' ? [a.target] : []))
        const correction = args.correction === true || (crossed.size > 0 && standing.some((part) =>
          !part.dropped && (part.kind === 'lesson' || part.correction) &&
          part.steps.some(({ do: a }) => a && 'id' in a && crossed.has(a.id))))
        if (unbound && JSON.stringify(replyTo) !== JSON.stringify(pending(store.need(board)).ids)) {
          throw new Error('rejected: pending requests changed while preparing this answer. Nothing was shown. Check the current board and specify replyTo for the request you are answering.')
        }
        const missed = args.missed?.length && inCourse ? missedIn(before, replyTo, args.missed, course) : args.missed
        const { segment, view, discarded } = await store.addSegment(board, { forLecture: before.lecture.createdAt, correction, ...(replyTo !== undefined ? { replyTo } : {}), more: args.more, kind: args.kind, title: args.title, steps, lost, covers: args.covers, missed, wonder: args.wonder, card: args.card, sheet: args.notes, last: args.last === true, replan: gone })
        // 举手问的答完了：下一步起换回这门课原来的推理等级
        efforts?.settle(splitKey(sessionId).sessionId)
        const readings = measurements(steps, onBoard)
        const advice = !calm && [bare, steps === args.steps ? owes : missingAtEnd(steps)].filter(Boolean).join('. ')
        const look = advice && `This part was accepted, but ${advice}.${args.last ? ' Keep the lesson as sent. If asked, use the original example and conditions.' : ' Do that in the next part.'}`
        failures.delete(sessionId)
        nagged.delete(sessionId)
        return JSON.parse(JSON.stringify({
          ok: true, part: segment.id, kind: segment.kind, title: segment.title, steps: steps.length,
          ...(readings.length ? { readings } : {}),
          ...(segment.correction ? { correction: true } : {}),
          ...(dropped.length ? { droppedActions: dropped, note: 'These steps had drawings that could not be shown. Lines that pointed at them were replaced by a short notice, and the learner has a button to ask for the picture again. When they ask, draw it in a simpler way, with a new id.' } : {}),
          ...(discarded.length ? { discarded } : {}),
          ...(look ? { look } : {}),
          next: inCourse ? course.hint(sessionId) : nextHint(view),
        })) as Record<string, unknown>
      } catch (error) {
        failures.set(sessionId, tries + 1)
        throw error
      }
    },
  } as ToolDefinition
}

/** 按会话开放工具：宿主问「这个 Agent 有哪些工具」时，没开课或不在教学模式的会话得到空列表。 */
export function createRegistry(
  ctx: Context, store: LectureStore, isActive: (sessionId: string) => boolean = () => true, course?: TeachRoute, pictures?: Pictures, efforts?: Pick<AskEfforts, 'settle'>,
): Pick<ToolRegistry, 'get' | 'getAll'> {
  const lectures = new WeakMap<ScopeKey, string>()
  const refresh = (agent: Agent): void => { const id = String(agent.id); if (store.has(id) || course?.has(id)) lectures.set(agent, id); else lectures.delete(agent) }
  const teaching = (scope: ScopeKey): boolean => { const id = lectures.get(scope); return id !== undefined && isActive(id) }
  // 课程还在摸底/排课时，白板工具用不上；等学习者确认路线后再出现，省掉每轮的工具定义。
  const teachable = (scope: ScopeKey): boolean => {
    const id = lectures.get(scope)
    if (id === undefined || !isActive(id)) return false
    return course?.has(id) !== true || course.ready?.(id) !== false
  }
  ctx.on('agent/created', ({ agent }) => { refresh(agent); return undefined })
  ctx.on('domain/changed', ({ domain, table, key }) => {
    if (!(domain === 'wblecture' && table === 'lectures') && !(domain === 'dtcourse' && table === 'courses')) return
    const agent = ctx.get('agents')?.get(key as Agent['id'])
    if (agent) refresh(agent)
  })
  for (const agent of ctx.get('agents')?.list() ?? []) refresh(agent)

  const linked = (agent: Agent | undefined): boolean => agent !== undefined && teachable(agent)
  const teach = createTeachTool(store, linked, course, pictures, efforts)
  const find = pictures && createPictureTool(pictures, linked)
  /** 这个会话正开着的那块白板。一门课里还没打开哪一节，就没有。 */
  const boardOf = (id: string): string | undefined => { if (course?.has(id) !== true) return id; try { return course.keyOf(id, undefined) } catch { return undefined } }
  const listen = createListenTool(store, linked, boardOf, (id) => (course?.has(id) === true ? course.hint(id) : nextHint(store.need(id))))
  /** 学习者刚讲完、等着导师听的时候，才给听讲的工具。 */
  const telling = (scope: ScopeKey): boolean => { const board = boardOf(lectures.get(scope) ?? ''); const view = board === undefined ? undefined : store.view(board); return view !== undefined && openRetell(view.lecture) !== undefined }
  // 学习者把网上找图关掉了，导师就看不到找图的工具
  const getAll = (scope?: ScopeKey): ToolDefinition[] => (scope === undefined || teachable(scope) ? [teach, ...(find && pictures.on ? [find] : []), ...(scope !== undefined && telling(scope) ? [listen] : [])] : [])
  return { getAll, get: (name, scope) => getAll(scope).find((tool) => tool.name === name) }
}
