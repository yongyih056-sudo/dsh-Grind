// @vitest-environment jsdom
/** 「分享」和「导入课程」：真实组件配假的接口。 */
import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CourseBoard } from '../src/client/course/index.js'
import { GiveCourse } from '../src/client/course/shared.js'
import { resetCourseForTests } from '../src/client/course/state.js'
import { Home } from '../src/client/study/home.js'
import { bindStudyHost, getStudy, lookCourse, resetStudyForTests, takeCourse } from '../src/client/study/state.js'
import { setLocale } from '../src/client/text.js'
import { courseView } from '../src/model/course/guide.js'
import type { Lack } from '../src/model/course/shared.js'
import type { Course } from '../src/model/course/types.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const at = '2026-12-29T01:00:00.000Z'
const LESSON = { kind: 'lesson' as const, title: '极限', goal: '会求', points: ['要点'], minutes: 20, day: 1 }
const LACK: Lack = { id: 'b0123456789', name: '高数上.pdf', kind: 'pdf', pages: 400, chapters: [], picks: [[3, 20]], lessons: [{ id: 'l1', from: 3, to: 9 }] }
const FILE = { format: 'dsh-grind-course', v: 1, topic: '极限/导数', kind: 'long', locale: 'zh', lessons: [LESSON] }
const base: Course = { v: 1, sessionId: 'a', kind: 'long', topic: '极限', locale: 'zh', createdAt: at, rounds: [], lastLesson: 1, plan: { rev: 1, note: '说明', by: 'learner', lessons: [{ id: 'l1', ...LESSON }], rules: 9 } }
let course: Course
let posts: { path: string; body: Record<string, unknown> }[]
let unused: { name: string; why: string }[]
const cleanup: (() => void)[] = []

beforeEach(() => {
  course = base; posts = []; unused = []
  setLocale('zh'); resetCourseForTests(); resetStudyForTests()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Element.prototype.scrollTo = () => {}
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://localhost').pathname.replace('/diagnostic-tutor/', '')
    if (path === 'book/add') return { ok: true, status: 200, json: async () => ({ ok: true, book: { id: 'b9999999999' } }) }
    const body = init?.method === 'POST' ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined
    if (body) posts.push({ path, body })
    if (path === 'course/import/level') course = { ...course, basics: [{ question: String(body!.question), answer: String(body!.answer) }] }
    const view = courseView({ course, quizzes: [], lectureOf: () => undefined })
    const extra = path === 'course/share' ? { file: FILE } : path === 'course/import/books' ? { unused } : {}
    return { ok: true, status: 200, json: async () => ({ ok: true, view, tutorRunning: false, topics: [], topic: null, today: '2026-12-29', cards: [], coming: [], books: [], ...extra }) }
  })
})
afterEach(async () => { await act(async () => { while (cleanup.length) cleanup.pop()!() }); vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function render(element: ReactElement): Promise<HTMLElement> {
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  cleanup.push(() => { root.unmount(); container.remove() })
  await act(async () => { root.render(element) })
  return container
}
const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms) })
const press = (it: HTMLElement, selector: string): Promise<void> => act(async () => { it.querySelector<HTMLElement>(selector)!.click(); await wait(5) })
const choose = (it: HTMLElement, selector: string, file: File): Promise<void> => act(async () => {
  const input = it.querySelector<HTMLInputElement>(selector)!
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await wait(20)
})
const board = (): Promise<HTMLElement> => render(<CourseBoard sessionId="a" onHome={() => {}} />)
const begin = (it: HTMLElement): HTMLButtonElement => it.querySelector<HTMLButtonElement>('[data-dt2-action="confirm-plan"]')!

describe('发给别人', () => {
  it('一句话说清带什么、不带什么，点了才存；文件名里没有斜杠', async () => {
    const saved: { name: string; type: string }[] = []
    let last: Blob | undefined
    URL.createObjectURL = (blob) => { last = blob as Blob; return 'blob:x' }
    URL.revokeObjectURL = () => {}
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push({ name: this.download, type: last!.type }) })
    const it = await render(<GiveCourse course={base} />)
    await press(it, '[data-dt2-action="give-course"]')
    expect(it.querySelector('.dt2-menu')!.textContent).toBe('只带课的安排，不带你的回答和进度。存成文件')
    expect(posts.some(({ path }) => path === 'course/share')).toBe(false)
    await press(it, '[data-dt2-action="save-course"]')
    expect(saved).toEqual([{ name: '极限 导数（DSH-Grind 课程）.json', type: 'application/json' }])
    expect(it.querySelector('.dt2-give [role="status"]')!.textContent).toContain('存好了')
  })
})

