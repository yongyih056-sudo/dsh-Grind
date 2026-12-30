/**
 * 主页和模式开关的共享状态：现在在主页还是在某个主题里、学过哪些主题、每个主题是哪种模式。
 *
 * - 面板可能随宿主切换对话重新挂载，所以没写完的表单和「正在开始」也放在这里，不放在组件里。
 * - 主题内容都由宿主端给出，这里只缓存。写操作发出后，先前发出的读取作废重读，不会把开关拨回去。
 */
import { useSyncExternalStore } from 'react'

import type { Source } from '../../model/course/schema.js'
import type { CourseKind } from '../../model/course/types.js'
import { SHARED_FORMAT, SHARED_VERSION } from '../../model/course/shared.js'
import type { ActivityDay, Arrange, StudyMode, StudyTopic } from '../../model/study.js'
import { addPath, broughtNow, clearTray, trayState, traysNow } from '../book/tray.js'
import { bookText } from '../book/text.js'
import { headTo } from '../course/state.js'
import type { Stop } from '../course/state.js'
import { startGoal } from '../data.js'
import { httpApi } from '../lecture/api.js'
import { ApiError, post, request } from '../request.js'
import { getLocale } from '../text.js'

/** 宿主提供的动作，由 `host.ts` 接上。 */
export interface StudyHost {
  /** 「学习」里开着的那段对话，不是宿主主区里的那个。 */
  currentSession(): string | undefined
  /** 还没说过话的空白对话。 */
  isBlank(sessionId: string): boolean
  /** 还在列表里，没归档也没删。 */
  canOpen(sessionId: string): boolean
  /** 在「学习」里打开，宿主的主区不动。 */
  openSession(sessionId: string): void
  /** 等宿主读完工作区和对话列表，等太久就先放行。 */
  ready(): Promise<void>
  /** 新建一个对话，不切过去。绝不拿现成的空白对话来用：那是学习者自己的。 */
  newSession(): Promise<string>
  showPanel(): void
}
export class NoWorkspaceError extends Error {}
/** 别人发来的文件放不进来：不是课；新版存的；坏了。 */
export type TakeTrouble = 'not-course' | 'newer' | 'broken'

/** 新主题只要两样：学什么、哪种学法。基础、目标和时间在后面用选择题问。`source` 是照着学的材料，从对话或文件带过来。 */
/** `chosen`：学法是他自己挑的，不是先替他选的。 */
export interface Draft { readonly kind: CourseKind; readonly chosen?: boolean | undefined; readonly topic: string; readonly source?: Source | undefined }
export interface StudyState {
  /** `sample` 是试听课，看完回到来的地方；`recall` 是今日回顾。 */
  readonly place: 'home' | 'study' | 'sample' | 'recall'
  readonly sampleFrom: 'home' | 'study'
  /** 对话编号对应的主题。null 是普通对话，没有这一项是还没读过。 */
  readonly topics: Readonly<Record<string, StudyTopic | null>>
  /** 主页列表的顺序，null 是还没读过。 */
  readonly order: readonly string[] | null
  readonly failed: boolean
  /** 每天学了多少，还有第一次来学是什么时候。null 是还没读过。 */
  readonly activity: { readonly days: readonly ActivityDay[]; readonly firstAt: string | null } | null
  /** 刚删掉的那个主题，底下留一条能撤销。 */
  readonly removed: string | null
  /** 点了还没开过的那种模式：先看它的开始表单，导师不受影响。 */
  readonly peek: { readonly sessionId: string; readonly mode: StudyMode } | null
  readonly draft: Draft
  /** 白板旁边的对话有没有打开，收起来也不影响导师。没动过就是 null：只有老的复习考试默认打开，其余都收着，把地方让给白板。 */
  readonly chatOpen: boolean | null
  /** 窗口窄、一次只看一边时，现在看的是哪边。 */
  readonly side: 'board' | 'chat'
  readonly starting: boolean
  readonly startError: 'failed' | 'no-workspace' | 'model-gone' | TakeTrouble | null
}

const EMPTY_DRAFT: Draft = { kind: 'short', topic: '' }
const INITIAL: StudyState = {
  place: 'home', sampleFrom: 'home', topics: {}, order: null, failed: false, activity: null, removed: null, peek: null, draft: EMPTY_DRAFT, chatOpen: null, side: 'board', starting: false, startError: null,
}

