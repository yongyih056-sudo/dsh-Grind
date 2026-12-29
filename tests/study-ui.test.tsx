// @vitest-environment jsdom
/** 主页、顶栏和模式开关：真实组件配假的宿主和假的接口。 */
import type { Context } from '@deepseek-ai/cordis'
import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TutorMainPanel } from '../src/client/layout/index.js'
import { ReturnButton } from '../src/client/layout/return-button.js'
import { Home } from '../src/client/study/home.js'
import { ApiError } from '../src/client/request.js'
import { createStudyHost, openableSessions } from '../src/client/study/host.js'
import { bindStudyHost, closeSample, continueAs, editDraft, getStudy, goHome, loadTopic, NoWorkspaceError, openSample, openTopic, resetStudyForTests, showBoard, showChat, shownMode, startTopic, switchMode, type StudyHost } from '../src/client/study/state.js'
import { studyText, whenText } from '../src/client/study/text.js'
import { RELEASES } from '../src/client/study/releases.js'
import { levelOf } from '../src/client/study/today.js'
import { setLocale } from '../src/client/text.js'
import { localDay } from '../src/model/course/types.js'
import type { StudyTopic } from '../src/model/study.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const topic = (sessionId: string, title: string, extra: Partial<StudyTopic> = {}): StudyTopic => ({
  sessionId, title, locale: 'zh', mode: 'teach', lastAt: new Date().toISOString(),
  teach: { ready: true, finished: false, at: { part: 2, title: '第二段' } }, review: null, course: null, ...extra,
})
const REVIEW = { phase: 'diagnosing', answered: 3, pending: true } as const

let server: Record<string, StudyTopic>
let posts: { path: string; body: Record<string, unknown> }[]
let answers: Record<string, () => { status: number; body: unknown }>
/** 设了就让读取停在这里，直到调用它。 */
let hold: Promise<void> | undefined

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Element.prototype.scrollTo = () => {} // jsdom 没有
  server = {}; posts = []; answers = {}; hold = undefined
  setLocale('zh')
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost')
    const path = pathname.replace('/diagnostic-tutor/', '')
    let reply: { status: number; body: unknown } = { status: 200, body: { ok: true, view: null, tutorRunning: false, prompted: true } }
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>
      posts.push({ path, body })
      const id = String(body.sessionId)
      if (path === 'study/open') {
        const known = server[id]
        if (known && body.mode) server[id] = { ...known, mode: body.mode as StudyTopic['mode'] }
        reply = { status: 200, body: { ok: true, topic: server[id] ?? null } }
      }
      if (path === 'study/arrange') { const { sessionId: _, ...change } = body; server[id] = { ...server[id]!, ...change }; reply = { status: 200, body: { ok: true, topic: server[id] } } }
      if ((path === 'study/remove' && !answers[path]) || path === 'study/restore') { const { deletedAt: _, ...known } = server[id]!; server[id] = path === 'study/remove' ? { ...known, deletedAt: new Date().toISOString() } : known; reply = { status: 200, body: { ok: true, topic: server[id] } } }
      if (path === 'study/erase') { delete server[id]; reply = { status: 200, body: { ok: true, topic: null } } }
      if (path === 'lecture/start' && !answers[path]) server[id] = topic(id, String(body.topic), { teach: { ready: false, finished: false } })
      if (path === 'course/start' && !answers[path]) server[id] = topic(id, String(body.topic), { mode: 'course', teach: null, course: { kind: body.kind as 'short', phase: 'asking', total: 0, done: 0 } })
      if (path === 'api/start') server[id] = topic(id, String(body.goal), { mode: 'review', teach: null, review: { phase: 'intake', answered: 0, pending: false } })
    } else {
      if (path === 'study/recall') reply = { status: 200, body: { ok: true, today: localDay(), cards: [], coming: [] } }
      if (path === 'study/topics') reply = { status: 200, body: { ok: true, topics: Object.values(server) } }
      if (path === 'study/topic') reply = { status: 200, body: { ok: true, topic: server[searchParams.get('sessionId')!] ?? null } }
      if (hold) await hold
    }
    reply = answers[path]?.() ?? reply
    return { ok: reply.status < 400, status: reply.status, json: async () => reply.body }
  })
  resetStudyForTests()
})

const cleanup: (() => void)[] = []
afterEach(async () => { await act(async () => { while (cleanup.length) cleanup.pop()!() }); vi.unstubAllGlobals() })

