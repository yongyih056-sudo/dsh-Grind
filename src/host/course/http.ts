/** 课程界面用的接口：开课、答摸底题、改路线、开一节课、做小测。学习者做的每件事都从这里进来。 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'

import { bestOf } from '../../model/lecture/tellings.js'
import { lastHeard } from '../../model/lecture/retell.js'
import { WANT_MAX } from '../../model/lecture/types.js'
import type { LectureView } from '../../model/lecture/types.js'
import { isDated } from '../../model/rules.js'
import { notesMarkdown, notesOf } from '../../model/course/notes.js'
import type { LessonNotes } from '../../model/course/notes.js'
import { PICKED_MAX, BasicsSchema, CourseKindSchema, DaySchema, EditSchema, ExamsSchema, LessonId, PicksSchema, QuestionId, SourceSchema, TopicId, WaySchema } from '../../model/course/schema.js'
import type { Source } from '../../model/course/schema.js'
import { lessonKey, localDay, toCheck } from '../../model/course/types.js'
import type { CourseView, LessonView, PauseView } from '../../model/course/types.js'
import { LocaleSchema, SAFE_KEY } from '../../model/schema.js'
import { countPages, mergeSpans, pageName } from '../../model/book/types.js'
import type { CourseBook, Span } from '../../model/book/types.js'
import { pilesOf } from '../../model/book/exam.js'
import type { CourseExam } from '../../model/book/exam.js'
import type { Waits, WakeResult } from '../lecture/prompt.js'
import { aheadOf } from './prompt.js'
import type { LectureStore } from '../lecture/store.js'
import { guarded } from '../trust-fence.js'
import { SaveError } from './save-notes.js'
import type { Search } from '../textbooks/search.js'
import { CourseError } from './store.js'
import type { CourseStore } from './store.js'
import { textbookRoutes } from './textbook-http.js'

export const COURSE_PREFIX = '/diagnostic-tutor/course'
/** 学习者改路线时交的是整张单子。真课一节不到 1 KB，学习者可以一直加课，几百节也要存得下。 */
const MAX_BODY = 1024 * 1024

export interface CourseHttpDeps {
  readonly search?: Search
  readonly log?: (message: string) => void
  readonly store: CourseStore
  readonly lectures: LectureStore | undefined
  readonly wake: (sessionId: string, text: string, waits?: Waits) => WakeResult
  readonly running: (sessionId: string) => boolean
  /** 学习者答了一题，记进当天的活跃度。 */
  readonly onAnswer?: (count: number) => void
  /** 把小抄存进工作区，返回存在哪。 */
  readonly save: (sessionId: string, topic: string, locale: 'zh' | 'en', text: string) => Promise<string>
  /** 用题目给还没有名字的对话起名。 */
  readonly name: (sessionId: string, topic: string) => void
  /** 照编号找出学习者带来的资料。有一份不见了就是 undefined。 */
  readonly exam?: (ids: readonly string[]) => Promise<CourseExam | undefined>
  readonly books?: (wanted: readonly { readonly id: string; readonly picks: readonly Readonly<Span>[]; readonly article?: true | undefined }[]) => Promise<CourseBook[] | undefined>
}

const Session = z.object({ sessionId: z.string().regex(SAFE_KEY) })
const Lesson = Session.extend({ lessonId: LessonId })
const Again = Lesson.extend({ want: z.string().trim().min(1).max(WANT_MAX).optional() })
const Start = Session.extend({ textbooks: z.boolean().optional(), kind: CourseKindSchema, topic: z.string().trim().min(1).max(300), locale: LocaleSchema, source: SourceSchema.optional(), books: PicksSchema.optional(), exams: ExamsSchema.optional() })
const Basics = Session.extend({ answers: BasicsSchema, way: WaySchema.optional(), learn: WaySchema.optional() })
/** null 是交给导师定，没写就是不动它。 */
const Way = Session.extend({ way: WaySchema.nullable().optional(), learn: WaySchema.nullable().optional() })
const Answers = Session.extend({ roundId: z.string().regex(SAFE_KEY), answers: z.array(z.string().trim().min(1).max(PICKED_MAX).nullable()).min(1).max(5) })
const SkipIntake = Session.extend({ roundId: Answers.shape.roundId.optional(), answers: z.array(Answers.shape.answers.element).max(5).optional() })
const Pick = Session.extend({ topics: z.array(TopicId).min(1).max(24) })
const Move = Session.extend({ question: QuestionId, from: TopicId.optional(), to: TopicId.optional() })
const Edit = Session.extend({ rev: z.number().int().positive(), lessons: EditSchema })
const Request = Session.extend({ request: z.string().trim().min(1).max(500) })
const Confirm = Session.extend({ rev: z.number().int().positive(), today: DaySchema })
const QuizAnswer = Lesson.extend({ no: z.number().int().positive(), index: z.number().int().nonnegative(), choice: z.number().int().nonnegative().nullable() })

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}
const fail = (res: ServerResponse, status: number, code: string, message: string): void => send(res, status, { ok: false, error: { code, message } })

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BODY) throw new CourseError('invalid-input', 'request body is too large')
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as unknown } catch { throw new CourseError('invalid-input', 'request body is not JSON') }
}

