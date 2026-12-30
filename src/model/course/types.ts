/**
 * 一门课：先用选择题问清楚情况，再排出一节节课，每节上完有小测，随时能回看。
 *
 * - 三种学法共用这一套：复习（赶在考试前）、长期自学、短时间搞懂。区别只在问什么、排多少节、怎么安排日子。
 * - 这里只有类型和几个小函数，两边都能直接用；zod 定义在 `schema.ts`，推导在 `guide.ts`。
 */
import type { Circuit, LabFigure } from '../circuit/plan.js'
import type { SelectionState } from '../book/textbook.js'
import type { CourseExam } from '../book/exam.js'
import type { CourseBook, LessonPages } from '../book/types.js'
import type { Pause } from '../lecture/pauses.js'
import type { Locale } from '../lecture/types.js'
import type { Depth, Gauge } from './gauge.js'
import { asksBackground, saysNever } from './level.js'
import type { Schedule } from './schedule.js'
import type { FromOther } from './shared.js'
import type { Mend, Slip } from './slips.js'

export type CourseKind = 'review' | 'long' | 'short'
export const COURSE_KINDS: readonly CourseKind[] = ['short', 'long', 'review']

/** 一道已经答了的摸底题。`answer` 是选中的几项连起来，或者自己写的话；null 是「你看着办」。 */
export interface Told { question: string; answer: string | null }

/** 导师按主题出的一批选择题。 */
export interface Round {
  id: string
  askedAt: string
  /** `newcomer`：一点没学过的人也答得上来的题，比如想用它做什么、考哪份大纲。 */
  questions: {
    question: string; options: string[]; multi?: boolean | undefined; newcomer?: boolean | undefined
    /** 问的是学这门课要用到的底子，不是这门课自己的东西。 */
    before?: boolean | undefined
    /** 哪一项是「这些都还没学过」。选了它，别的都不选。 */
    none?: string | undefined
  }[]
  answers?: (string | null)[] | undefined
  /** 学生主动略过的余题，从 0 数起。 */
  skippedFrom?: number | undefined
  answeredAt?: string | undefined
}

/** `lesson` 在白板上讲，`test` 不讲课，直接做一套题（摸底、模拟考）。 */
export type LessonKind = 'lesson' | 'test'
export interface PlanLesson {
  id: string
  kind: LessonKind
  /** 专业的叫法，一看就知道学的是什么。 */
  title: string
  /** 英文叫什么。 */
  en?: string | undefined
  /** 用大白话说，这一节回答的是哪个问题。 */
  ask?: string | undefined
  /** 上完能做到什么。 */
  goal: string
  /** 这一节讲哪几点，写成「术语（English）：是什么」。 */
  points: string[]
  minutes: number
  /** 从开课那天算起的第几天，第一天是 1。 */
  day: number
  /** 属于哪个单元。连着几节写同一个名字，就是一个单元。 */
  unit?: string | undefined
  /** 照着学习者带来的哪一份、哪几张讲。 */
  pages?: LessonPages | undefined
  /** 讲的是往年卷子上的哪几个考点（`ExamTopic.id`）。 */
  exam?: string[] | undefined
  /** 复习时带着过的一节：带多深。有它的，听完就算过完，不用再做小测。 */
  depth?: Depth | undefined
  /** 上课时说了快点、慢点，现在讲多细。没说过就没有；课表上写的还是当时的 `depth`。 */
  pace?: Depth | undefined
  /** 带的是哪几块（`Block.id`）。 */
  blocks?: string[] | undefined
}
/** `rules`：排这条路线时，排课规则是第几版（`model/rules.ts`）。 */
export interface Plan { rev: number; note: string; lessons: PlanLesson[]; rules?: number | undefined; by: 'tutor' | 'learner' }

/** 开头标准题里「一点没学过」的那一项，界面上的字就是这几个。 */
export const NEVER_LEARNED: Record<Locale, Record<CourseKind, string>> = {
  zh: { review: '没学过，第一次接触', long: '完全没接触过', short: '完全没接触过' },
  en: { review: 'Never learned it, this is my first time', long: 'Never touched it', short: 'Never touched it' },
}
/** 说了一点没学过。这样的人不拿这门课里的东西去考他：考什么都答不上来，也问不出东西。 */
export const isNewcomer = ({ basics, kind, locale, topic }: Pick<Course, 'basics' | 'kind' | 'locale' | 'topic'>): boolean =>
  basics?.some(({ question, answer }) => asksBackground(question) && answer !== null && (answer === NEVER_LEARNED[locale][kind] || saysNever(answer, topic))) ?? false

/** 讲法和学法。以前只有一道题，「先让我试」那时算讲法，现在是学法。 */
export function waysOf({ way, learn }: Pick<Course, 'way' | 'learn'>): { way: string | undefined; learn: string | undefined } {
  return way === 'try' ? { way: undefined, learn: learn ?? 'try' } : { way, learn }
}
/** 「术语（English）：是什么」拆成两半。没按这样写的，就没有术语。 */
export function pointParts(point: string): { term?: string; text: string } {
  const at = /^([^：:]{1,60}?)\s*[：:]\s*(?=\S)/.exec(point)
  return at ? { term: at[1]!, text: point.slice(at[0].length) } : { text: point }
}