const NONE = { key: undefined }
function host(over: Partial<StudyHost> = {}) {
  const it = {
    currentSession: vi.fn((): string | undefined => 'now'), isBlank: vi.fn(() => false), openSession: vi.fn<(id: string) => void>(), ready: vi.fn(async () => {}),
    canOpen: vi.fn((_: string) => true),
    newSession: vi.fn(async () => 'fresh'), showPanel: vi.fn<() => void>(), ...over as object,
  }
  cleanup.push(bindStudyHost(it))
  return it
}
async function render(element: ReactElement): Promise<HTMLElement> {
  const container = document.body.appendChild(document.createElement('div'))
  const root: Root = createRoot(container)
  cleanup.push(() => { root.unmount(); container.remove() })
  await act(async () => { root.render(element) })
  return container
}
const $ = (at: HTMLElement, selector: string): HTMLElement => { const el = at.querySelector<HTMLElement>(selector); if (!el) throw new Error(`no ${selector}`); return el }
const press = (el: HTMLElement): Promise<void> => act(async () => { el.click() })

describe('home page', () => {
  it('opens with today, and offers only a new topic on the first visit', async () => {
    const home = await render(<Home />)
    const now = new Date()
    expect($(home, 'h1').textContent).toContain(`${now.getMonth() + 1}月${now.getDate()}日`)
    expect(home.querySelector('[data-dt2-action="resume"]')).toBeNull()
    expect(($(home, '[data-dt2-action="start-topic"]') as HTMLButtonElement).disabled).toBe(true)
    // 每个时刻最多一个蓝色按钮，写了主题才亮
    const blue = (): (string | undefined)[] => [...home.querySelectorAll<HTMLElement>('.dt2-btn-accent')].map((el) => el.dataset.dt2Action)
    expect(blue()).toEqual([])
    await act(async () => { editDraft({ topic: '光合作用' }) })
    expect(blue()).toEqual(['start-topic'])
  })

  it('starts a ready-made topic with one press, in the way of learning that is chosen', async () => {
    host()
    const home = await render(<Home />)
    const ideas = (): string[] => [...home.querySelectorAll<HTMLElement>('.dt2-idea')].map((el) => el.textContent!)
    expect(ideas()).toEqual(studyText('zh').ideas.short)
    await press($(home, 'input[value="review"]'))
    expect(ideas()).toEqual(studyText('zh').ideas.review)
    await press([...home.querySelectorAll<HTMLElement>('.dt2-idea')][1]!)
    expect(posts).toEqual([{ path: 'course/start', body: { sessionId: 'fresh', textbooks: true, kind: 'review', topic: studyText('zh').ideas.review[1], locale: 'zh' } }])
    expect(getStudy().place).toBe('study')
  })

  it('shows what was really done each day, how long ago the first day was, and how old the model is', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 9, 0) })
    cleanup.push(() => { vi.useRealTimers() })
    answers['study/activity'] = () => ({ status: 200, body: { ok: true, firstAt: new Date(2026, 11, 20, 23, 0).toISOString(), days: [{ date: '2026-12-20', steps: 6, answers: 0 }, { date: '2026-12-24', steps: 12, answers: 7 }] } })
    const home = await render(<Home />)
    const cell = (date: string): HTMLElement => $(home, `[data-day="${date}"]`)
    expect([cell('2026-12-20'), cell('2026-12-21'), cell('2026-12-24')].map((el) => el.dataset.level)).toEqual(['1', '0', '3'])
    expect(home.querySelector('[data-day="2026-12-25"]')).toBeNull()
    expect($(home, '.dt2-heat-foot').textContent).toContain('一共学了 2 天')
    await act(async () => { cell('2026-12-24').dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
    expect($(home, '.dt2-heat-foot').textContent).toContain('12月24日 · 听了 12 步，答了 7 题')
    expect([...home.querySelectorAll('.dt2-today-big')].map((el) => el.textContent)).toEqual(['4天前', '2天', '10天前'])
    expect(RELEASES.map(({ on }) => on)).toEqual([...RELEASES].map(({ on }) => on).sort().reverse())
    expect(new Set(RELEASES.map(({ name }) => name)).size).toBe(RELEASES.length)
    expect(levelOf(undefined)).toBe(0)
  })

  it('flips through every DeepSeek model, newest first, and never shows one from the future', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 9, 0) })
    cleanup.push(() => { vi.useRealTimers() })
    const home = await render(<Home />)
    const shown = (): string => `${$(home, '.dt2-release h2').textContent} ${$(home, '.dt2-release .dt2-today-big').textContent}`
    const older = $(home, '[data-dt2-action="older-model"]') as HTMLButtonElement
    const newer = $(home, '[data-dt2-action="newer-model"]') as HTMLButtonElement
    expect(shown()).toBe('V4.1-Flash-1214 10天前')
    expect(newer.disabled).toBe(true)
    await press(older)
    expect(shown()).toBe('V4.1-Flash-1017 68天前')
    expect($(home, '.dt2-release-age').textContent).toContain('跟上一个隔了 37 天')
    const line = $(home, '.dt2-release-line')
    await act(async () => { line.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })) })
    expect(shown()).toContain(RELEASES.at(-1)!.name)
    expect(older.disabled).toBe(true)
    expect(line.querySelectorAll('i')).toHaveLength(RELEASES.length)
    await press(line.querySelectorAll<HTMLElement>('i')[13]!)
    expect(shown()).toMatch(/^R1 /)
    vi.setSystemTime(new Date(2026, 9, 20))
    const earlier = await render(<Home />)
    expect($(earlier, '.dt2-release h2').textContent).toBe('V4.1-Flash-1017')
  })

  it('gives a sourced line for the day, and another one when asked', async () => {
    const home = await render(<Home />)
    const line = (): string => $(home, 'blockquote').textContent!
    const first = line()
    expect($(home, 'figcaption').textContent).not.toBe('')
    await press($(home, '[data-dt2-action="another-quote"]'))
    expect(line()).not.toBe(first)
  })

  it('does not say "0 days" before the record is read', async () => {
    const waiting = $(await render(<Home />), '.dt2-today-log')
    expect(waiting.dataset.waiting).toBeUndefined()
    await act(async () => { resetStudyForTests() })
    expect(waiting.dataset.waiting).toBe('')
  })

  it('puts the latest topic first, keeps every topic on the shelf, and leaves out conversations that are gone', async () => {
    server = { b: topic('b', '光合作用', { mode: 'review', review: REVIEW }), a: topic('a', 'CPU 取数'), gone: topic('gone', '已归档') }
    const home = await render(<Home openable={(id) => id !== 'gone'} />)
    expect($(home, '.dt2-resume').textContent).toMatch(/^光合作用答了 3 题，有一题等你回答 · 今天 \d\d:\d\d去答题$/)
    expect([...home.querySelectorAll('.dt2-shelf [data-dt2-topic]')].map((el) => el.textContent)).toEqual([expect.stringMatching(/^光合作用/), expect.stringMatching(/^CPU 取数讲到第 2 段「第二段」今天 \d\d:\d\d$/)])
    await act(async () => { setLocale('en') })
    expect($(home, '.dt2-resume').textContent).toContain('3 answers, one question is waiting for you')
  })

  it('keeps one card per subject, and shows the rest of a long one when asked', async () => {
    server = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`s${i}`, topic(`s${i}`, i === 3 ? '罗马共和国' : `导数 ${i}`)]))
    const home = await render(<Home />)
    expect([...home.querySelectorAll<HTMLElement>('[data-dt2-subject]')].map((el) => el.dataset.dt2Subject)).toEqual(['math', 'history'])
    expect(home.querySelectorAll('.dt2-shelf .dt2-art')).toHaveLength(2)
    expect(home.querySelectorAll('.dt2-shelf [data-dt2-topic]')).toHaveLength(5)
    await press($(home, '.dt2-binder-all'))
    expect(home.querySelectorAll('.dt2-shelf [data-dt2-topic]')).toHaveLength(11)
  })

  it('finds a topic by typing, and by whether it is finished', async () => {
    const done = { teach: { ready: true, finished: true } }
    server = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`s${i}`, topic(`s${i}`, i === 5 ? '光合作用' : `导数 ${i}`, i === 2 ? done : {})]))
    const home = await render(<Home />)
    const listed = (): string[] => [...home.querySelectorAll<HTMLElement>('.dt2-shelf [data-dt2-topic]')].map((el) => el.dataset.dt2Topic!)
    await press($(home, '[data-dt2-kind="done"]'))
    expect(listed()).toEqual(['s2'])
    await press($(home, '[data-dt2-kind="all"]'))
    const search = $(home, '.dt2-search input') as HTMLInputElement
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, '光合'); search.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(listed()).toEqual(['s5'])
  })

  it('pins, renames and puts away a topic, and never offers a put-away one to continue', async () => {
    server = { a: topic('a', '导数'), b: topic('b', '光合作用'), c: topic('c', '罗马共和国') }
    const home = await render(<Home />)
    const menu = async (id: string, what: string): Promise<void> => {
      const row = $(home, `.dt2-shelf [data-dt2-topic="${id}"]`).parentElement!
      await press($(row, '[aria-haspopup="menu"]'))
      await press($(row, `[data-dt2-do="${what}"]`))
    }
    const second = $(home, '.dt2-shelf [data-dt2-topic]').dataset.dt2Topic!
    await menu(second, 'pin')
    expect($(home, '[data-dt2-subject]').dataset.dt2Subject).toBe('pinned')
    await menu(second, 'edit')
    const name = $(home, '.dt2-topic input') as HTMLInputElement
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, '期末要考的'); name.dispatchEvent(new Event('input', { bubbles: true })); name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    expect($(home, `.dt2-shelf [data-dt2-topic="${second}"]`).textContent).toContain('期末要考的')
    await menu(second, 'box')
    expect(home.querySelector(`.dt2-shelf [data-dt2-topic="${second}"]`)).toBeNull()
    await press($(home, '[data-dt2-kind="away"]'))
    expect(home.querySelector(`.dt2-shelf [data-dt2-topic="${second}"]`)).not.toBeNull()
    expect(posts.map(({ body: { sessionId: _, ...change } }) => change)).toEqual([{ pinned: true }, { title: '期末要考的' }, { away: true }])
  })

  it('asks before deleting, can undo it, and erases for good only from the recently deleted ones', async () => {
    server = { a: topic('a', '导数'), b: topic('b', '光合作用') }
    const home = await render(<Home />)
    const rows = (): string[] => [...home.querySelectorAll<HTMLElement>('.dt2-shelf [data-dt2-topic]')].map((row) => row.dataset.dt2Topic!).sort()
    const askFor = async (id: string): Promise<void> => {
      await press($($(home, `.dt2-shelf [data-dt2-topic="${id}"]`).parentElement!, '[aria-haspopup="menu"]'))
      await press($(home, '[data-dt2-do="trash"]'))
    }
    await askFor('a')
    expect($(home, '[role="alertdialog"]').textContent).toContain('删除「导数」？')
    await press($(home, '[data-dt2-action="remove-no"]'))
    expect(posts).toEqual([])
    // 没存成：如实说，还在原处
    answers['study/remove'] = () => ({ status: 500, body: { ok: false, error: { code: 'internal' } } })
    await askFor('a')
    await press($(home, '[data-dt2-action="remove-yes"]'))
    expect($(home, '[role="alertdialog"] [role="alert"]').textContent).toBe('没有删成，请再试一次。')
    expect(rows()).toEqual(['a', 'b'])
    delete answers['study/remove']
    await press($(home, '[data-dt2-action="remove-yes"]'))
    expect(rows()).toEqual(['b'])
    expect($(home, '[data-dt2-latest]').dataset.dt2Latest).toBe('b')
    await press($(home, '[data-dt2-action="undo-remove"]'))
    expect(rows()).toEqual(['a', 'b'])
    await askFor('a')
    await press($(home, '[data-dt2-action="remove-yes"]'))
    await press($(home, '[data-dt2-kind="gone"]'))
    expect($(home, '[data-dt2-gone="a"]').textContent).toContain('还留 30 天')
    await press($(home, '[data-dt2-action="erase"]'))
    await press($(home, '[data-dt2-action="remove-yes"]'))
    expect(home.querySelector('[data-dt2-gone]')).toBeNull()
    expect(home.querySelector('.dt2-removed')).toBeNull()
    expect(posts.map(({ path, body }) => `${path} ${String(body.sessionId)}`)).toEqual(['study/remove a', 'study/remove a', 'study/restore a', 'study/remove a', 'study/erase a'])
  })

  it('says so when the topics cannot be read, and still lets the learner start one', async () => {
    answers['study/topics'] = () => ({ status: 500, body: { ok: false, error: { code: 'internal' } } })
    const home = await render(<Home />)
    expect($(home, '[role="alert"]').textContent).toBe('学过的主题读不出来。重试')
    expect(home.querySelector('[data-dt2-form="new-topic"]')).not.toBeNull()
    delete answers['study/topics']
    await press($(home, '[role="alert"] button'))
    expect(home.querySelector('[role="alert"]')).toBeNull()
  })

  it('opens an earlier topic in its own conversation', async () => {
    const it = host()
    server = { a: topic('a', 'CPU 取数'), b: topic('b', '光合作用') }
    const home = await render(<Home />)
    await press($(home, '[data-dt2-topic="b"]'))
    expect(it.openSession).toHaveBeenCalledWith('b')
    expect(it.showPanel).toHaveBeenCalledAfter(it.openSession)
    expect(getStudy().place).toBe('study')
    expect(posts).toEqual([{ path: 'study/open', body: { sessionId: 'b' } }])
  })

  it('writes dates plainly', () => {
    const now = new Date(2026, 11, 24, 9, 0)
    const at = (...parts: [number, number, number, number, number]): string => whenText(studyText('zh'), 'zh', new Date(...parts).toISOString(), now)
    expect([at(2026, 11, 24, 8, 5), at(2026, 11, 23, 23, 59), at(2026, 10, 2, 8, 0), at(2025, 10, 2, 8, 0)]).toEqual(['今天 08:05', '昨天 23:59', '11月2日', '2025年11月2日'])
  })
})

