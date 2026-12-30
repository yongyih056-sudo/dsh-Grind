/** 只在有课程的会话里加课程协议、讲课协议和当前进度。两份协议一直都给，免得每换一步开头就变，前面的缓存全作废。 */
import type { SystemPrompt } from '@deepseek-ai/dsh-system-prompt'

import { courseHint, courseSummary } from '../../model/course/guide.js'
import { leftBy } from '../../model/course/carry.js'
import { isWalk } from '../../model/course/gauge.js'
import type { Settled } from '../../model/course/guide.js'
import { isAgain, lessonKey, localDay, splitKey } from '../../model/course/types.js'
import { lastWordOpen, progressOf, waitingHint } from '../../model/lecture/guide.js'
import type { LectureView } from '../../model/lecture/types.js'
import { BOOK_PROTOCOL, EXAM_PROTOCOL, TEXT_PROTOCOL, WEB_PROTOCOL } from '../book/protocol.js'
import { demosFor } from '../lecture/demos.js'
import { LECTURE_PROTOCOL } from '../lecture/protocol.js'
import type { LectureStore } from '../lecture/store.js'
import { voiceFor } from '../lecture/voice.js'
import { COURSE_PROTOCOL } from './protocol.js'
import { REVIEW_PROTOCOL } from './review-protocol.js'
import type { CourseStore } from './store.js'

/** 每一段都写好了，学习者也没在等：没有欠着的回应，没举着手。 */
export function readyFor(lecture: LectureView): boolean { const { complete, owed } = progressOf(lecture); return complete && !owed && waitingHint(lecture) === undefined }
/** 正开着的那一节在白板上的进度。 */
export function openLecture(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): LectureView | undefined {
  const open = store.view(sessionId)?.course.open
  return open === undefined ? undefined : lectures?.view(lessonKey(sessionId, open))
}
/** 正开着的那一节都备好了（或者还没开课），程序又请导师提前备的是哪一节。 */
export function aheadOf(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): string | undefined {
  const view = store.view(sessionId)
  if (!view || !lectures) return undefined
  const open = openLecture(store, lectures, sessionId)
  if (open && !readyFor(open)) return undefined
  return view.lessons.find(({ id }) => { const lecture = lectures.view(lessonKey(sessionId, id)); return lecture?.lecture.early === true && lecture.segments.length === 0 })?.id
}
export function hintOf(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): string {
  return courseHint(store.need(sessionId), openLecture(store, lectures, sessionId), aheadOf(store, lectures, sessionId))
}
/** 最后那道自己写的题跳过了：没有回应可等，也就没有别的事会让导师接着去出小测。返回该对它说的话。 */
export function quizNext(store: CourseStore, lectures: LectureStore, key: string): string | undefined {
  const { sessionId, lessonId } = splitKey(key)
  const [view, lecture] = [store.view(sessionId), lectures.view(key)]
  const at = view?.lessons.findIndex(({ id }) => id === lessonId) ?? -1
  const lesson = view?.lessons[at]
  if (!view || !lecture || !lesson || lesson.quiz || isWalk(lesson) || view.course.open !== lessonId || !readyFor(lecture) || lastWordOpen(lecture)) return undefined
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
      const { books = [], exam, kind: goal, locale } = store.view(id)?.course ?? {}
      return [COURSE_PROTOCOL, ...(goal === 'review' ? [REVIEW_PROTOCOL] : []), ...(books.some(({ kind }) => kind !== 'web') ? [BOOK_PROTOCOL] : []), ...(books.some(({ kind }) => kind === 'web') ? [WEB_PROTOCOL] : []), ...(books.some(({ kind }) => kind === 'text') ? [TEXT_PROTOCOL] : []), ...(exam ? [EXAM_PROTOCOL] : []), LECTURE_PROTOCOL, voiceFor(locale)].filter(Boolean).join('\n\n')
    },
  })
  const disposeContext = systemPrompt.context({
    name: 'learning-course:state', order: 255, interpolate: false,
    text: (assembly) => {
      const id = idOf(assembly)
      const view = id === undefined ? undefined : store.view(id)
      if (id === undefined || !view) return ''
      const live = openLecture(store, lectures, id)
      const ahead = aheadOf(store, lectures, id)
      const text = courseSummary(view, live, localDay(), ahead, (...at) => settled(id, ...at), (lesson) => leftBy(lectures?.best(lessonKey(id, lesson.id)), lesson.points))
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
