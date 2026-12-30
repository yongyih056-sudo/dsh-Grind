/**
 * 由真实记录推出一门课走到哪了、导师下一步该做什么。只在这里算，别处不重复判断。
 *
 * 只摆事实：上过没有、答对几题。不算百分比，也不说「掌握了」。
 */
import { copyCircuit, netlist, copyLab, labLine } from '../circuit/plan.js'
import { pointsByPlace } from '../options.js'
import { lastWordOpen, nextHint, progressOf, stateSummary, summarizeLecture, waitingHint } from '../lecture/guide.js'
import { pausesOf } from '../lecture/pauses.js'
import { bestOf, halfwayOf } from '../lecture/tellings.js'
import { isLearnWay, isTeachWay } from '../lecture/types.js'
import type { LectureView } from '../lecture/types.js'
import { isDated, LESSON_RULES } from '../rules.js'
import { coveredOnly, leftLine, standsOn, taughtNames } from './carry.js'
import type { Heard, Left } from './carry.js'
import { oftenLines } from './evidence.js'
import type { Settled } from './evidence.js'
import { gaugeDue, isWalk } from './gauge.js'
import { gaugeHint, gaugeLines, reviewLines, reviewPlanHint, walkBrief, walkMark, walkReady } from './gauge-guide.js'
import { bookLine, examLines, otherLines, partLines, sheets } from './material-lines.js'
import { isSprint } from './sprint.js'
import { toldIn } from './level.js'
import { examDay, scheduleOf, timingNote } from './schedule.js'
import { MAX_ROUNDS } from './schema.js'
import { keepsGoingWrong, pointKey, pointTries, slipLine } from './slips.js'
import type { PointTries } from './slips.js'
import { dayDate, dayNumber, isAgain, isNewcomer, localDay, pointParts, waysOf } from './types.js'
import type { Course, CoursePhase, CourseView, LessonView, PauseView, PlanLesson, PointView, Quiz, QuizItem, QuizView } from './types.js'
import { unitsOf } from './units.js'

export function quizView(quiz: Quiz): QuizView {
  const items = quiz.questions.map(({ question, circuit, lab, options, right, why, point, older, pause, like, kept }, i): QuizItem => ({
    question, options, ...(lab && {lab: copyLab(lab)}), ...(circuit && { circuit: copyCircuit(circuit,i >= quiz.answers.length) }), ...(pause === undefined ? {} : { pause }),
    ...(i < quiz.answers.length ? { chosen: quiz.answers[i] ?? null, right, why, ...(point === undefined ? {} : { point }), ...(older === undefined ? {} : { older }), ...(like === undefined ? {} : { like }), ...(!kept && pointsByPlace(why, options.length) ? { astray: true } : {}) } : {}),
  }))
  return {
    no: quiz.no, createdAt: quiz.createdAt, ...(quiz.answeredAt ? { answeredAt: quiz.answeredAt } : {}), items, answered: quiz.answers.length, done: quiz.answers.length >= quiz.questions.length,
    correct: items.filter(({ chosen, right }) => right !== undefined && chosen === right).length,
  }
}

export interface CourseFacts {
  readonly course: Course
  readonly quizzes: readonly Quiz[]
  /** 现在这一遍。 */
  readonly lectureOf: (lessonId: string) => LectureView | undefined
  /** 重讲以前的那几遍，旧的在前。 */
  readonly pastOf?: ((lessonId: string) => readonly LectureView[]) | undefined
}

/**
 * 每个知识点讲没讲过、考得怎么样。讲到哪一段由导师标，下课后补讲的由程序标。
 * 整节放完了还没有哪一段标着它，就是「没找到」，不算听过。以前的课整节都没标过，看不出漏了谁，照旧算都听过。
 */