let state = INITIAL
let host: StudyHost | undefined
let writes = 0
let homesShown = 0
/** 我们建好了、课却没开成的空白对话，下次接着用，免得越堆越多。 */
let spare: string | undefined
const listeners = new Set<() => void>()

function patch(next: Partial<StudyState>): void {
  state = { ...state, ...next }
  for (const listener of [...listeners]) listener()
}
const putTopic = (sessionId: string, topic: StudyTopic | null): void => patch({ topics: { ...state.topics, [sessionId]: topic } })

export const getStudy = (): StudyState => state
export const watchStudy = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export function useStudy(): StudyState {
  return useSyncExternalStore(watchStudy, getStudy, getStudy)
}
/** 这个对话现在该显示哪一边；还没读到或是普通对话时没有。 */
export function shownMode({ topics, peek }: StudyState, sessionId: string): StudyMode | undefined {
  if (topics[sessionId]?.deletedAt) return undefined
  return peek?.sessionId === sessionId ? peek.mode : topics[sessionId]?.mode
}

/** 主页在屏幕上时登记着。宿主一换到别的页面，主页就会卸载。 */
export function homeShown(): () => void {
  homesShown += 1
  return () => { homesShown -= 1 }
}

export function bindStudyHost(next: StudyHost): () => void {
  host = next
  return () => { if (host === next) host = undefined }
}

/* ------------------------------------------------------------- 读取 */

async function read<T>(path: string, apply: (reply: T) => void): Promise<void> {
  try {
    let seen: number
    let reply: T
    do {
      seen = writes
      reply = await request<T>(path, undefined, 'study')
    } while (seen !== writes)
    apply(reply)
  } catch {
    patch({ failed: true })
  }
}

export const loadTopics = (): Promise<void> => read<{ topics: StudyTopic[] }>('/topics', ({ topics }) => {
  patch({ failed: false, order: topics.map(({ sessionId }) => sessionId), topics: { ...state.topics, ...Object.fromEntries(topics.map((topic) => [topic.sessionId, topic])) } })
})
export const loadTopic = (sessionId: string): Promise<void> =>
  read<{ topic: StudyTopic | null }>(`/topic?sessionId=${encodeURIComponent(sessionId)}`, ({ topic }) => {
    patch({ failed: false })
    putTopic(sessionId, topic)
  })
export const loadActivity = (): Promise<void> => read<NonNullable<StudyState['activity']>>('/activity', ({ days, firstAt }) => patch({ activity: { days, firstAt } }))

/* ------------------------------------------------------------- 走动 */

export function goHome(): void {
  patch({ place: 'home', peek: null, startError: null })
  void loadTopics()
}

export function openSample(): void {
  if (state.place !== 'sample') patch({ place: 'sample', sampleFrom: state.place === 'study' ? 'study' : 'home' })
}
export function closeSample(): void {
  if (state.sampleFrom === 'study') patch({ place: 'study' })
  else goHome()
}

export const showRecall = (): void => patch({ place: 'recall', peek: null, startError: null })

export const showSide = (side: StudyState['side']): void => patch({ side })
export const chatOpenIn = ({ chatOpen }: StudyState, mode: StudyMode): boolean => chatOpen ?? mode === 'review'
export const setChatOpen = (chatOpen: boolean): void => patch({ chatOpen })
/** 「看对话」：宽窗口打开右边那一栏，窄窗口换到对话那一边。 */
export const showChat = (): void => patch({ chatOpen: true, side: 'chat' })

/** 告诉宿主端打开了哪个主题、用哪种模式。先在界面上生效，失败就重读实际情况。 */
function enter(sessionId: string, mode?: StudyMode): void {
  const seen = (writes += 1)
  const topic = state.topics[sessionId]
  if (topic && mode && topic.mode !== mode) putTopic(sessionId, { ...topic, mode })
  post<{ topic: StudyTopic | null }>('/open', { sessionId, ...(mode ? { mode } : {}) }, 'study').then(
    (reply) => { if (seen === writes) putTopic(sessionId, reply.topic) },
    () => { void loadTopic(sessionId) },
  )
}

/** 置顶、改名、收起来。先在界面上生效，没存成就重读实际情况。 */
export async function arrangeTopic(sessionId: string, change: Arrange): Promise<void> {
  const topic = state.topics[sessionId]
  if (!topic) return
  writes += 1
  const { original = topic.title, ...rest } = topic
  const title = change.title === undefined ? topic.title : change.title ?? original
  putTopic(sessionId, { ...rest, ...(title === original ? {} : { original }), title, pinned: change.pinned ?? topic.pinned ?? false, away: change.away ?? topic.away ?? false })
  try { putTopic(sessionId, (await post<{ topic: StudyTopic }>('/arrange', { sessionId, ...change }, 'study')).topic) } catch { await loadTopics() }
}