/** 叫导师的话会出现在对话里，用学习者自己的语言写。 */
const say = ({ course }: CourseView, zh: string, en: string): string => (course.locale === 'zh' ? zh : en)
/** 照着材料学时，接在第一句话后面。 */
function material(view: CourseView, source: Source | undefined): string {
  if (!source) return ''
  if (source.kind === 'file') return say(view, `\n\n材料是这个文件，请先读一遍：\`${source.path}\``, `\n\nThe material is this file. Please read it first: \`${source.path}\``)
  return `${say(view, '\n\n我想弄懂的是下面这段：', '\n\nThis is the text I want to understand:')}\n\n${source.text.replace(/^/gm, '> ')}`
}
/** 带来的几份资料，和要学哪几页。 */
const brought = (view: CourseView): string => (view.course.books ?? []).map((book) => {
  const all = countPages(book.picks) === book.pages
  const pages = mergeSpans(book.picks).map(([from, to]) => pageName(book, from, to, view.course.locale))
  if (book.article) return say(view, `\n\n论文在这里：《${book.article.title ?? book.name}》${all ? '' : `，主要看${pages.join('、')}`}。`, `\n\nHere is the paper: ${JSON.stringify(book.article.title ?? book.name)}${all ? '' : `, mainly ${pages.join(', ')}`}.`)
  return say(view, `\n\n我带了资料《${book.name}》，${all ? '整份都要学' : `要学${pages.join('、')}`}。`, `\n\nI brought ${JSON.stringify(book.name)} and want to study ${all ? 'all of it' : pages.join(', ')}.`)
}).join('')
/** 带来的往年卷子，和请导师先做的事。 */
function broughtPapers(view: CourseView): string {
  const { exam } = view.course
  if (!exam) return ''
  const [papers, count] = [exam.papers.length, exam.papers.reduce((sum, { questions }) => sum + questions.length, 0)]
  return say(view, `\n\n我带了 ${papers} 张往年卷子：${exam.papers.map(({ name }) => `《${name}》`).join('、')}，一共认出 ${count} 道题。先不用出题问我，请把这些题按考点分一分，我来挑要复习哪些。`,
    `\n\nI brought ${papers} past exam ${papers === 1 ? 'paper' : 'papers'}: ${exam.papers.map(({ name }) => JSON.stringify(name)).join(', ')}, with ${count} questions found. No questions for me yet: please sort them into topics, and I will choose what to review.`)
}
/** 停下来的一处，用学习者自己的话说。 */
const placeText = (view: CourseView, { kind, what, said, during }: PauseView): string => (kind === 'told' ? say(view, `我自己讲的时候说「${what}」，没讲清。${said}`, `When I explained it I said “${what}”, which was not clear. ${said}`)
  : kind === 'left' ? say(view, `我自己讲的时候漏了「${what}」。${said}`, `When I explained it I left out “${what}”. ${said}`) : kind === 'guess'
  ? say(view, `看图之前我先猜了「${what}」，猜偏了。${said}`, `I guessed “${what}” before seeing it and was off. ${said}`)
  : kind === 'pick' ? say(view, `课上这道题我选错了：「${what}」${said}`, `I got this one wrong on the board: “${what}” ${said}`)
  : kind === 'circle' ? say(view, `我圈住了${what}，问：${said}`, `I circled ${what} and asked: ${said}`) : say(view, `${during ? `讲到「${during}」时，` : ''}我问过：${what}`, `${during ? `During “${during}” ` : ''}I asked: ${what}`))