describe('starting a topic', () => {
  it('never takes the blank conversation that is open: it belongs to the learner', async () => {
    const it = host({ isBlank: vi.fn(() => true) })
    editDraft({ topic: ' CPU 取数 ' })
    await startTopic()
    expect(posts).toEqual([{ path: 'course/start', body: { sessionId: 'fresh', textbooks: true, kind: 'short', topic: 'CPU 取数', locale: 'zh' } }])
    expect(it.openSession.mock.calls).toEqual([['fresh']])
    expect(it.showPanel).toHaveBeenCalledAfter(it.openSession)
    expect(getStudy()).toMatchObject({ place: 'study', starting: false, draft: { topic: '' } })
    expect(shownMode(getStudy(), 'fresh')).toBe('course')
  })

  it('goes home without opening any other conversation', async () => {
    const it = host()
    editDraft({ topic: 'HTTP 缓存' })
    await startTopic()
    goHome()
    expect(getStudy().place).toBe('home')
    expect(it.openSession.mock.calls).toEqual([['fresh']])
  })

  it('uses its own empty conversation again after a failed start, not one more', async () => {
    const it = host({ isBlank: vi.fn(() => true) })
    answers['course/start'] = () => ({ status: 500, body: { ok: false, error: { code: 'internal' } } })
    editDraft({ topic: 'HTTP 缓存' })
    await startTopic()
    delete answers['course/start']
    await startTopic()
    expect(it.newSession).toHaveBeenCalledTimes(1)
    editDraft({ topic: '下一门' })
    await startTopic()
    expect(it.newSession).toHaveBeenCalledTimes(2)
  })

  it('makes a new conversation when the open one is in use, and remembers the way of learning', async () => {
    host()
    editDraft({ kind: 'long', topic: 'HTTP 缓存' })
    await startTopic()
    expect(posts).toEqual([{ path: 'course/start', body: { sessionId: 'fresh', textbooks: true, kind: 'long', topic: 'HTTP 缓存', locale: 'zh' } }])
    expect(shownMode(getStudy(), 'fresh')).toBe('course')
    expect(getStudy().draft.kind).toBe('long')
  })

  it('leaves the learner alone when they walked away before the conversation was made', async () => {
    let made = (_: string): void => {}
    const it = host({ newSession: vi.fn(() => new Promise<string>((resolve) => { made = resolve })) })
    await render(<Home />)
    let starting!: ReturnType<typeof startTopic>
    act(() => { editDraft({ topic: 'HTTP 缓存' }); starting = startTopic() })
    await act(async () => { cleanup.pop()!() })
    made('fresh')
    await starting
    expect([posts, it.openSession.mock.calls]).toEqual([[], []])
    expect(getStudy()).toMatchObject({ place: 'home', starting: false, startError: null, draft: { topic: 'HTTP 缓存' } })
  })

  it('stops quietly when the learner leaves while the host is still getting ready', async () => {
    let ready = (): void => {}
    const it = host({ ready: () => new Promise<void>((resolve) => { ready = resolve }) })
    await render(<Home />)
    let starting!: ReturnType<typeof startTopic>
    act(() => { editDraft({ topic: 'HTTP 缓存' }); starting = startTopic() })
    await act(async () => { cleanup.pop()!() })
    ready()
    await starting
    expect(it.newSession).not.toHaveBeenCalled()
    expect(getStudy()).toMatchObject({ starting: false, startError: null })
  })

  it('keeps the text when starting fails, and says why', async () => {
    host()
    answers['course/start'] = () => ({ status: 500, body: { ok: false, error: { code: 'internal' } } })
    const home = await render(<Home />)
    await act(async () => { editDraft({ topic: 'HTTP 缓存' }); await startTopic() })
    expect($(home, '[role="alert"]').textContent).toBe('没有开始成功，写好的内容还在，请再试一次。')
    expect(($(home, 'textarea[name="topic"]') as HTMLTextAreaElement).value).toBe('HTTP 缓存')
    host({ newSession: vi.fn(async () => { throw new NoWorkspaceError() }) })
    await act(startTopic)
    expect($(home, '[role="alert"]').textContent).toBe('还没有工作区。先在左栏打开一个文件夹，再回来开始。')
    host({ newSession: vi.fn(async () => { throw new ApiError('gone', 'model-gone', []) }) })
    await act(startTopic)
    expect($(home, '[role="alert"]').textContent).toContain('点右上角的「模型」换一个')
  })

  it('goes to the topic already in that conversation instead of overwriting it', async () => {
    host()
    server.fresh = topic('fresh', '已经在这里的主题')
    answers['course/start'] = () => ({ status: 409, body: { ok: false, error: { code: 'conflict' } } })
    editDraft({ topic: 'HTTP 缓存' })
    await startTopic()
    expect(getStudy()).toMatchObject({ place: 'study', startError: null, draft: { topic: 'HTTP 缓存' } })
    expect(getStudy().topics.fresh?.title).toBe('已经在这里的主题')
  })

  it('ignores a second press while the first is still going', async () => {
    const it = host()
    editDraft({ topic: 'HTTP 缓存' })
    await Promise.all([startTopic(), startTopic()])
    expect(it.newSession).toHaveBeenCalledTimes(1)
    expect(posts).toHaveLength(1)
  })
})