function marksOf(lesson: PlanLesson, taught: boolean, lecture: LectureView | undefined, tries: ReadonlyMap<string, PointTries>): PointView[] {
  const { current } = lecture ? progressOf(lecture) : { current: undefined }
  const cursor = lecture?.lecture.cursor
  const reached = current ? lecture!.segments.filter(({ kind, dropped, seq }) => kind === 'lesson' && !dropped && seq <= current.seq) : []
  const over = ({ id, steps }: LectureView['segments'][number]): boolean => id !== current?.id || (cursor?.segmentId === id && cursor.step >= steps.length - 1)
  const all = lecture?.segments.filter(({ kind, dropped }) => kind === 'lesson' && !dropped) ?? []
  const extra = lecture?.segments.filter(({ kind, heard, dropped }) => kind === 'answer' && heard && !dropped) ?? []
  const marked = all.some(({ covers }) => covers?.length)
  return lesson.points.map((_, i) => {
    const about = all.filter(({ covers }) => covers?.includes(i + 1))
    const parts = about.filter((segment) => reached.includes(segment))
    const later = extra.find(({ covers }) => covers?.includes(i + 1))
    const part = parts[0] ?? later
    const unfound = taught && marked && about.length === 0 && !later
    const mine = tries.get(pointKey(lesson.id, i + 1))
    return {
      heard: (taught && !unfound) || later !== undefined || parts.some(over) || about.some(({ seq }) => seq <= (lecture?.lecture.heardTo ?? 0)), ...(part ? { part: part.id } : {}), ...(unfound ? { unfound } : {}),
      asked: mine?.asked ?? 0, right: mine?.right ?? 0, missed: mine?.missed ?? false,
      ...(mine?.slips.length ? { slips: mine.slips, recent: mine.recent } : {}), ...(mine?.uncertain.length ? { uncertain: mine.uncertain } : {}),
      ...(mine && keepsGoingWrong(mine) ? { again: { count: mine.recent, since: mine.since, mended: mine.mended, mend: mine.mend } } : {}),
    }
  })
}

/** 这一份只围着停下来的地方出。 */
export const isCheck = ({ questions }: Quiz): boolean => questions.some(({ pause }) => pause !== undefined)

/** 停下来的地方，加上后来考过没有。 */
function pausesFor(lecture: LectureView | undefined, checks: readonly Quiz[]): PauseView[] {
  const asked = checks.flatMap(({ no, questions, answers }) => answers.map((choice, i) => ({ no, pause: questions[i]?.pause, right: choice === questions[i]?.right })))
  return (lecture ? pausesOf(lecture) : []).map((pause): PauseView => {
    const mine = asked.filter((one) => one.pause === pause.id)
    const latest = mine.filter(({ no }) => no === mine.at(-1)?.no)
    return latest.length === 0 ? pause : { ...pause, result: latest.every(({ right }) => right) ? 'right' : 'missed' }
  })
}

/** 写题和给下一步提示都看同一份请求，不允许模型自行宣称是学习者点的。 */
export const requestedQuiz = (course: Course, lesson: LessonView): boolean =>
  course.open === lesson.id && course.quizRequest?.lessonId === lesson.id && course.quizRequest.after === (lesson.quiz?.no ?? 0)

