/** 只在有课程的会话里加课程协议、讲课协议和当前进度。协议按阶段给：摸底/排课不背整份讲课协议，确认路线后才给。 */
import type { SystemPrompt } from '@deepseek-ai/dsh-system-prompt'

import { courseHint, courseSummary } from '../../model/course/guide.js'
import { leftBy } from '../../model/course/carry.js'
import type { Settled } from '../../model/course/guide.js'
import { isAgain, isNewcomer, lessonKey, localDay, splitKey } from '../../model/course/types.js'
import type { Course, CourseView } from '../../model/course/types.js'
import { lastWordOpen, progressOf, waitingHint } from '../../model/lecture/guide.js'
import { bestOf } from '../../model/lecture/tellings.js'
import type { LectureView } from '../../model/lecture/types.js'
import { BOOK_PROTOCOL, EXAM_PROTOCOL, PAPER_PROTOCOL, WEB_PROTOCOL } from '../book/protocol.js'
import { demosFor } from '../lecture/demos.js'
import { LECTURE_PROTOCOL, LESSON_KINDS_PROTOCOL } from '../lecture/protocol.js'
import type { LectureStore } from '../lecture/store.js'
import { COURSE_PROTOCOL } from './protocol.js'
import { COURSE_PROTOCOL_INTAKE, COURSE_PROTOCOL_PLANNING } from './protocol-split.js'
import type { CourseStore } from './store.js'

type ProtocolCourse = Pick<Course, 'confirmedAt' | 'plan' | 'books' | 'exam' | 'basics' | 'rounds' | 'intakeSkippedAt' | 'textbooks' | 'kind' | 'locale' | 'topic'>

/** 还在摸底/排课，还是已经确认路线开始上课。 */
function planningLike(course: ProtocolCourse): boolean {
  if (course.confirmedAt !== undefined) return false
  if (course.plan !== undefined) return true
  if (course.rounds.some(({ answers }) => answers === undefined)) return false
  if (course.exam) return course.exam.picked !== undefined && course.exam.topics !== undefined && course.basics !== undefined
  if (course.textbooks && !['skip', 'use'].includes(course.textbooks.step)) return false
  return course.basics !== undefined && (course.rounds.length > 0 || course.intakeSkippedAt !== undefined || isNewcomer(course))
}

/** 这一阶段该给导师看的协议。书/卷子/论文/网课的附加协议仍按带了什么给。 */
export function courseProtocols(course: ProtocolCourse): string[] {
  const { books = [], exam, confirmedAt } = course
  const teaching = confirmedAt !== undefined
  const planning = !teaching && planningLike(course)
  return [
    teaching ? COURSE_PROTOCOL : planning ? COURSE_PROTOCOL_PLANNING : COURSE_PROTOCOL_INTAKE,
    ...(planning ? [LESSON_KINDS_PROTOCOL] : []),
    ...(books.some(({ article, kind }) => !article && kind !== 'web') ? [BOOK_PROTOCOL] : []),
    ...(books.some(({ kind }) => kind === 'web') ? [WEB_PROTOCOL] : []),
    ...(books.some(({ article }) => article) ? [PAPER_PROTOCOL] : []),
    ...(exam ? [EXAM_PROTOCOL] : []),
    ...(teaching ? [LECTURE_PROTOCOL] : []),
  ]
}