describe('mode switch', () => {
  it('only shows the start form for a side that was never started', async () => {
    host()
    server.now = topic('now', 'CPU 取数')
    await loadTopic('now')
    switchMode('now', 'review')
    expect(shownMode(getStudy(), 'now')).toBe('review')
    expect(posts).toEqual([])
    switchMode('now', 'teach')
    expect(shownMode(getStudy(), 'now')).toBe('teach')
    expect(posts).toEqual([])
  })

  it('switches at once and tells the tutor side; a slower read cannot undo it', async () => {
    host()
    server.now = topic('now', 'CPU 取数', { review: REVIEW })
    await loadTopic('now')
    let release = (): void => {}
    hold = new Promise((resolve) => { release = resolve })
    const slow = loadTopic('now')
    switchMode('now', 'review')
    expect(shownMode(getStudy(), 'now')).toBe('review')
    release()
    await slow
    expect(posts).toEqual([{ path: 'study/open', body: { sessionId: 'now', mode: 'review' } }])
    expect(shownMode(getStudy(), 'now')).toBe('review')
  })

  it('goes back to the real mode when the switch was not accepted', async () => {
    host()
    server.now = topic('now', 'CPU 取数', { review: REVIEW })
    await loadTopic('now')
    answers['study/open'] = () => { server.now = { ...server.now!, mode: 'teach' }; return { status: 500, body: { ok: false } } }
    switchMode('now', 'review')
    await vi.waitFor(() => expect(shownMode(getStudy(), 'now')).toBe('teach'))
  })

  it('opens the side a chat card belongs to', async () => {
    const it = host()
    server.now = topic('now', 'CPU 取数', { review: REVIEW })
    showBoard('review')
    await vi.waitFor(() => expect(shownMode(getStudy(), 'now')).toBe('review'))
    expect(it.showPanel).toHaveBeenCalled()
  })
})

