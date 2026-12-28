/**
 * 学习主题：一个对话就是一个主题。新主题都是一门课（`course/`）；更早的主题有一堂白板课（教学）或一份诊断（复习考试），照样能打开。
 *
 * - 主页列表、顶部的模式开关和宿主端的规则切换都认这里的 `StudyMode`。
 * - 摘要只摆事实（讲到第几段、答了几题），不评价学得怎么样。
 */
import { z } from 'zod'

import { midQuiz } from './course/types.js'
import type { CourseKind, CoursePhase, CourseView } from './course/types.js'
import type { GoalPhase, GoalView } from './derive.js'
import { summarizeLecture } from './lecture/guide.js'
import type { LectureSummary } from './lecture/guide.js'
import type { LectureView } from './lecture/types.js'
import { SAFE_KEY } from './schema.js'
import type { Locale } from './schema.js'

export const StudyModeSchema = z.enum(['teach', 'review', 'course'])
export type StudyMode = z.infer<typeof StudyModeSchema>

/** 每个对话记一条：现在是哪种模式，上次什么时候学的。 */
export const StudyRecordSchema = z.object({
  v: z.literal(1), sessionId: z.string().regex(SAFE_KEY), mode: StudyModeSchema, openedAt: z.string(),
  /** 学习者自己起的名字；没有就用当时说的那句。 */
  title: z.string().min(1).max(120).optional(), pinned: z.boolean().optional(), away: z.boolean().optional(),
  /** 学习者什么时候删掉的。删掉的先留着，过了 `KEEP_DAYS` 天才真的没有。 */
  deletedAt: z.string().optional(),
  /** 正从这个对话搬过来，`carried` 是抄齐了。搬完两个都去掉。 */
  movedFrom: z.string().regex(SAFE_KEY).optional(), carried: z.boolean().optional(),
})
export type StudyRecord = z.infer<typeof StudyRecordSchema>

export type TeachSummary = LectureSummary
export interface ReviewSummary {
  readonly phase: GoalPhase
  readonly answered: number
  /** 有一题在等学习者回答。 */
  readonly pending: boolean
}
/** 某一天做过的事：白板上听了几步，答了几题。 */
export interface ActivityDay { readonly date: string; readonly steps: number; readonly answers: number }

export interface CourseSummary {
  readonly kind: CourseKind
  readonly phase: CoursePhase
  readonly total: number
  readonly done: number
  /** 接下来那一节：第几节、叫什么、开始过没有。`quiz` 是小测做到一半，做了几题。 */
  readonly next?: { readonly no: number; readonly title: string; readonly started: boolean; readonly taught?: boolean; readonly quiz?: { readonly answered: number; readonly total: number } }
}
export interface StudyTopic {
  readonly sessionId: string
  readonly title: string
  /** 改过名时，原来的那句。 */
  readonly original?: string
  readonly pinned?: boolean
  /** 收起来了：不摆在主页外面，什么都没删。 */
  readonly away?: boolean
  /** 删掉了：只在「最近删除」里看得到，导师也不再管它。 */
  readonly deletedAt?: string
  readonly background?: string
  readonly locale: Locale
  readonly mode: StudyMode
  readonly lastAt: string
  readonly teach: TeachSummary | null
  readonly review: ReviewSummary | null
  readonly course: CourseSummary | null
}

function summarizeCourse({ course, phase, lessons, next }: CourseView): CourseSummary {
  const at = lessons.findIndex(({ id }) => id === next)
  const lesson = lessons[at]
  const quiz = lesson?.quiz
  return {
    kind: course.kind, phase, total: lessons.length, done: lessons.filter(({ done }) => done).length,
    ...(lesson ? { next: { no: at + 1, title: lesson.title, started: lesson.started, taught: lesson.taught, ...(quiz && midQuiz(lesson) ? { quiz: { answered: quiz.answered, total: quiz.items.length } } : {}) } } : {}),
  }
}

/** 学习者能自己改的几样。`title` 为 null 就是用回原来的名字。 */
export const ArrangeSchema = z.object({ title: z.string().trim().min(1).max(120).nullable().optional(), pinned: z.boolean().optional(), away: z.boolean().optional() })
export type Arrange = z.infer<typeof ArrangeSchema>

/** 套上学习者自己的整理：名字、置顶、收起来、删掉。 */
export function arranged(topic: StudyTopic, record: Pick<StudyRecord, 'title' | 'pinned' | 'away' | 'deletedAt'> | undefined): StudyTopic {
  const { original = topic.title, pinned: _, away: __, deletedAt: ___, ...rest } = topic
  const own = record?.title !== undefined && record.title !== original
  return { ...rest, title: own ? record.title! : original, ...(own ? { original } : {}), ...(record?.pinned ? { pinned: true } : {}), ...(record?.away ? { away: true } : {}), ...(record?.deletedAt ? { deletedAt: record.deletedAt } : {}) }
}

export function summarizeTopic(input: {
  readonly sessionId: string
  readonly mode: StudyMode
  readonly record: StudyRecord | undefined
  readonly lecture: LectureView | undefined
  readonly goal: GoalView | undefined
  readonly course?: CourseView | undefined
}): StudyTopic | undefined {
  const { sessionId, mode, record, lecture, goal, course } = input
  if (course) {
    const { topic, locale, createdAt } = course.course
    return { sessionId, mode, title: topic, locale, lastAt: record && record.openedAt > createdAt ? record.openedAt : createdAt, teach: null, review: null, course: summarizeCourse(course) }
  }
  const lesson = lecture?.lecture
  // 两边都开过时，标题用先开的那个
  const first = lesson && (!goal || lesson.createdAt <= goal.goal.createdAt)
    ? { title: lesson.topic, background: lesson.background, locale: lesson.locale }
    : goal && { title: goal.goal.text, background: goal.goal.intake.background?.text, locale: goal.goal.locale }
  if (!first) return undefined
  const background = first.background ?? lesson?.background ?? goal?.goal.intake.background?.text
  const times = [
    record?.openedAt, lesson?.createdAt, lecture?.segments.at(-1)?.createdAt,
    goal?.goal.createdAt, ...(goal?.probes ?? []).flatMap(({ askedAt, answer }) => [askedAt, answer?.at]),
  ].filter((at): at is string => at !== undefined)
  return {
    sessionId, mode, title: first.title, locale: first.locale,
    ...(background === undefined ? {} : { background }),
    lastAt: times.reduce((a, b) => (a > b ? a : b)),
    teach: lecture ? summarizeLecture(lecture) : null,
    review: goal ? { phase: goal.phase, answered: goal.probes.filter(({ answer }) => answer !== undefined).length, pending: goal.pendingProbe !== null } : null,
    course: null,
  }
}