/** 删掉、放回来、彻底删掉。这几样要等真的存好了才算数，没存成返回 false。 */
async function settle(sessionId: string, how: 'remove' | 'restore' | 'erase'): Promise<boolean> {
  writes += 1
  try { putTopic(sessionId, (await post<{ topic: StudyTopic | null }>(`/${how}`, { sessionId }, 'study')).topic) } catch { await loadTopics(); return false }
  patch({ removed: how === 'remove' ? sessionId : state.removed === sessionId ? null : state.removed })
  return true
}
export const removeTopic = (sessionId: string): Promise<boolean> => settle(sessionId, 'remove')
export const restoreTopic = (sessionId: string): Promise<boolean> => settle(sessionId, 'restore')
export const eraseTopic = (sessionId: string): Promise<boolean> => settle(sessionId, 'erase')
export const forgetRemoved = (): void => patch({ removed: null })

/** 点一个主题：一门课先到它的课程页，说了要去哪一节才直接去。 */
export function openTopic(sessionId: string, to: Stop = 'route'): void {
  // 打不开就停在原地，别的都先不动
  host?.openSession(sessionId)
  headTo(sessionId, to)
  patch({ place: 'study', peek: null, side: 'board', startError: null })
  enter(sessionId)
  host?.showPanel()
}

/** 切换模式。那一边还没开过，就只显示它的开始表单。 */
export function switchMode(sessionId: string, mode: StudyMode): void {
  const topic = state.topics[sessionId]
  if (!topic || topic.course) return patch({ peek: null, startError: null })
  if (topic[mode] === null) return patch({ peek: { sessionId, mode }, startError: null })
  patch({ peek: null, startError: null })
  if (topic.mode !== mode) enter(sessionId, mode)
}

/** 从对话里的卡片打开白板，显示卡片所属的那一边。 */
export function showBoard(mode: StudyMode, sessionId = host?.currentSession()): void {
  patch({ place: 'study', side: 'board' })
  if (sessionId) host?.openSession(sessionId)
  if (sessionId) void loadTopic(sessionId).then(() => switchMode(sessionId, mode))
  host?.showPanel()
}

/** 某一边刚开始：收起表单，读回最新的主题。 */
export function topicStarted(sessionId: string): Promise<void> {
  writes += 1
  patch({ peek: null })
  return loadTopic(sessionId)
}

/**
 * 「考考我」「去听课」：主题和背景都有了，那一边没开过就直接开始，不让学习者再填一遍。
 * 没成功就停在它的开始表单上，内容已经填好，再点一次就行。
 */
export async function continueAs(sessionId: string, mode: StudyMode): Promise<void> {
  const topic = state.topics[sessionId]
  if (!topic || state.starting) return
  if (topic[mode] !== null) return switchMode(sessionId, mode)
  patch({ peek: { sessionId, mode }, starting: true, startError: null })
  const { title, locale } = topic
  const known = topic.background ? { background: topic.background } : {}
  try {
    if (mode === 'teach') await httpApi(sessionId).start({ topic: title, locale, ...known })
    else await startGoal({ sessionId, goal: title, locale, intake: known })
    await topicStarted(sessionId)
  } catch {
    patch({ startError: 'failed' })
  } finally {
    patch({ starting: false })
  }
}

/* ------------------------------------------------------------- 开始新的主题 */

export const editDraft = (change: Partial<Draft>): void => patch({ draft: { ...state.draft, ...change }, startError: null })

/** 从别的对话或文件过来：材料和题目填好，停在主页上，怎么学还是学习者自己定。 */
export function learnFrom(source: Source, topic: string): void {
  editDraft({ source, topic: topic.slice(0, 300) })
  goHome()
  host?.showPanel()
}

/** 正在 DSH 里看的 PDF、Word、PPT：收进来，停在主页上勾章节。 */
export function learnBook(path: string, name: string): void {
  void addPath(path, name)
  goHome()
  host?.showPanel()
}

/** 点一个现成的主题就直接开始。没成功时它留在输入框里。 */
export function startIdea(topic: string): Promise<void> {
  editDraft({ topic, source: undefined })
  return startTopic()
}