describe('收到的课', () => {
  it('自己排的课不问这些', async () => {
    expect((await board()).querySelector('.dt2-received')).toBeNull()
  })

  it('标题是课名；底子点一下就记下，能改', async () => {
    course = { ...base, fromOther: { at, lacks: [] } }
    const it = await board()
    expect(it.querySelector('h1')!.textContent).toBe('极限')
    expect(it.querySelector('.dt2-route-kind')!.textContent).toContain('导入的课程')
    await press(it, '[data-dt2-level="听说过一点"]')
    expect(posts.at(-1)).toMatchObject({ path: 'course/import/level', body: { answer: '听说过一点' } })
    expect(it.querySelector('[data-dt2-level="听说过一点"]')!.getAttribute('aria-pressed')).toBe('true')
    expect(begin(it).disabled).toBe(false)
  })

  it('缺书：进来先自己找一遍；放错了说是哪一份；没有书照样能开始', async () => {
    course = { ...base, fromOther: { at, lacks: [LACK] } }
    const it = await board()
    expect(posts.filter(({ path }) => path === 'course/import/books')).toHaveLength(1)
    expect(it.querySelector('[data-dt2-received="books"]')!.textContent).toContain('《高数上》')
    unused = [{ name: '线代.pdf', why: 'other' }]
    await choose(it, '[data-dt2-file="received"]', new File(['%PDF'], '线代.pdf'))
    expect(posts.at(-1)!.body.ids).toEqual(['b9999999999'])
    expect(it.querySelector('[data-dt2-unused="other"]')!.textContent).toContain('《线代》')
    expect(begin(it).disabled).toBe(false)
  })
})

describe('主页放进来', () => {
  const file = (text: string): File => Object.assign(new File([text], '课.json'), { text: async () => text })
  const bind = () => {
    const newSession = vi.fn(async () => 'a')
    cleanup.push(bindStudyHost({ currentSession: () => undefined, isBlank: () => false, canOpen: () => true, openSession: () => {}, ready: async () => {}, newSession, showPanel: () => {} }))
    return newSession
  }

  it('选好文件就开成一门课，停在课程页', async () => {
    bind()
    const it = await render(<Home />)
    await choose(it, '[data-dt2-file="course"]', file(JSON.stringify(FILE)))
    expect(posts.find(({ path }) => path === 'course/import')!.body).toMatchObject({ sessionId: 'a', file: { topic: '极限/导数' } })
    expect(getStudy().place).toBe('study')
  })

  it('直接拖进主页也收，不会当成资料', async () => {
    bind()
    const it = await render(<Home />)
    const dropped = Object.assign(new Event('drop', { bubbles: true, cancelable: true }), { dataTransfer: { types: ['Files'], files: [file(JSON.stringify(FILE))], items: [] } })
    await act(async () => { it.querySelector('[data-dt2-form="new-topic"]')!.dispatchEvent(dropped); await wait(20) })
    expect(posts.some(({ path }) => path === 'course/import')).toBe(true)
    expect(it.querySelector('[data-dt2-paper]')).toBeNull()
  })

  it('不是课的、新版存的、坏了的：分开说，不建对话', async () => {
    const newSession = bind()
    const it = await render(<Home />)
    const says = async (text: string): Promise<string> => {
      await act(async () => { await takeCourse(file(text)) })
      return it.querySelector('.dt2-home-new [role="alert"]')!.textContent!
    }
    expect(await says('你好')).toContain('不是 DSH-Grind 的课程文件')
    expect(await says('{"a":1}')).toContain('不是 DSH-Grind 的课程文件')
    expect(await says(JSON.stringify({ ...FILE, v: 2 }))).toContain('先更新 DSH-Grind')
    expect(await says(JSON.stringify(FILE).slice(0, 60))).toContain('重新存一份')
    expect(newSession).not.toHaveBeenCalled()
    expect(lookCourse('null')).toBe('not-course')
  })
})
