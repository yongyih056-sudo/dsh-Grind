/** 把课程的接口、提示词和工具接到宿主上。入口文件只管开存储、定模式。 */
import type { Context } from '@deepseek-ai/cordis'
import type { SystemPrompt } from '@deepseek-ai/dsh-system-prompt'

import { isWalk } from '../../model/course/gauge.js'
import { lessonKey, splitKey, waysOf } from '../../model/course/types.js'
import { pending } from '../../model/lecture/pending.js'
import { registerBookHttp } from '../book/http.js'
import { broughtExam } from '../book/exam.js'
import { broughtBooks, clipsFor, nameSheets, pagesFor, questionsFor } from '../book/mount.js'
import type { BookSide } from '../book/mount.js'
import { createBookTool } from '../book/tool.js'
import type { WebServerLike } from '../http.js'
import type { Waits, WakeResult } from '../lecture/prompt.js'
import type { LectureStore } from '../lecture/store.js'
import type { TeachRoute } from '../lecture/tools.js'
import { hostSearch } from '../textbooks/search.js'
import { hostDeepSeek } from '../web/deepseek.js'
import { registerWebHttp } from '../web/http.js'
import { COURSE_PREFIX, createCourseHandler } from './http.js'
import { nameChat } from './name-chat.js'
import { aheadOf, hintOf, registerCoursePrompt } from './prompt.js'
import { saveNotes } from './save-notes.js'
import { CourseError } from './store.js'
import type { CourseStore } from './store.js'
import { createCourseRegistry } from './tools.js'

export interface CourseSide {
  readonly store: CourseStore
  readonly lectures: LectureStore | undefined
  readonly running: (sessionId: string) => boolean
  /** 导师这一轮在按课程的规则做事。 */
  readonly active: (sessionId: string) => boolean
  readonly wake: (sessionId: string, text: string, waits?: Waits) => WakeResult
  readonly onAnswer: (count: number) => void
  /** 小测里答错的题，后来在每天回顾里答对了没有。 */
  readonly settled?: (sessionId: string, lessonId: string, quizNo: number, index: number) => boolean
  /** 学习者带来的教材和资料。 */
  readonly shelf: BookSide
  /** 学习者给这门课改的名字。 */
  readonly title?: (sessionId: string) => string | undefined
}

export function registerCourseHttp(ctx: Context, server: WebServerLike, side: CourseSide): () => void {
  // 教材查询需要先删掉原话。预设里的通用联网工具会附上原问题，开课时不要让导师另搜。
  const stop = ctx.get('tools')?.guard?.(({ name, agent }) => {
    if (!agent || (name !== 'web_search' && name !== 'web_fetch')) return
    if (!side.active(String(agent.id))) return
    const course = side.store.view(String(agent.id))?.course
    if (course?.textbooks && !course.plan) return 'The course page handles textbook lookup. Do not search or fetch pages during intake.'
  })
  const disposers = [registerBookHttp(server, side.shelf), registerWebHttp(server, { books: side.shelf.books, deepseek: hostDeepSeek(ctx) }), server.register({
    kind: 'prefix', path: COURSE_PREFIX, auth: 'required',
    handler: createCourseHandler({ ...side, shelf: () => side.shelf.books.list(), search: hostSearch(ctx), save: (...args) => saveNotes(ctx, ...args), name: (...args) => nameChat(ctx, ...args), books: (wanted) => broughtBooks(side.shelf, wanted), exam: (ids) => broughtExam(side.shelf.books, ids) }),
  })]
  return () => { stop?.(); for (const dispose of disposers) dispose() }
}

export const mountCoursePrompt = (systemPrompt: unknown, { store, lectures, active, settled }: CourseSide): (() => void) =>
  registerCoursePrompt(systemPrompt as SystemPrompt, store, lectures, active, settled)

export const courseTools = (ctx: Context, { store, lectures, active, shelf }: CourseSide): ReturnType<typeof createCourseRegistry> =>
  createCourseRegistry(ctx, store, active, (sessionId) => hintOf(store, lectures, sessionId), (isLinked) => createBookTool(ctx, shelf, isLinked, (sessionId, id) => store.recordReading(sessionId, id)), shelf.books)

/** 白板工具在课程里往哪一节写。 */
export const courseRoute = ({ store, lectures, shelf }: Pick<CourseSide, 'store' | 'lectures' | 'shelf'>): TeachRoute => ({
  has: (sessionId) => store.has(sessionId),
  keyOf: (sessionId, lesson, kind) => {
    const { course, lessons } = store.need(sessionId)
    if (!lesson && kind === 'answer' && lectures) {
      // 新课也可能已经播放了。只要其他白板还有未答的问题，必须写清回答属于哪一节。
      const other = lessons.find(({ id }) => {
        if (id === course.open) return false
        const view = lectures.view(lessonKey(sessionId, id))
        return view && pending(view).ids.length > 0
      })
      if (other) throw new CourseError('conflict', `rejected: specify lesson explicitly. Lesson ${other.id} still has a pending question. No answer was written.`)
    }
    // 忘了写是哪一节时：正提前备着下一节，就是那一节
    const id = lesson ?? (kind === 'answer' ? course.open : aheadOf(store, lectures, sessionId) ?? course.open)
    const key = id === undefined ? undefined : lessonKey(sessionId, id)
    if (key === undefined || !lectures?.has(key)) {
      throw new CourseError('conflict', `rejected: ${lesson ? `lesson ${lesson} has not been opened by the learner` : 'no lesson is open'}. ${course.open ? `The open lesson is ${course.open}.` : 'Wait for the learner to open one.'}`)
    }
    return key
  },
  hint: (sessionId) => hintOf(store, lectures, sessionId),
  ways: (sessionId) => waysOf(store.need(sessionId).course),
  subject: (board) => {
    const { sessionId, lessonId } = splitKey(board)
    const { course } = store.need(sessionId)
    return [course.topic, course.plan?.lessons.find(l => l.id === lessonId)?.unit]
  },
  points: (board) => { const { sessionId, lessonId } = splitKey(board); return store.need(sessionId).course.plan?.lessons.find(({ id }) => id === lessonId)?.points ?? [] },
  planned: (board) => { const { sessionId, lessonId } = splitKey(board); const lesson = store.need(sessionId).course.plan?.lessons.find(({ id }) => id === lessonId); return lesson && !isWalk(lesson) ? lesson : undefined },
  pages: (sessionId, steps, onBoard) => pagesFor(shelf, sessionId, steps, onBoard),
  questions: (sessionId, steps, onBoard) => questionsFor(shelf, sessionId, steps, onBoard),
  clips: (sessionId, steps, onBoard) => clipsFor(shelf, sessionId, steps, onBoard),
  named: (sessionId, steps) => nameSheets(shelf, sessionId, steps, store.need(sessionId).course.locale),
})