export function courseView({ course, quizzes, lectureOf, pastOf }: CourseFacts): CourseView {
  const planned = course.plan?.lessons ?? []
  const waiting = new Set<string>()
  const boards = new Map(planned.map(({ id }) => {
    // 提前备着的，学习者还没打开过，不算开始。若有开放末题，同样需要等他回答才出卷。
    const found = lectureOf(id)
    if (found && (lastWordOpen(found) || progressOf(found).owed || waitingHint(found))) waiting.add(id)
    return [id, found && !found.lecture.early ? [...pastOf?.(id) ?? [], found] : []] as const
  }))
  // 考到旧知识的题在后面的课里，所以要把整门课放在一起看
  const tries = pointTries(planned, quizzes, boards)
  const lessons = planned.map((lesson): LessonView => {
    // 重讲过的：听完了的最近一遍算数，新的一遍没听完也不退回去
    const tellings = boards.get(lesson.id)!
    const [lecture, past] = [tellings.at(-1), tellings.slice(0, -1)]
    const heard = lecture && summarizeLecture(lecture)
    const best = bestOf(tellings)
    const mine = quizzes.filter(({ lessonId }) => lessonId === lesson.id).sort((a, b) => a.no - b.no)
    const taught = best !== undefined && summarizeLecture(best).finished
    const half = lecture && isDated(lecture.lecture) ? halfwayOf(lecture) : undefined
    // 测过一次就算测过；又要了一份新的还没做，也不退回去
    const [checks, own] = [mine.filter(isCheck), mine.filter((quiz) => !isCheck(quiz))]
    const tested = own.some(({ questions, answers }) => answers.length >= questions.length)
    const [latest, check] = [own.at(-1), checks.at(-1)]
    // 考试没有白板，做完卷子那天算上过
    const finishedAt = lesson.kind === 'test' ? own.findLast((quiz) => quiz.answeredAt !== undefined)?.answeredAt : taught ? best.lecture.finishedAt : undefined
    return {
      ...lesson, marks: marksOf(lesson, taught, best, tries), taught, started: lecture !== undefined || mine.length > 0,
      ...(waiting.has(lesson.id) ? { waitingForAnswer: true } : {}),
      ...(heard?.at ? { at: heard.at } : {}), ...(finishedAt ? { on: localDay(new Date(finishedAt)) } : {}), ...(latest ? { quiz: quizView(latest) } : {}),
      pauses: tellings.flatMap((telling, i) => pausesFor(telling, checks).map((pause) => (telling === lecture ? pause : { ...pause, telling: i + 1 }))), ...(check ? { check: quizView(check) } : {}),
      ...(lecture && heard && past.length > 0 ? {
        again: { no: tellings.length, over: heard.finished, ...(lecture.lecture.want ? { want: lecture.lecture.want } : {}) },
        past: past.map(({ lecture: { finishedAt: over, createdAt } }, i) => ({ no: i + 1, on: localDay(new Date(over ?? createdAt)) })),
      } : {}),
      ...(best && best !== lecture ? { heardIn: tellings.indexOf(best) + 1 } : {}), ...(best?.lecture.cursor && isDated(best.lecture) ? { dated: true } : {}),
      ...(half ? { half: { part: half.part, rest: half.upto.last !== true, ...(lecture!.lecture.kept === LESSON_RULES ? { kept: true } : {}) } } : {}),
      // 复习时带着过的，听完就算过完
      done: lesson.kind === 'test' ? tested : taught && (tested || isWalk(lesson)),
    }
  })
  const asking = course.rounds.find(({ answers }) => answers === undefined) ?? null
  const next = lessons.find(({ done }) => !done)?.id ?? null
  const phase: CoursePhase = course.confirmedAt !== undefined ? (next === null ? 'finished' : 'learning')
    : course.plan ? 'draft'
      // 带了往年卷子的，挑要复习哪几摞就是回答，不用再出题问
      : course.exam ? (!course.basics || !course.exam.topics || asking ? 'asking' : !course.exam.picked ? 'picking' : gaugeDue(course) ? 'gauging' : 'planning')
        : gaugeDue(course) && !asking ? 'gauging'
        : course.basics && (course.gauge || course.rounds.length > 0 || course.intakeSkippedAt || isNewcomer(course)) && !asking
          ? course.textbooks && !['skip', 'use'].includes(course.textbooks.step) ? 'textbooks' : 'planning'
          : 'asking'
  return { course, phase, asking, lessons, next, ...(planned.length ? { schedule: scheduleOf(course, planned) } : {}) }
}