/** 每一段都写好了，学习者也没在等：没有欠着的回应，没举着手。 */
function readyFor(lecture: LectureView): boolean { const { complete, owed } = progressOf(lecture); return complete && !owed && waitingHint(lecture) === undefined }
type LectureMap = ReadonlyMap<string, readonly LectureView[]>
/** 一次取齐课程视图和每节的讲课记录；旧注入实现没有批量接口时退回逐节读取。 */
function builtOf(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): { view: CourseView; lectures: Map<string, LectureView[]> } | undefined {
  if (typeof store.viewWithLectures === 'function') return store.viewWithLectures(sessionId)
  const view = store.view(sessionId)
  if (!view) return undefined
  const map = new Map<string, LectureView[]>()
  for (const { id } of view.lessons) map.set(id, lectures?.tellings(lessonKey(sessionId, id)) ?? [])
  return { view, lectures: map }
}
/** 正开着的那一节在白板上的进度；调用方已经算好课程视图时直接用，不再重算整门课。 */
function openIn(view: CourseView | undefined, byLesson: LectureMap | undefined): LectureView | undefined {
  const open = view?.course.open
  return open === undefined ? undefined : byLesson?.get(open)?.at(-1)
}
/** 正开着的备好了、或者还没开课时，提前备的是哪一节。 */
function aheadIn(view: CourseView | undefined, open: LectureView | undefined, byLesson: LectureMap | undefined): string | undefined {
  if (!view || !byLesson) return undefined
  if (open && !readyFor(open)) return undefined
  return view.lessons.find(({ id }) => { const lecture = byLesson.get(id)?.at(-1); return lecture?.lecture.early === true && lecture.segments.length === 0 })?.id
}
/** 正开着的那一节在白板上的进度。 */
export function openLecture(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): LectureView | undefined {
  const built = builtOf(store, lectures, sessionId)
  return built ? openIn(built.view, built.lectures) : undefined
}
/** 正开着的那一节都备好了（或者还没开课），程序又请导师提前备的是哪一节。 */
export function aheadOf(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): string | undefined {
  const built = builtOf(store, lectures, sessionId)
  if (!built) return undefined
  return aheadIn(built.view, openIn(built.view, built.lectures), built.lectures)
}
export function hintOf(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): string {
  const built = builtOf(store, lectures, sessionId)
  if (!built) { store.need(sessionId); return '' }
  const open = openIn(built.view, built.lectures)
  return courseHint(built.view, open, aheadIn(built.view, open, built.lectures))
}
/** 最后那道自己写的题跳过了：没有回应可等，也就没有别的事会让导师接着去出小测。返回该对它说的话。 */
export function quizNext(store: CourseStore, lectures: LectureStore, key: string): string | undefined {
  const { sessionId, lessonId } = splitKey(key)
  const built = builtOf(store, lectures, sessionId)
  const [view, lecture] = [built?.view, lessonId === undefined ? undefined : built?.lectures.get(lessonId)?.at(-1)]
  const at = view?.lessons.findIndex(({ id }) => id === lessonId) ?? -1
  const lesson = view?.lessons[at]
  if (!view || !lecture || !lesson || lesson.quiz || view.course.open !== lessonId || !readyFor(lecture) || lastWordOpen(lecture)) return undefined
  return view.course.locale === 'zh' ? `请出第 ${at + 1} 节「${lesson.title}」的小测。` : `Please make the quiz for lesson ${at + 1}, "${lesson.title}".`
}

export function registerCoursePrompt(
  systemPrompt: Pick<SystemPrompt, 'section' | 'context'>, store: CourseStore, lectures: LectureStore | undefined, isActive: (sessionId: string) => boolean,
  /** 这道题后来在每天回顾里答对了没有。 */
  settled: (sessionId: string, ...at: Parameters<Settled>) => boolean = () => false,
): () => void {
  const idOf = (assembly: { agent?: { id?: unknown } | undefined }): string | undefined => {
    const id = String(assembly.agent?.id ?? '')
    return store.has(id) && isActive(id) ? id : undefined
  }
  const disposeSection = systemPrompt.section({
    name: 'learning-course:protocol', order: 655, interpolate: false,
    text: (assembly) => {
      const id = idOf(assembly)
      if (id === undefined) return ''
      const record = store.record(id)
      return record ? courseProtocols(record).join('\n\n') : ''
    },
  })
  const disposeContext = systemPrompt.context({
    name: 'learning-course:state', order: 255, interpolate: false,
    text: (assembly) => {
      const id = idOf(assembly)
      const built = id === undefined ? undefined : builtOf(store, lectures, id)
      const view = built?.view
      if (id === undefined || !view || !built) return ''
      const live = openIn(view, built.lectures)
      const ahead = aheadIn(view, live, built.lectures)
      const text = courseSummary(view, live, localDay(), ahead, (...at) => settled(id, ...at), (lesson) => leftBy(bestOf(built.lectures.get(lesson.id) ?? []), lesson.points))
      if (view.course.checking) return text
      // 提前备课不能沿用上一节的插话、游标和单元。
      const target = view.lessons.find(l => l.id === (ahead ?? view.course.open))
      if (!target || target.kind !== 'lesson' || (!ahead && !live)) return text
      // 重讲不抹掉旧卷和进度，整门课仍可能显示已完成。只恢复正在重讲的这一节。
      const replay = view.phase === 'finished' && !ahead && live && isAgain(target)
      if (view.phase !== 'learning' && !replay) return text
      return text + demosFor(ahead ? undefined : live, target, view.course.topic)
    },
  })
  return () => { disposeContext(); disposeSection() }
}