describe('going on to the other side', () => {
  it('starts the quiz about the same topic without asking for it again', async () => {
    host()
    server.now = topic('now', 'CPU 取数', { background: '会一点 Python' })
    await loadTopic('now')
    answers['api/start'] = () => { server.now = { ...server.now!, mode: 'review', review: { phase: 'intake', answered: 0, pending: false } }; return { status: 200, body: { ok: true, view: null, prompted: true } } }
    await Promise.all([continueAs('now', 'review'), continueAs('now', 'review')])
    expect(posts).toEqual([{ path: 'api/start', body: { sessionId: 'now', goal: 'CPU 取数', background: '会一点 Python', locale: 'zh' } }])
    expect(getStudy()).toMatchObject({ peek: null, starting: false, startError: null })
    expect(shownMode(getStudy(), 'now')).toBe('review')
  })
  it('stays on the filled-in form when that fails, and forgets the error on the way home', async () => {
    host()
    server.now = topic('now', 'CPU 取数')
    await loadTopic('now')
    answers['api/start'] = () => ({ status: 500, body: { ok: false } })
    await continueAs('now', 'review')
    expect(getStudy()).toMatchObject({ peek: { sessionId: 'now', mode: 'review' }, starting: false, startError: 'failed' })
    goHome()
    expect(getStudy().startError).toBeNull()
  })
  it('only switches when the other side was started before', async () => {
    host()
    server.now = topic('now', 'CPU 取数', { review: REVIEW })
    await loadTopic('now')
    await continueAs('now', 'review')
    expect(posts).toEqual([{ path: 'study/open', body: { sessionId: 'now', mode: 'review' } }])
  })
})