const KIND_NAMES = { short: ['短时间搞懂它', 'understand it quickly'], long: ['长期自学', 'study it long-term'], review: ['复习，准备考试', 'review it for an exam'], paper: ['读懂这篇论文', 'understand this paper'] } as const

export function createCourseHandler({ store, lectures, wake, running, onAnswer, save, name, books, exam, search, log }: CourseHttpDeps): ReturnType<typeof guarded> {
  type Extra = Partial<WakeResult>
  const reply = (sessionId: string, extra: Extra = {}): Record<string, unknown> => {
    const view = store.view(sessionId)
    return { ok: true, ...textbooks.offer(view), view: view ?? null, tutorRunning: running(sessionId) || extra.prompted === true, ahead: (view && aheadOf(store, lectures, sessionId)) || undefined, stale: (view && staleAhead(view))?.id, ...extra }
  }
  /** 升级以前备好的开头，还没人听过（点开了没听的也算）：讲课的规则已经改了，该请导师重写。 */
  const isStale = ({ course: { sessionId } }: CourseView, lesson: LessonView | undefined): lesson is LessonView => {
    const board = lesson && lectures?.view(lessonKey(sessionId, lesson.id))
    return board !== undefined && board.lecture.cursor === undefined && board.segments.length > 0 && isDated(board.lecture)
  }
  const staleAhead = (view: CourseView): LessonView | undefined => { const lesson = view.phase === 'learning' ? view.lessons.find(({ id }) => id === view.next) : undefined; return isStale(view, lesson) ? lesson : undefined }
  /** 两边都答完了，就请导师排课。 */
  const planIfReady = (view: CourseView): Extra =>
    (view.phase === 'planning' ? wake(view.course.sessionId, view.course.intakeSkippedAt ? say(view, '剩下的摸底问题先跳过，请按已有回答排课。', 'Skip the remaining questions. Plan from the answers I gave.') : say(view, '我都答完了，请按我的回答排课。', 'I have answered everything. Please plan the course.')) : {})
  const textbooks = textbookRoutes({
    store, search, running, books, reply: (sessionId) => reply(sessionId),
    chosen: (view, own) => reply(view.course.sessionId, own ? wake(view.course.sessionId, brought(view) + say(view, '请先读我勾的章节，再按这些页排课。', 'Read the selected chapters first, then plan from those pages.')) : planIfReady(view)),
  })
  const notesFor = (sessionId: string): { notes: LessonNotes[]; markdown: string } => {
    const view = store.need(sessionId)
    const notes = notesOf(view, (id): LectureView | undefined => {
      const tellings = lectures?.tellings(lessonKey(sessionId, id)) ?? []
      const best = bestOf(tellings)
      // 重讲以后没再自己讲过，以前讲的那一遍还留在小抄上
      return best && { ...best, lecture: { ...best.lecture, retells: tellings.findLast(({ lecture }) => lastHeard(lecture))?.lecture.retells } }
    })
    return { notes, markdown: notesMarkdown(view.course.topic, notes, view.course.locale, localDay()) }
  }
  /** 第一句话没送到导师那里时先留着。对话里带过来的材料只在这句话里，重新叫的时候要原样再说一遍。 */
  const unsent = new Map<string, string>()
  const open = (sessionId: string, text: string): WakeResult => {
    const sent = wake(sessionId, text)
    if (sent.prompted) unsent.delete(sessionId)
    else unsent.set(sessionId, text)
    return sent
  }
  const askQuiz = (view: CourseView, lessonId: string): Extra => {
    const at = view.lessons.findIndex(({ id }) => id === lessonId)
    const lesson = view.lessons[at]
    if (!lesson || (lesson.quiz && !lesson.quiz.done)) return {}
    const which = say(view, `第 ${at + 1} 节「${lesson.title}」`, `lesson ${at + 1}, "${lesson.title}"`)
    return wake(view.course.sessionId, lesson.quiz
      ? say(view, `请给${which}再出一份新的小测。`, `Please make another quiz for ${which}.`)
      : lesson.kind === 'test' ? say(view, `我来做${which}，请出题。`, `I am ready for ${which}. Please write the questions.`)
        : say(view, `请出${which}的小测。`, `Please make the quiz for ${which}.`), 'waits')
  }

  /** 趁学习者还没打开，先请导师备好下一节的第一段，点开就能听。考试没有白板，不用备。 */
  const prepareNext = async (view: CourseView): Promise<Extra> => {
    const { sessionId, locale } = view.course
    const at = view.lessons.findIndex(({ id }) => id === view.next)
    const lesson = view.lessons[at]
    if (!lectures || !lesson || lesson.kind !== 'lesson' || running(sessionId) || lectures.has(lessonKey(sessionId, lesson.id))) return {}
    await lectures.start({ sessionId: lessonKey(sessionId, lesson.id), topic: lesson.title, locale, early: true })
    return wake(sessionId, say(view, `请先把第 ${at + 1} 节「${lesson.title}」的第一段备好，我一会儿来上。`, `Please prepare the first part of lesson ${at + 1}, "${lesson.title}". I will open it soon.`))
  }

  const routes: Record<string, (body: unknown) => Promise<Record<string, unknown>>> = {
    '/start': async (body) => {
      const { source, books: wanted, exams, ...input } = Start.parse(body)
      const papers = exams && await exam?.(exams)
      if (exams && !papers) throw new CourseError('not-found', 'a past paper is no longer on this computer')
      const own = wanted && await books?.(wanted)
      if (wanted && !own) throw new CourseError('not-found', 'a material is no longer on this computer')
      if (input.kind === 'paper' && !own?.some(({ article }) => article)) throw new CourseError('invalid-input', 'there is no paper to read')
      const view = await store.start({ ...input, ...(own ? { books: own } : {}), ...(papers ? { exam: papers } : {}), ...(source ? { source: source.kind === 'file' ? source : { kind: source.kind, name: source.name } } : {}) })
      const [zh, en] = KIND_NAMES[input.kind]
      name(input.sessionId, input.topic)
      // 读论文的，先看完再问：问的是这篇论文站在什么上面
      const first = input.kind === 'paper' ? say(view, `我想读懂一篇论文：「${input.topic}」。先把它看一遍，再出两三道选择题，问清楚我缺什么。`, `I want to understand a paper: "${input.topic}". Please read it first, then ask me two or three multiple-choice questions to find out what I am missing.`) : undefined
      return reply(input.sessionId, open(input.sessionId, (first ?? say(view, `我想学「${input.topic}」，打算${zh}。${papers ? '' : '先出几道选择题，问清楚我的情况吧。'}`, `I want to learn "${input.topic}" and ${en}.${papers ? '' : ' Please start with a few multiple-choice questions about where I am.'}`)) + brought(view) + broughtPapers(view) + material(view, source)))
    },
    ...textbooks.routes,
    '/basics': async (body) => {
      const { sessionId, answers, way, learn } = Basics.parse(body)
      return reply(sessionId, planIfReady(await store.setBasics(sessionId, answers, { way, learn })))
    },
    /** 换讲法、换学法。不叫导师：它写下一段的时候自己会看到。 */
    '/way': async (body) => {
      const { sessionId, way, learn } = Way.parse(body)
      await store.setWay(sessionId, { ...(way === undefined ? {} : { way: way ?? undefined }), ...(learn === undefined ? {} : { learn: learn ?? undefined }) })
      return reply(sessionId)
    },
    '/intake/skip': async (body) => {
      const { sessionId, roundId, answers } = SkipIntake.parse(body)
      return reply(sessionId, planIfReady(await store.skipIntake(sessionId, roundId, answers)))
    },
    '/answers': async (body) => {
      const { sessionId, roundId, answers } = Answers.parse(body)
      return reply(sessionId, planIfReady(await store.answerRound(sessionId, roundId, answers)))
    },
    /** 挑好要复习哪几摞，就请导师排课。 */
    '/exam/pick': async (body) => {
      const { sessionId, topics } = Pick.parse(body)
      const before = store.need(sessionId).course.plan !== undefined
      const view = await store.pickTopics(sessionId, topics)
      const [own, rest] = [true, false].map((want) => pilesOf(view.course.exam!).filter(({ picked }) => picked === want)) as [ReturnType<typeof pilesOf>, ReturnType<typeof pilesOf>]
      const names = (list: ReturnType<typeof pilesOf>, times: boolean): string => list.map(({ topic, times: n }) => say(view, `「${topic.name}」${times ? `（考过 ${n} 次）` : ''}`, `"${topic.name}"${times ? ` (${n} times)` : ''}`)).join(say(view, '、', ', '))
      return reply(sessionId, wake(sessionId, say(view, `我挑好了，要复习：${names(own, true)}。${rest.length ? `先不管：${names(rest, false)}。` : ''}${before ? '请照着改课程路线，上过的不动。' : '请先排考得多的，给我排课。'}`, `I have chosen. Review: ${names(own, true)}.${rest.length ? ` Leave out: ${names(rest, false)}.` : ''} ${before ? 'Please change the course route to match, and leave finished lessons as they are.' : 'Please plan the course, the most frequent ones first.'}`), 'waits'))
    },
    '/exam/move': async (body) => {
      const { sessionId, question, from, to } = Move.parse(body)
      await store.moveQuestion(sessionId, question, from, to)
      return reply(sessionId)
    },
    '/plan/edit': async (body) => {
      const { sessionId, rev, lessons } = Edit.parse(body)
      await store.editPlan(sessionId, rev, lessons)
      return reply(sessionId)
    },
    '/plan/ask': async (body) => {
      const { sessionId, request } = Request.parse(body)
      const view = store.need(sessionId)
      if (!view.course.plan) throw new CourseError('conflict', 'there is no route yet')
      return reply(sessionId, wake(sessionId, say(view, `请按我的要求改一下课程路线：${request}`, `Please change the course route: ${request}`), 'waits'))
    },
    /** 排课的规则改过了，学习者说没上的课照旧。 */
    '/plan/keep': async (body) => {
      const { sessionId } = Session.parse(body)
      await store.keepPlan(sessionId)
      return reply(sessionId)
    },
    /** 升级以前备好的开头，趁学习者还没听，请导师照现在的规则重写。没叫到就还用原来的。 */
    '/freshen': async (body) => {
      const { sessionId } = Session.parse(body)
      const view = store.need(sessionId)
      const lesson = staleAhead(view)
      if (!lesson || !lectures || running(sessionId)) return reply(sessionId)
      const before = await lectures.renew(lessonKey(sessionId, lesson.id))
      // 点开过的，导师要照「正在上的一节」来写
      if (!before.early) await store.open(sessionId, lesson.id)
      const at = view.lessons.indexOf(lesson) + 1
      const sent = wake(sessionId, say(view, `第 ${at} 节「${lesson.title}」的第一段请重新备一份，照现在的讲法来。以前备的那段不用了，我还没听过。`, `Please prepare the first part of lesson ${at}, "${lesson.title}", again, the way you teach now. I have not heard the one you prepared before, so forget it.`))
      if (!sent.prompted) await lectures.restore(before)
      return reply(sessionId, sent)
    },
    '/plan/confirm': async (body) => {
      const { sessionId, rev, today } = Confirm.parse(body)
      return reply(sessionId, await prepareNext(await store.confirm(sessionId, rev, today)))
    },
    /** 开一节课，或者回看上过的。第一次打开才叫导师备课。 */
    '/lesson': async (body) => {
      const { sessionId, lessonId } = Lesson.parse(body)
      const view = await store.open(sessionId, lessonId)
      const at = view.lessons.findIndex(({ id }) => id === lessonId)
      const lesson = view.lessons[at]!
      const key = lessonKey(sessionId, lessonId)
      const early = lectures?.view(key)
      // 开头是升级以前备的，课程页那边又没来得及换：点开时再换
      const old = isStale(view, lesson) && !running(sessionId) ? await lectures!.renew(key) : undefined
      // 小测要是也提前备好了，这一节就已经算开始过；不先记下「打开了」，它永远上不完
      if (early?.lecture.early) await lectures!.opened(key, lesson.title)
      if (lesson.started && !old) return reply(sessionId)
      if (lesson.kind === 'test') return reply(sessionId, askQuiz(view, lessonId))
      if (!lectures) throw new CourseError('conflict', 'the whiteboard is not available')
      if (!early) await lectures.start({ sessionId: key, topic: lesson.title, locale: view.course.locale })
      // 提前备过：第一段已经好了，或者正在写，都不用再叫
      if (early && !old && (early.segments.length > 0 || running(sessionId))) return reply(sessionId)
      const sent = wake(sessionId, say(view, `开始上第 ${at + 1} 节「${lesson.title}」吧。${old ? '以前备的开头不用了，请照现在的讲法重新讲。' : ''}`, `Let's start lesson ${at + 1}, "${lesson.title}".${old ? ' Forget the beginning you prepared before and teach it the way you teach now.' : ''}`), 'waits')
      // 没叫到导师：旧的开头也比没有强
      if (old && !sent.prompted) await lectures.restore({ ...old, early: undefined, topic: lesson.title, createdAt: new Date().toISOString() })
      return reply(sessionId, sent)
    },
    /** 重讲一节听过的课。以前那一遍、小测和笔记都留着。 */
    '/lesson/again': async (body) => {
      const { sessionId, lessonId, want } = Again.parse(body)
      const key = lessonKey(sessionId, lessonId)
      const { kind, title, again } = store.needLesson(sessionId, lessonId)
      if (!lectures || kind !== 'lesson' || !(again || lectures.view(key)?.lecture.cursor)) throw new CourseError('conflict', 'the learner has not heard this lesson yet')
      // 导师手上正写着的一段会落到新的一遍里，等它写完
      if (running(sessionId)) throw new CourseError('conflict', 'the tutor is busy')
      const view = await store.open(sessionId, lessonId, 'again')
      const before = await lectures.again(key, want)
      const at = view.lessons.findIndex(({ id }) => id === lessonId) + 1
      const sent = wake(sessionId, say(view, `请把第 ${at} 节「${title}」从头重讲一遍。${want ? `我想这样听：${want}` : ''}`, `Please teach lesson ${at}, "${title}", again from the start.${want ? ` This is how I want it: ${want}` : ''}`), 'waits')
      if (!sent.prompted) await lectures.restore(before)
      return reply(sessionId, sent)
    },
    /** 上到一半，讲课的规则改过了：听过的留着，后面没听的请导师照现在的讲法写。 */
    '/lesson/rest': async (body) => {
      const { sessionId, lessonId } = Lesson.parse(body)
      const key = lessonKey(sessionId, lessonId)
      const { title, half } = store.needLesson(sessionId, lessonId)
      if (!lectures || !half?.rest) throw new CourseError('conflict', 'there is nothing left of this lesson to write again')
      // 导师手上正写着的一段是照旧的想法写的，等它写完
      if (running(sessionId)) throw new CourseError('conflict', 'the tutor is busy')
      const view = await store.open(sessionId, lessonId, 'rest')
      const { lecture, unheard, part } = await lectures.renewRest(key)
      const at = view.lessons.findIndex(({ id }) => id === lessonId) + 1
      const sent = wake(sessionId, say(view, `第 ${at} 节「${title}」我听到第 ${part} 段，还没上完，后面的请照现在的讲法来。听过的不用重讲${unheard.length ? '；后面备好的我都没听，不用了' : ''}。请接着写下一段。`, `I am at part ${part} of lesson ${at}, "${title}". Please teach the rest the way you teach now. Do not repeat what I have heard${unheard.length ? '; I have not heard the parts you prepared after it, so forget those' : ''}. Write the next part.`), 'waits')
      if (!sent.prompted) await lectures.restore(lecture, unheard)
      return reply(sessionId, sent)
    },
    /** 上到一半，说照旧接着上：不再问。 */
    '/lesson/keep': async (body) => {
      const { sessionId, lessonId } = Lesson.parse(body)
      if (!lectures || !store.needLesson(sessionId, lessonId).half) throw new CourseError('conflict', 'this lesson is not half way')
      await lectures.keepOld(lessonKey(sessionId, lessonId))
      return reply(sessionId)
    },
    '/quiz': async (body) => {
      const { sessionId, lessonId } = Lesson.parse(body)
      const view = await store.open(sessionId, lessonId, 'quiz')
      // 导师可能正好在写这份题，不重复叫
      return reply(sessionId, running(sessionId) && !view.lessons.find(({ id }) => id === lessonId)?.quiz ? {} : askQuiz(view, lessonId))
    },
    /** 下课以后只考停下来的那几处。学习者点了才有。 */
    '/check': async (body) => {
      const { sessionId, lessonId } = Lesson.parse(body)
      const { course, lessons } = await store.open(sessionId, lessonId)
      const at = lessons.findIndex(({ id }) => id === lessonId)
      const { check, pauses, title } = lessons[at]!
      if ((check && !check.done) || (course.checking && running(sessionId))) return reply(sessionId)
      // 重讲过的，只考现在这一遍里停下来的地方
      const places = toCheck(pauses.filter(({ telling }) => telling === undefined))
      if (places.length === 0) throw new CourseError('conflict', 'the learner did not pause anywhere in this lesson')
      const view = await store.setChecking(sessionId, lessonId, places.map(({ id }) => id))
      return reply(sessionId, wake(sessionId, [
        say(view, `第 ${at + 1} 节「${title}」里，我在这几处停下来过。请只围着它们出题考我：`, `I paused at these places in lesson ${at + 1}, "${title}". Please test me on them only:`),
        ...places.map((place, i) => `${i + 1}. ${placeText(view, place)}`),
      ].join('\n'), 'waits'))
    },
    '/quiz/answer': async (body) => {
      const { sessionId, lessonId, no, index, choice } = QuizAnswer.parse(body)
      const view = await store.answerQuiz(sessionId, lessonId, no, index, choice)
      onAnswer?.(1)
      // 这一节考完了，多半接着上下一节
      return reply(sessionId, view.lessons.find(({ id }) => id === lessonId)?.done ? await prepareNext(view) : {})
    },
    '/notes/save': async (body) => {
      const { course } = store.need(Session.parse(body).sessionId)
      return { ok: true, path: await save(course.sessionId, course.topic, course.locale, notesFor(course.sessionId).markdown) }
    },
    /** 考试没有白板，答错的题到对话里问。 */
    '/ask': async (body) => {
      const { sessionId, request } = Request.parse(body)
      store.need(sessionId)
      return reply(sessionId, wake(sessionId, request))
    },
    /** 导师中途停了：按现在的情况再叫一次。 */
    '/nudge': async (body) => {
      const { sessionId } = Session.parse(body)
      const view = store.need(sessionId)
      if (running(sessionId) || view.asking || view.phase === 'textbooks') return reply(sessionId)
      const first = unsent.get(sessionId)
      if (first !== undefined) return reply(sessionId, open(sessionId, first))
      return reply(sessionId, view.phase === 'planning' ? planIfReady(view) : wake(sessionId, say(view, '请接着来。', 'Please go on.')))
    },
  }

  return guarded(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const path = url.pathname.replace(COURSE_PREFIX, '')
    try {
      if (path === '/state' && req.method === 'GET') return send(res, 200, reply(Session.parse({ sessionId: url.searchParams.get('sessionId') }).sessionId))
      if (path === '/notes' && req.method === 'GET') return send(res, 200, { ok: true, ...notesFor(Session.parse({ sessionId: url.searchParams.get('sessionId') }).sessionId) })
      const route = Object.hasOwn(routes, path) ? routes[path] : undefined
      if (!route) return fail(res, 404, 'not-found', 'no such route')
      if (req.method !== 'POST') return fail(res, 405, 'method-not-allowed', 'use POST')
      send(res, 200, await route(await readBody(req)))
    } catch (error) {
      if (error instanceof z.ZodError) return fail(res, 400, 'invalid-input', error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '))
      if (error instanceof CourseError) return fail(res, { 'not-found': 404, conflict: 409, 'invalid-input': 400 }[error.code], error.code, error.message)
      if (error instanceof SaveError) return fail(res, 409, error.code, 'the notes could not be saved')
      log?.(`[diagnostic-tutor] course request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
      fail(res, 500, 'internal', 'the course could not be saved')
    }
  })
}