/** 每门课都用自己新建的对话。等的时候学习者已经离开主页，就安静停下。 */
async function settleSession(target: StudyHost): Promise<string | undefined> {
  const fromHome = homesShown > 0
  const left = (): boolean => fromHome && homesShown === 0
  await target.ready()
  if (left()) return undefined
  const sessionId = spare !== undefined && target.canOpen(spare) && target.isBlank(spare) ? spare : await target.newSession()
  spare = sessionId
  if (left()) return undefined
  target.openSession(sessionId)
  target.showPanel()
  return sessionId
}

/** 换了模型以后，先建好还没用上的对话就不要了。 */
export const forgetSpare = (): void => { spare = undefined }

/** 没写题目，就用带来的东西起名。 */
function titleOf({ names, chapter, papers, exams, books, articles }: NonNullable<ReturnType<typeof broughtNow>>): string {
  const copy = bookText(getLocale())
  return articles.length > 0 ? copy.article.title(articles) : exams.length > 0 ? copy.examTitle(names, papers, books.length > 0) : copy.title(names, chapter)
}
const troubleOf = (error: unknown): 'no-workspace' | 'model-gone' | 'failed' => (error instanceof NoWorkspaceError ? 'no-workspace' : error instanceof ApiError && error.code === 'model-gone' ? 'model-gone' : 'failed')
export async function startTopic(): Promise<void> {
  const { draft, starting } = state
  const brought = broughtNow()
  const topic = draft.topic.trim() || (brought ? titleOf(brought).slice(0, 300) : '')
  // 还在读的、还没勾章节的，先等一等
  if (!host || starting || !topic || (!brought && trayState(traysNow()) !== 'none')) return
  patch({ starting: true, startError: null })
  let sessionId: string | undefined
  try {
    sessionId = await settleSession(host)
    if (sessionId === undefined) return
    await post('/start', { sessionId, textbooks: true, kind: draft.kind, topic, locale: getLocale(), ...(draft.source ? { source: draft.source } : {}), ...(brought?.books.length ? { books: brought.books } : {}), ...(brought?.exams.length ? { exams: brought.exams } : {}) }, 'course')
    spare = undefined
    clearTray()
    await topicStarted(sessionId)
    patch({ place: 'study', side: 'board', draft: { ...EMPTY_DRAFT, kind: draft.kind } })
  } catch (error) {
    // 上次其实开成了，只是没收到回话：带学习者去看它，写好的内容留着
    if (sessionId !== undefined && error instanceof ApiError && error.code === 'conflict') {
      spare = undefined
      await topicStarted(sessionId)
      patch({ place: 'study', side: 'board' })
    } else {
      patch({ startError: troubleOf(error) })
    }
  } finally {
    patch({ starting: false })
  }
}

/** 先在这里看一眼是不是课，不是就不用建对话。 */
export function lookCourse(text: string): object | TakeTrouble {
  try {
    const file = JSON.parse(text) as { format?: unknown; v?: unknown; lessons?: unknown } | null
    if (file?.format !== SHARED_FORMAT) return 'not-course'
    return typeof file.v === 'number' && file.v > SHARED_VERSION ? 'newer' : Array.isArray(file.lessons) && file.lessons.length > 0 ? file : 'broken'
  } catch { return text.includes(SHARED_FORMAT) ? 'broken' : 'not-course' }
}
/** 一份课程文件最多这么大，宿主那边也是这个数。 */
const MOST_COURSE = 1000 * 1000
/** 放进别人发来的课：变成自己的一门，停在课程页上，点头才开始。 */
export async function takeCourse(file: File): Promise<void> {
  if (!host || state.starting) return
  const found = file.size > MOST_COURSE ? 'not-course' : lookCourse(await file.text())
  if (typeof found === 'string') return patch({ startError: found })
  patch({ starting: true, startError: null })
  try {
    const sessionId = await settleSession(host)
    if (sessionId === undefined) return
    await post('/import', { sessionId, file: found }, 'course')
    spare = undefined
    await topicStarted(sessionId)
    patch({ place: 'study', side: 'board' })
  } catch (error) { patch({ startError: error instanceof ApiError && error.code === 'invalid-input' ? 'broken' : troubleOf(error) }) } finally { patch({ starting: false }) }
}

/** 测试用：回到刚打开的样子。 */
export function resetStudyForTests(next: Partial<StudyState> = {}): void {
  writes = 0
  spare = undefined
  patch({ ...INITIAL, ...next })
}