describe('sample lesson', () => {
  const panel = <TutorMainPanel window={{ getSnapshot: () => NONE, subscribe: () => () => {}, hold: () => undefined }} renderSlot={(() => null) as never} SessionProvider={(() => null) as never} />
  it('opens without a conversation or a request to the tutor, and goes back to where it was opened', async () => {
    const it = host({ currentSession: vi.fn(() => undefined) })
    const at = await render(panel)
    await press($(at, '[data-dt2-action="sample"]'))
    expect($(at, '[data-dt2-root]').dataset.dt2Root).toBe('sample')
    expect($(at, '.dt2-wb-dock').textContent).toContain('你好，我是你的导师。')
    // 默认音色是 edge-tts，试听课会向宿主请求合成语音（voice/speak）；除了它不该有别的请求
    expect([it.newSession.mock.calls.length, posts.filter((one) => one.path !== 'voice/speak')]).toEqual([0, []])
    await press($(at, '[data-dt2-action="leave-sample"]'))
    expect($(at, '[data-dt2-root]').dataset.dt2Root).toBe('home')
    await act(async () => { resetStudyForTests({ place: 'study' }); openSample(); closeSample() })
    expect(getStudy().place).toBe('study')
  })
})

describe('main panel', () => {
  const spots = new Map<string, { key: string }>()
  const spot = (key: string): { key: string } => { if (!spots.has(key)) spots.set(key, { key }); return spots.get(key)! }
  const panel = (key: string): ReactElement => (
    <TutorMainPanel
      window={{ getSnapshot: () => spot(key), subscribe: () => () => {}, hold: () => undefined }}
      renderSlot={((slot: string) => <i>{slot}</i>) as never} SessionProvider={(({ children }: { children: ReactElement }) => children) as never}
    />
  )
  it('shows the topic with both modes on top, and the way home', async () => {
    host()
    server.now = topic('now', 'CPU 取数', { review: REVIEW })
    const at = await render(panel('now'))
    expect($(at, '[data-dt2-root]').dataset.dt2Root).toBe('home')
    await act(async () => { openTopic('now') })
    expect($(at, '[data-dt2-root]').dataset).toMatchObject({ dt2Root: 'embedded', dt2Shown: 'teach', dt2Session: 'now' })
    expect($(at, 'h1').textContent).toBe('CPU 取数')
    await press($(at, '[data-dt2-mode="review"]'))
    expect($(at, '[data-dt2-mode="review"]').getAttribute('aria-pressed')).toBe('true')
    expect($(at, '[data-dt2-root]').dataset.dt2Shown).toBe('review')
    await press($(at, '[data-dt2-action="home"]'))
    expect($(at, '[data-dt2-root]').dataset.dt2Root).toBe('home')
  })
  it('folds the chat away and brings it back without closing it', async () => {
    host()
    server.now = topic('now', 'CPU 取数')
    const at = await render(panel('now'))
    await act(async () => { openTopic('now') })
    const chat = $(at, '[data-dt2-chat-col]')
    // 讲课时先把地方都给白板，对话要看再打开
    expect(chat.className).toContain('dt2-hidden')
    await press($(at, '[data-dt2-action="toggle-chat"]'))
    expect(chat.className).not.toContain('dt2-hidden')
    await press($(at, '[data-dt2-action="toggle-chat"]'))
    expect(chat.className).toContain('dt2-hidden')
    await act(async () => { showChat() })
    expect($(at, '[data-dt2-chat-col]')).toBe(chat)
    expect(chat.className).not.toContain('dt2-hidden')
  })
  it('leaves a way back when the chat is opened on its own, and only for study topics', async () => {
    host()
    server.now = topic('now', 'CPU 取数')
    const back = vi.fn()
    const uiSession = (key: string): unknown => ({ adapter: { current: { getSnapshot: () => ({ key }), subscribe: () => () => {} } } })
    expect((await render(<ReturnButton uiSession={uiSession('plain')} onReturn={back} />)).textContent).toBe('')
    const at = await render(<ReturnButton uiSession={uiSession('now')} onReturn={back} />)
    expect($(at, 'button').textContent).toBe('回到白板')
    await press($(at, 'button'))
    expect(back).toHaveBeenCalledTimes(1)
  })
  it('shows the home page in an ordinary conversation', async () => {
    host()
    resetStudyForTests({ place: 'study' })
    expect($(await render(panel('plain')), '[data-dt2-root]').dataset.dt2Root).toBe('home')
  })
})