/** 照着什么来学：工作区里的一个文件，或者别的对话里的一段回答。 */
export interface CourseSource { kind: 'file' | 'chat'; name: string; path?: string | undefined }

export interface Course {
  v: 1
  sessionId: string
  kind: CourseKind
  topic: string
  source?: CourseSource | undefined
  /** 路线是别人排好、存成文件发过来的。 */
  fromOther?: FromOther | undefined
  /** 学习者带来的教材和资料，和勾好的范围。 */
  books?: CourseBook[] | undefined
  textbooks?: SelectionState | undefined
  /** 学习者带来的往年卷子，和按考点分好的题。 */
  exam?: CourseExam | undefined
  locale: Locale
  createdAt: string
  /** 开头几道每门课都问的题。没答完就没有。 */
  basics?: Told[] | undefined
  /** 讲法：`TeachWay` 里的一种，或者学习者自己写的话。没有就是交给导师定。随时能换。 */
  way?: string | undefined
  /** 学法：`LearnWay` 里的一种，或者学习者自己写的话。 */
  learn?: string | undefined
  rounds: Round[]
  /** 复习之前，看看哪几块还记得、哪几块忘了。 */
  gauge?: Gauge | undefined
  /** 学生明确要求跳过尚未回答的摸底题。 */
  intakeSkippedAt?: string | undefined
  plan?: Plan | undefined
  /** 学习者点头的时间。没点头就只是草稿。 */
  confirmedAt?: string | undefined
  /** 第 1 天是哪一天，用学习者那边的日期。 */
  startOn?: string | undefined
  /** 已经用过的课号，新课接着往下编，删掉的号不再用。 */
  lastLesson: number
  /** 正在上的（或正在回看的）那一节。 */
  open?: string | undefined
  /** 学习者点了「考我这几处」，导师还没出好题：哪一节、哪几处（`Pause.id`）。 */
  checking?: { lessonId: string; pauses: string[] } | undefined
  /** 学习者主动要的下一份普通小测。after 是上一次的卷号，防止误用到下一份。 */
  quizRequest?: { lessonId: string; after: number } | undefined
}

export interface QuizQuestion {
  circuit?: Circuit | undefined
  lab?: LabFigure | undefined
  question: string; options: string[]; right: number; why: string
  /** 考的是这一节的第几个知识点，从 1 数起。 */
  point?: number | undefined
  /** 考的是以前哪一节的第几个知识点。带着它的不写 `point`。 */
  older?: { lesson: string; point: number } | undefined
  /** 考的是学习者停下来的哪一处（`Pause.id`）。带着它的那一份只围着这几处出，不算这一节的小测。 */
  pause?: string | undefined
  /** 照着往年卷子上的哪一题出的。 */
  like?: string | undefined
  /** 题里拿字母或第几项说选项，所以没有打乱。 */
  kept?: boolean | undefined
}
/** 一节课可以测好几次，每次一份。 */
export interface Quiz {
  v: 1
  sessionId: string
  lessonId: string
  no: number
  createdAt: string
  questions: QuizQuestion[]
  /** 一题一题答：选了第几项，null 是「说不准」。 */
  answers: (number | null)[]
  /** 每一题是什么时候答的。以前的没有。 */
  times?: string[] | undefined
  answeredAt?: string | undefined
}

/** 给界面的题：没答的题不带答案。 */
export interface QuizItem {
  circuit?: Circuit | undefined
  lab?: LabFigure | undefined
  question: string; options: string[]; chosen?: number | null | undefined; right?: number | undefined; why?: string | undefined; point?: number | undefined; pause?: string | undefined; like?: string | undefined
  older?: { lesson: string; point: number } | undefined
  /** 以前出的题：解析里拿字母说选项，可是选项后来打乱过，对不上了。 */
  astray?: boolean | undefined
}
export interface QuizView { no: number; createdAt: string; answeredAt?: string | undefined; items: QuizItem[]; answered: number; correct: number; done: boolean }

export type CoursePhase =
  /** 还在问情况。 */
  | 'asking'
  | 'textbooks'
  /** 往年卷子上的题按考点分好了，等学习者挑要复习哪几摞。 */
  | 'picking'
  /** 复习之前，看看忘了多少：导师在出题、学习者在答、在看结果。 */
  | 'gauging'
  /** 都答完了，等导师排课。 */
  | 'planning'
  /** 排好了，等学习者点头。 */
  | 'draft'
  | 'learning'
  /** 每一节都上完、测完了。 */
  | 'finished'