/** 导师下一步做什么。`lecture` 是正开着的那一节在白板上的进度，`ahead` 是要提前备第一段的那一节。 */
export function courseHint(view: CourseView, lecture: LectureView | undefined, ahead?: string): string {
  const { course, phase, asking, lessons } = view
  if (phase === 'textbooks') return 'Stop and wait. The learner is choosing a textbook. No recommended book has been supplied yet.'
  const gauging = gaugeHint(view)
  if (gauging) return gauging
  if (phase === 'picking') return 'Stop now and wait. The learner is looking at the topics and choosing what to review. Call course_topics again only if their latest message asks you to sort the questions differently.'
  if (phase === 'asking' && course.exam && !course.exam.picked) {
    return course.exam.topics ? 'Stop now and wait. The questions are sorted; the learner is still answering the standard questions.'
      : 'Read every sheet of every past paper with book_read, then call course_topics once to sort all the questions into topics, and stop. Do not call course_ask.'
  }
  if (phase === 'asking') {
    return course.rounds.length === 0
      ? `${course.books ? 'Look at the learner\'s material with book_read first: the first page or two of each chosen chapter. Then call' : 'Call'} course_ask now with 2 to 4 multiple-choice questions written for this exact topic, then stop.`
      : `Stop now and wait. ${asking ? 'Your questions are on the learner\'s screen.' : 'The learner is still answering the standard questions.'}`
  }
  if (phase === 'planning') {
    const review = reviewPlanHint(course)
    if (review) return review
    if (course.textbooks?.step === 'skip') return 'Call course_plan now from the answers. The learner chose to proceed without a book. Leave out pages.'
    if (course.textbooks?.step === 'use') return 'Read the chosen chapters with book_read then call course_plan now. Give the selected sheets in pages for every lesson.'
    return `${course.rounds.length < MAX_ROUNDS && !course.intakeSkippedAt && !isNewcomer(course) ? 'If one unclear answer would really change the route, call course_ask once more with 1 to 3 questions. Otherwise call' : 'Call'} course_plan now${course.books ? `, with the \`pages\` of the learner's material that each lesson covers` : ''}${course.exam ? ', and with "exam": the ids of the chosen topics that each lesson covers' : ''}.`
  }
  if (phase === 'draft') return 'Stop now. The learner is reading the draft and will confirm it. Call course_plan again only if their latest message asks for a change; to add or split lessons, send only the new ones with "after" or "instead_of".'
  const open = lessons.find(({ id }) => id === course.open)
  // 学习者举了手、刚自己讲完一遍，先顾他
  const waiting = lecture && waitingHint(lecture)
  if (open && waiting) return waiting
  const change = 'If the learner\'s latest message asks for more lessons or more detail, call course_plan with only the new lessons and "after" or "instead_of". If it asks for another change of the route, call course_plan with every lesson that has not started. If it asks for a quiz, call course_quiz. Otherwise: '
  /** 眼前没有别的事：有要提前备的就备，没有就停下。 */
  const idle = (rest: string): string => (ahead ? `prepare lesson ${ahead} before the learner opens it: call whiteboard_teach once with "lesson": "${ahead}" and its first part, with the card. Then stop.` : rest)
  if (!open) return change + idle('stop and wait for the learner to open a lesson.')
  if (course.checking?.lessonId === open.id) return `The learner asked to be tested on the numbered places where they paused in lesson ${open.id}. Call course_quiz now for lesson ${open.id} with questions about those places only: one each, or two when there is only one place. Write the number of the place in "place" on every question. Then stop.`
  if (requestedQuiz(course, open)) return `The learner requested ${isWalk(open) ? 'one question to do alone' : 'a quiz'} for lesson ${open.id}. Call course_quiz now for this lesson${isWalk(open) ? ', with exactly one question of the kind you just went over, new numbers or a new case, to be worked out to the end' : ''}. The request does not answer pending questions.`
  if (open.kind === 'test') return change + (open.quiz ? idle('stop and wait.') : `call course_quiz now for lesson ${open.id}.`)
  if (!lecture) return `${change}stop and wait.`
  // 刚说要重讲：他说的「多铺垫几步」是说这一节怎么讲，不是要改路线、加课
  if (isAgain(open) && lecture.segments.length === 0) return nextHint(lecture)
  const { complete, owed } = progressOf(lecture)
  const walked = complete && !owed && walkReady(open, lastWordOpen(lecture))
  if (walked) return change + (lastWordOpen(lecture) ? walked : idle(walked))
  // 小测要看着他最后写的来出。他写的时候、听回应的时候，正好够出题，不会让他多等
  if (complete && !owed && !open.quiz && lastWordOpen(lecture)) return `${change}stop now. The lesson ends with a question they answer in their own words. You will be asked to respond to it, and make the quiz after that.`
  if (complete && !owed) return change + (open.quiz ? idle('stop now. The lesson and its quiz are ready.') : `call course_quiz now for lesson ${open.id}, so it is ready when the lesson ends.`)
  return change + nextHint(lecture)
}

const KINDS = {
  review: 'exam review (short of time; this says nothing about whether they ever learned it, so go by what they told you below)',
  long: 'long-term self-study (build it up properly, over many days)',
  short: 'understand it quickly (in one sitting)',
} as const

/** 讲法和学法各是什么，写在讲课协议里。 */
const own = (way: string): string => `in their own words: ${JSON.stringify(way)}`
const wayText = (way: string | undefined): string => (way === undefined ? 'left to you; choose what fits their level and purpose, "story" when unsure' : isTeachWay(way) ? way : own(way))
const learnText = (learn: string | undefined): string => (learn === undefined ? 'left to you; decide at each new thing whether you or they go first' : isLearnWay(learn) ? learn : own(learn))

/** 停下来的一处，写给导师看。 */
function placeLine({ kind, at, what, said, during, answer, result }: PauseView): string {
  const words = JSON.stringify(what)
  const asked = kind === 'told' || kind === 'left' ? `${kind === 'told' ? `said ${words} when explaining the lesson back, which was not right or not clear` : `left out ${words} when explaining the lesson back`}; you told them: ${JSON.stringify(said)}`
    : kind === 'pick' ? `chose a wrong option on the board. ${words}: ${said}`
    : kind === 'guess' ? `guessed ${words} (${at}) before seeing it; the program told them: ${JSON.stringify(said)}`
    : `${kind === 'circle' ? `circled ${words} and asked ${JSON.stringify(said)}` : `asked ${words} while hearing ${JSON.stringify(during ?? '')}`}; you answered in ${answer?.id} ${JSON.stringify(answer?.title)}`
  return `${asked}${result === undefined ? '' : result === 'right' ? '; answered right when tested later' : '; missed when tested later'}`
}

/** 这道题后来在每天回顾里答对了没有。答对了，就不再当成没弄懂的报给导师。 */
export type { Settled } from './evidence.js'

/** 一次小测里做错了、后来也没答对的题。 */
const wrongIn = ({ id, quiz }: LessonView, settled: Settled): QuizItem[] =>
  quiz?.items.flatMap((item, i) => (item.right === undefined || item.chosen === item.right || settled(id, quiz.no, i) ? [] : [item])) ?? []
const wrongLine = ({ question, options, chosen, right }: QuizItem): string =>
  `${JSON.stringify(question)} (chose ${chosen === null || chosen === undefined ? '"not sure"' : JSON.stringify(options[chosen])}; right: ${JSON.stringify(options[right ?? 0])})`

/** 本轮错题可能出在别的课、别的卷子上。按出题时的节、卷、题号查回顾，白板上的错另算。 */
function stillWeak(mark: PointView | undefined, settled: Settled): boolean {
  if (!mark?.missed) return false
  const { slips = [], recent = slips.length } = mark
  return !slips.length || slips.slice(slips.length - recent).some(({ in: lesson, quiz }) => !quiz || !settled(lesson, quiz.no, quiz.index))
}

/** 一节课在摘要里占一行。测过的附上答错的题，讲后面的课好照顾到；没上的附上目标和要点，导师改路线时才不会把学习者自己写的弄丢。 */
function lessonLine(lesson: LessonView, startOn: string | undefined, open: readonly QuizItem[], settled: Settled, far = false, names = '', apart = false): string {
  const { id, kind, title, en, ask, goal, points, minutes, day, quiz, pauses } = lesson
  const from = `${lesson.pages ? `; ${sheets(lesson.pages.from, lesson.pages.to)} of ${lesson.pages.book}` : ''}${lesson.exam?.length ? `; topics ${lesson.exam.join(', ')}` : ''}${walkMark(lesson)}`
  const state = (lesson.done ? 'done' : lesson.taught ? 'taught, quiz not taken' : lesson.started ? 'started' : 'not started') + (isAgain(lesson) ? ', being taught again now' : '')
  const since = quiz ? quiz.answered - quiz.correct - open.length : 0
  // 正在备课时，错题另外收在一处，这里就不再写一遍
  const missed = apart ? [] : open.filter(item => item.chosen !== null).map(wrongLine)
  const result = quiz && quiz.answered > 0 ? `; quiz: ${quiz.correct} of ${quiz.answered} answered correctly${since > 0 ? `, ${since} more right when asked again later` : ''}${missed.length ? `, missed ${missed.join('; ')}` : ''}` : ''
  const weak = lesson.points.filter((_, i) => stillWeak(lesson.marks[i], settled))
  const lost = lesson.points.filter((_, i) => lesson.marks[i]?.unfound)
  const content = lesson.started ? `${names ? `; taught: ${names}` : ''}${weak.length ? `; weak points: ${weak.map((point) => JSON.stringify(point)).join(', ')}` : ''}${lost.length ? `; no part covers: ${lost.map((point) => JSON.stringify(point)).join(', ')}` : ''}` : far ? (points.length ? `; points: ${points.map((point) => JSON.stringify(pointParts(point).term ?? point)).join(', ')}` : '')
    : `${ask ? `; question: ${JSON.stringify(ask)}` : ''}${goal ? `; goal: ${JSON.stringify(goal)}` : ''}${points.length ? `; points: ${points.map((point) => JSON.stringify(point)).join(', ')}` : ''}`
  const stuck = pauses.filter((pause) => pause.result !== 'right').slice(-4).map(({ what }) => JSON.stringify(what))
  return `- ${id}${kind === 'test' ? ' [test]' : ''} ${JSON.stringify(en ? `${title} (${en})` : title)}, day ${day}${startOn ? ` (${dayDate(startOn, day)})` : ''}, ${minutes} min, ${state}${from}${content}${result}${stuck.length ? `; paused at: ${stuck.join(', ')}` : ''}`
}

/** 要讲的那一节：目标、要点、材料。 */
function lessonBrief(course: Course, lessons: readonly LessonView[], lesson: LessonView): string {
  const { id, title, en, ask, goal, points, minutes, pages, exam } = lesson
  return `${id} ${JSON.stringify(en ? `${title} (${en})` : title)}.${ask ? ` The question it answers: ${JSON.stringify(ask)}.` : ''} Goal: ${goal || 'not written; choose a sensible one'}. Cover: ${points.map((point, i) => `${i + 1}) ${point}`).join('; ') || 'your choice'}. About ${minutes} minutes.${pages ? ` It is about ${sheets(pages.from, pages.to)} of ${pages.book}; read them with book_read before you teach them.` : ''}${exam?.length ? ` It reviews ${exam.join(', ')}: put real questions of those topics on the board.` : ''}${walkBrief(course, lessons, lesson)}`
}

/** 课上选错过、后来还没答对的，只错过一次。小测的错题另有一张单子。 */
const slippedOnBoard = (lessons: readonly LessonView[]): string[] => lessons.flatMap(({ id, marks }) => marks.flatMap(({ missed, again, slips = [] }, i) =>
  (missed && !again && slips.at(-1)?.on !== 'quiz' ? [`- point ${i + 1} of ${id}; ${slipLine(slips.at(-1)!)}`] : [])))

/** 多于这么多节，摘要里远处的课就写短些。 */
const MANY = 40
/** 备课时最多带这么多道错题。 */
const WRONG = 12

export function courseSummary(view: CourseView, lecture: LectureView | undefined, today: string, ahead?: string, settled: Settled = () => false, leftOf: (lesson: LessonView) => Left | undefined = () => undefined): string {
  const { course, phase, lessons } = view
  const told = [...(course.basics ?? []), ...course.rounds.flatMap(toldIn)]
  const open = lessons.find(({ id }) => id === course.open)
  const hint = courseHint(view, lecture, ahead)
  // 课很多时，离得远的单元只列名字：每讲一段都要把这份摘要读一遍，全写上要多花学习者的额度
  const units = unitsOf(lessons)
  const here = units.findIndex(({ lessons: own }) => own.some(({ id }) => id === (open?.id ?? view.next)))
  const farFrom = phase === 'learning' && lessons.length > MANY ? here + 2 : units.length
  // 同一天也可能跳着上课。按听完的时间排，只有考试才看交卷时间。
  const notes = new Map<string, Left>()
  for (const lesson of lessons) {
    const left = lesson.taught ? leftOf(lesson) : undefined
    if (left) notes.set(lesson.id, coveredOnly(lesson, left))
  }
  const namesOf = (id: string): string => { const left = notes.get(id); return left ? taughtNames(left) : '' }
  const finished = ({ id, kind, quiz }: LessonView): string => (kind === 'test' ? quiz?.answeredAt : notes.get(id)?.finishedAt) ?? ''
  const studied = lessons.filter(({ on, taught }) => on || taught).sort((a, b) => (a.on ?? '').localeCompare(b.on ?? '') || finished(a).localeCompare(finished(b)))
  const [ways, coming] = [waysOf(course), lessons.find(({ id }) => id === ahead)]
  const again = open?.kind === 'lesson' && isAgain(open) ? open : undefined
  const next = coming ?? (open?.kind === 'lesson' && !open.taught ? open : again)
  // 错题散在几十节课里，看不出是同一个误会：备课时收到一处
  const misses = new Map(lessons.map((lesson) => [lesson.id, wrongIn(lesson, settled).map(item =>
    item.circuit || item.lab ? {...item, question:item.question+' ['+(item.circuit ? netlist(item.circuit) : labLine(item.lab!))+']'} : item)]))
  // 整卷交完才有时间；还没交完或旧卷没记时间，就按出题时间排。卷内照答题顺序。
  const when = ({ quiz }: LessonView): string => quiz?.answeredAt ?? quiz?.createdAt ?? ''
  // 先按交卷时间取最近的题，再分出没把握的。两栏合用备课限额，答疑时原题全留。
  const outstanding = [...lessons].sort((a, b) => when(a).localeCompare(when(b)))
    .flatMap(({ id }) => misses.get(id)!.map(item => ({ id, item })))
  const recent = next ? outstanding.slice(-WRONG) : outstanding
  const wrong = next ? recent.filter(({ item }) => item.chosen !== null) : []
  const unsure = recent.filter(({ item }) => item.chosen === null)
  const listed = ({ id, item }: { id: string; item: QuizItem }): string => `- ${id} ${wrongLine(item)}`
  const lines = [
    '[Course State]',
    `Topic: ${JSON.stringify(course.topic)}`,
    ...(course.source ? [`Material: ${course.source.kind === 'file' ? `the file ${JSON.stringify(course.source.path)}` : 'the text quoted in the learner\'s first message'}`] : []),
    ...(course.books ? ['The learner\'s own material:', ...course.books.flatMap((book) => [bookLine(book), ...partLines(book, phase === 'learning' || phase === 'finished')])] : []),
    ...(course.exam ? examLines(course.exam) : []),
    ...(course.fromOther ? otherLines(course.fromOther) : []),
    `Way of learning: ${KINDS[course.kind]}`,
    `How they want to be taught: ${wayText(ways.way)}`,
    `How they want to learn: ${learnText(ways.learn)}`,
    `Speak and write in: ${course.locale === 'zh' ? 'Simplified Chinese' : 'English'}`,
    `Today: ${today} | Phase: ${phase}`,
    ...(course.intakeSkippedAt ? ['The learner skipped the remaining intake questions. Unanswered skills are unknown. Do not ask another round.'] : []),
    'What the learner told you (self-report, not proof):',
    ...(told.length ? told.map(({ question, answer }) => `- ${question} → ${answer === null ? '(left it to you)' : answer}`) : ['- nothing yet']),
    ...reviewLines(course),
    ...(phase === 'learning' || phase === 'finished' ? [] : gaugeLines(course)),
    ...(phase === 'planning' && examDay(course) ? ['Exam on day ' + examDay(course) + ' if starting today. Finish in time.' + (isNewcomer(course) && !isSprint(course) ? ' Start on day 1 with one prerequisite, a worked example and an independent question before any test.' : '')] : []),
    ...(phase === 'draft' && view.schedule && timingNote(view.schedule) ? [timingNote(view.schedule)] : []),
    ...(course.plan ? [`Route (rev ${course.plan.rev}, last changed by ${course.plan.by}): ${course.plan.note}`, ...units.flatMap(({ name, lessons: list }, u) => [...(name ? [`Unit ${JSON.stringify(name)}${u === farFrom ? ' (from here on, only names)' : ''}:`] : []), ...list.map((lesson) => lessonLine(lesson, course.startOn, misses.get(lesson.id)!, settled, u >= farFrom, namesOf(lesson.id), next !== undefined))])] : []),
  ]
  // 听完就有上课日期，不用等交了小测才接得上。
  const last = studied.findLast(({ on }) => on !== undefined)
  const away = last ? dayNumber(last.on!, today) - 1 : 0
  if (last && away > 0) lines.push(`Last lesson heard: ${last.id} ${JSON.stringify(last.title)}, ${away} ${away === 1 ? 'day' : 'days'} ago`)
  if (coming) lines.push(`Lesson to prepare ahead: ${lessonBrief(course, lessons, coming)}`)
  // 提前备的这一段，常常要过几天才打开：备的时候还没隔几天，得先说好
  if (coming && last && coming.day > last.day) lines.push(`They open ${coming.id} on a later day than ${last.id}, so begin it the way a lesson begins after a break of a day or more.`)
  // 重讲前面的一节时，后面上过的不能拿来当底子
  const early = ({ id }: LessonView): boolean => (next === again ? lessons.findIndex((one) => one.id === id) < lessons.indexOf(next!) : id !== next!.id)
  const before = next ? studied.flatMap((lesson): Heard[] => {
    const left = notes.get(lesson.id)
    return left && early(lesson) ? [{ lesson, left }] : []
  }) : []
  if (next && before.length > 0) lines.push(`Earlier lessons that ${next.id} most likely stands on, and what is on the learner's notes from them:`, ...standsOn(next, before).map(leftLine))
  if (recent.length < outstanding.length) lines.push(`Recent quiz items (${outstanding.length - recent.length} earlier omitted).`)
  if (wrong.length) lines.push('Still wrong in quizzes, oldest first by completion or creation. Check each step before grouping causes.', ...wrong.map(listed))
  if (unsure.length) lines.push('Uncertain in quizzes ("not sure"). Ask a small first step before inferring a mistake.', ...unsure.map(listed))
  const slipped = next ? slippedOnBoard(lessons).slice(-WRONG) : []
  if (slipped.length > 0) lines.push('Chose or wrote something wrong on the board once, and has not got that point right since:', ...slipped)
  if (phase === 'learning' || phase === 'finished') lines.push(...oftenLines(lessons, settled))
  const dated = next ? lessons.flatMap(({ id, dated: old }) => (old ? [id] : [])) : []
  if (dated.length > 0) lines.push(`Taught before these rules were last changed: ${dated.length > 6 ? `${dated[0]} to ${dated.at(-1)}, ${dated.length} lessons` : dated.join(', ')}. What they established still holds. The way they were written does not: if you see them earlier in this conversation, do not copy their tone, pace or layout.`)
  if (!open || phase === 'draft') return [...lines, `Next: ${hint}`].join('\n')
  lines.push(`Open lesson: ${lessonBrief(course, lessons, open)}`)
  if (again?.again) {
    const last = notes.get(again.id)
    lines.push(`They asked you to teach ${again.id} again from the start; this is time number ${again.again.no}.${again.again.want ? ` How they want it this time: ${JSON.stringify(again.again.want)}.` : ''} Nothing from last time is on the board.`, ...(last ? [`What it was last time: ${leftLine({ lesson: again, left: last }).slice(2)}`] : []))
  }
  const parts = lecture?.segments.filter(({ kind, dropped, covers }) => (kind === 'lesson' || covers !== undefined) && !dropped) ?? []
  const left = open.points.flatMap((_, i) => (parts.some(({ covers }) => covers?.includes(i + 1)) ? [] : [i + 1]))
  if (open.kind === 'lesson' && parts.length > 0 && left.length > 0) lines.push(`Points no part covers yet: ${left.join(', ')}`)
  const testing = course.checking?.lessonId === open.id ? course.checking.pauses.flatMap((id) => open.pauses.find((pause) => pause.id === id) ?? []) : undefined
  if (testing) lines.push('Places to test, by number:', ...testing.map((pause, i) => `${i + 1}) ${placeLine(pause)}`))
  else {
    const [now, earlier] = [open.pauses.filter(({ telling }) => telling === undefined), open.pauses.filter(({ telling }) => telling !== undefined)]
    if (now.length > 0) lines.push('Where the learner paused in this lesson:', ...now.map((pause) => `- ${placeLine(pause)}`))
    if (again && earlier.length > 0) lines.push('Where they paused when you taught it before (step numbers are of that board):', ...earlier.map((pause) => `- ${placeLine(pause)}`))
  }
  return lecture ? `${lines.join('\n')}\n\n${stateSummary(lecture, hint, false)}` : [...lines, `Next: ${hint}`].join('\n')
}