describe('host services', () => {
  const list = <T,>(value: T) => ({ getSnapshot: () => value, subscribe: vi.fn(() => vi.fn()) })
  const context = (services: Record<string, unknown>): Context => ({ get: (name: string) => services[name] }) as never
  const uiSession = { adapter: { current: list({ key: 'now' }) } }
  const workspaces = { list: list({ items: [{ workspaceId: 'w1', sessionIds: ['x'] }, { workspaceId: 'w2', sessionIds: ['now'] }], archivedSessionIds: ['old'] }) }

  it('makes the new conversation in the current workspace, never naming one to reuse', async () => {
    const create = vi.fn(async () => 'fresh')
    const sessions = { list: list({ phase: 'ready', byId: { now: { blank: true } } }), create }
    expect(await createStudyHost(context({ uiSession, workspaces, sessions }), () => {}).newSession()).toBe('fresh')
    expect(create.mock.calls).toEqual([[{ workspaceId: 'w2', agentPreset: 'standard' }]])
    // 没有传统模式的宿主，照它默认的建
    const picky = vi.fn(async (options: { agentPreset?: string }) => { if (options.agentPreset) throw new Error('agent-preset/not-found'); return 'plain' })
    expect(await createStudyHost(context({ uiSession, workspaces, sessions: { ...sessions, create: picky } }), () => {}).newSession()).toBe('plain')
    await expect(createStudyHost(context({ uiSession, workspaces }), () => {}).newSession()).rejects.toThrow('cannot create')
    await expect(createStudyHost(context({}), () => {}).newSession()).rejects.toThrow(NoWorkspaceError)
  })
  it('takes the course its own conversation, once the host has listed it', async () => {
    const byId: Record<string, unknown> = {}
    let changed = (): void => {}
    const sessions = { list: { getSnapshot: () => ({ phase: 'ready', byId }), subscribe: (listener: () => void) => { changed = listener; return () => {} } }, create: vi.fn() }
    const ask = vi.fn(async () => new Response(JSON.stringify({ ok: true, sessionId: 'own' })))
    vi.stubGlobal('fetch', ask)
    cleanup.push(() => { vi.unstubAllGlobals() })
    const done = vi.fn()
    void createStudyHost(context({ uiSession, workspaces, sessions }), () => {}).newSession().then(done)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(done).not.toHaveBeenCalled()
    byId.own = {}
    changed()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(done).toHaveBeenCalledWith('own')
    expect(sessions.create).not.toHaveBeenCalled()
  })
  it('does not fall back to an ordinary conversation when the chosen model is gone', async () => {
    const sessions = { list: list({ phase: 'ready', byId: {} }), create: vi.fn() }
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: false, error: { code: 'model-gone' } }, { status: 503 })))
    await expect(createStudyHost(context({ uiSession, workspaces, sessions }), () => {}).newSession()).rejects.toMatchObject({ code: 'model-gone' })
    expect(sessions.create).not.toHaveBeenCalled()
  })
  it('holds the course conversation itself, and never moves the one the host has open', () => {
    const live = new Map<string, unknown>()
    const release = vi.fn((_: string) => {})
    const retain = vi.fn((sessionId: string) => { const binding = {}; live.set(sessionId, binding); return { sessionId, binding, release: () => { release(sessionId); if (live.get(sessionId) === binding) live.delete(sessionId) } } })
    const openSession = vi.fn()
    const it = createStudyHost(context({ uiSession, workspaces, uiWorkspace: { openSession }, sessions: { list: list({ phase: 'ready', byId: {} }), retain, binding: (id: string) => live.get(id) } }), () => {})
    const seen = vi.fn()
    it.window.subscribe(seen)
    it.openSession('a'); it.openSession('a')
    expect(retain).toHaveBeenCalledOnce()
    expect([it.currentSession(), it.window.hold()?.sessionId]).toEqual(['a', 'a'])
    it.openSession('b')
    expect(release.mock.calls).toEqual([['a']])
    expect(seen).toHaveBeenCalledTimes(2)
    // 对话没了就不再交出去，免得整个面板报错；再点一次重新拿
    live.delete('b')
    expect(it.window.hold()).toBeUndefined()
    it.openSession('b')
    expect(it.window.hold()?.sessionId).toBe('b')
    it.close()
    expect(it.currentSession()).toBeUndefined()
    expect(openSession).not.toHaveBeenCalled()
  })
  it('waits for the host to list a workspace, but not forever', async () => {
    vi.useFakeTimers()
    cleanup.push(() => { vi.useRealTimers() })
    let items: unknown[] = []
    let changed = (): void => {}
    const late = { getSnapshot: () => ({ phase: 'ready', items, archivedSessionIds: [] }), subscribe: (listener: () => void) => { changed = listener; return () => {} } }
    const wait = () => {
      const done = vi.fn()
      void createStudyHost(context({ workspaces: { list: late }, sessions: { list: list({ phase: 'ready', byId: {} }) } }), () => {}).ready().then(done)
      return done
    }
    const first = wait()
    await vi.advanceTimersByTimeAsync(500)
    expect(first).not.toHaveBeenCalled()
    items = [{ workspaceId: 'w1', sessionIds: [] }]
    changed()
    await vi.advanceTimersByTimeAsync(0)
    expect(first).toHaveBeenCalled()
    items = []
    const second = wait()
    await vi.advanceTimersByTimeAsync(4000)
    expect(second).toHaveBeenCalled()
  })
  it('knows which conversations can still be opened', () => {
    const openable = (phase: string) => openableSessions(context({ workspaces, sessions: { list: list({ phase, byId: { now: {}, old: {} } }) } }))
    expect(['now', 'old', 'deleted'].map(openable('ready').has)).toEqual([true, false, false])
    expect(openable('loading').has('deleted')).toBe(true)
  })
})