/** 一个知识点到现在有过什么：讲没讲过，考过几题、对了几题。只摆事实。 */
export interface PointView {
  heard: boolean
  /** 白板上讲它的第一段，点一下能跳过去。 */
  part?: string | undefined
  asked: number
  right: number
  /** 最近一次问到它，没答对：小测、课上的选择题、自己写的回答都算。 */
  missed: boolean
  /** 实际答错与主动表示不确定分开保存，旧的在前。 */
  slips?: readonly Slip[] | undefined
  uncertain?: readonly Slip[] | undefined
  /** 最近一轮实际答错几次。答对两道新题后清零，保留历史。 */
  recent?: number | undefined
  /** 专门补讲是否播到最后一步，与后来独立答对的次数分开。 */
  again?: { readonly since: number; readonly mended: boolean; readonly count?: number; readonly mend?: Mend | undefined } | undefined
  /** 整节放完了，却没有哪一段标着讲过它：可能漏讲，也可能只是漏标。照实说找不到，不算听过。 */
  unfound?: boolean | undefined
}
/** 停下来的一处，后来考过没有：最近一次考它的题全对才算答对。`telling`：是以前哪一遍里停下来的；现在这一遍的不写。 */
export interface PauseView extends Pause { readonly result?: 'right' | 'missed' | undefined; readonly telling?: number | undefined }
/** 一次最多考几处，再多就成大考了。 */
const CHECK_MAX = 5
/** 「考我这几处」考哪几处：还没答对的先来；都答对过了，就都再考一次。 */
export function toCheck<T extends Pick<PauseView, 'result'>>(pauses: readonly T[]): T[] {
  const open = pauses.filter(({ result }) => result !== 'right')
  return (open.length > 0 ? open : pauses).slice(0, CHECK_MAX)
}

export interface LessonView extends PlanLesson {
  /** 和 `points` 一一对应。 */
  marks: PointView[]
  /** 开始过：上过课，或者出过题。开始过的不能删。 */
  started: boolean
  /** 白板上讲到第几段。 */
  at?: { part: number; title: string } | undefined
  /** 哪天听完的。 */
  on?: string | undefined
  taught: boolean
  /** 当前这一遍还有末题或答疑未结束，接着上时先回白板。 */
  waitingForAnswer?: boolean | undefined
  quiz?: QuizView | undefined
  /** 这节课停下来的地方，照上课的先后排。 */
  pauses: PauseView[]
  /** 最近一次围着停下来的地方出的题。 */
  check?: QuizView | undefined
  /** 重讲过才有：现在是第几遍，这一遍听完没有，学习者说想怎么听。 */
  again?: { readonly no: number; readonly over: boolean; readonly want?: string | undefined } | undefined
  /** 以前讲过的几遍，旧的在前。`on` 是哪天听的。 */
  past?: readonly { readonly no: number; readonly on: string }[] | undefined
  /** `marks` 和笔记照的是第几遍。就是现在这一遍时不写。 */
  heardIn?: number | undefined
  /** 听过的那一遍，是讲课规则大改以前写的。 */
  dated?: boolean | undefined
  /** 上到一半，讲课的规则改过了。`part`：听到第几段；`rest`：后面还有没听的可以换；`kept`：学习者说过照旧接着上。 */
  half?: { readonly part: number; readonly rest: boolean; readonly kept?: boolean | undefined } | undefined
  /** 这一节该做的都做了。 */
  done: boolean
}
/** 正在重讲，还没听完。 */
export const isAgain = ({ again }: Pick<LessonView, 'again'>): boolean => again?.over === false
/** 小测做了几题就放下了。导师提前出好、一题没动的不算，免得还没听完就被带去做题。 */
export const midQuiz = ({ quiz }: Pick<LessonView, 'quiz'>): boolean => quiz !== undefined && !quiz.done && quiz.answered > 0
export interface CourseView {
  course: Course
  phase: CoursePhase
  schedule?: Schedule | undefined
  /** 正等学习者回答的那批题。 */
  asking: Round | null
  lessons: LessonView[]
  /** 接下来该上哪一节。 */
  next: string | null
}

/** 每一节课在白板那边都有自己的一份记录，编号由对话编号和课号拼成。 */
export const lessonKey = (sessionId: string, lessonId: string): string => `${sessionId}--${lessonId}`
export function splitKey(key: string): { sessionId: string; lessonId: string | undefined } {
  const [, sessionId, lessonId] = /^(.+)--(l\d+)$/.exec(key) ?? []
  return sessionId === undefined ? { sessionId: key, lessonId: undefined } : { sessionId, lessonId }
}

/** 第几天是哪一天。日期写成 `2026-12-24`，不带钟点，免得差时区。 */
export function dayDate(startOn: string, day: number): string {
  const [year = 1970, month = 1, date = 1] = startOn.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date + day - 1)).toISOString().slice(0, 10)
}
/** 这一天是课程的第几天。 */
export const dayNumber = (startOn: string, date: string): number => Math.round((Date.parse(date) - Date.parse(startOn)) / 86_400_000) + 1
/** 今天的日期，按本机时区。 */
export function localDay(now = new Date()): string {
  const two = (n: number): string => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}
