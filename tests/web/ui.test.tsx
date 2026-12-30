// @vitest-environment jsdom
/** 「照网上的课学」这一块：花钱的按钮旁边写着价钱，点了才搜；挑中的变成一份资料；读不出来时再问要不要花钱。 */
import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PaperPicker } from '../../src/client/book/picker.js'
import { broughtNow, resetTrayForTests, traysNow } from '../../src/client/book/tray.js'
import { isLink } from '../../src/client/book/web.js'
import { FindBooks } from '../../src/client/course/find-books.js'
import { setLocale } from '../../src/client/text.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const BOOK = { v: 1, id: 'b0123456789', name: '操作系统', kind: 'web', pages: 41, chapters: [{ title: '首页', level: 1, from: 1, to: 1 }, { title: '日程', level: 1, from: 2, to: 41 }], blank: [], tall: 1.414, exam: { likely: false, papers: [] }, article: { likely: false, parts: [] }, source: { url: 'https://os.edu/', by: 'direct', from: 2 }, addedAt: '2026-12-28T00:00:00.000Z' }
const COURSE = { id: '操作系统/OS', title: 'CS162', school: 'UC Berkeley', need: '会 C 语言', hard: 4, hours: '200', site: 'https://os.edu/', page: 'https://csdiy.wiki/x/' }
let asked: { path: string; body?: unknown }[]
let direct: boolean
let fail: string | undefined
let hits: object[]
beforeEach(() => {
  asked = []; direct = true; fail = undefined; hits = [{ id: '1-0', title: '操作系统公开课', url: 'https://found.edu/', about: '讲义和实验都在' }]
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const at = new URL(url, 'http://localhost')
    const path = at.pathname.replace('/diagnostic-tutor/', '')
    if (path.startsWith('web/')) asked.push({ path, ...(init?.body ? { body: JSON.parse(init.body as string) } : {}) })
    if (path === 'web/search' && fail) return { ok: false, status: 422, json: async () => ({ ok: false, error: { code: fail } }) }
    if (path === 'web/add' && fail) return { ok: false, status: 422, json: async () => ({ ok: false, error: { code: fail } }) }
    const words = at.searchParams.get('words') ?? ''
    const body = path === 'web/courses' ? { courses: words.includes('操作') ? [COURSE] : [], direct, ...(words.length > 1 ? { query: `${words} 课程 大纲 讲义` } : {}) } : path === 'web/search' ? { hits } : path === 'web/add' ? { book: BOOK } : { books: [] }
    return { ok: true, status: 200, json: async () => ({ ok: true, ...body }) }
  })
  resetTrayForTests(); setLocale('zh')
})
const cleanup: (() => void)[] = []
afterEach(async () => { await act(async () => { while (cleanup.length) cleanup.pop()!() }); vi.unstubAllGlobals(); document.body.innerHTML = '' })
async function render(element: ReactElement): Promise<HTMLElement> {
  const box = document.body.appendChild(document.createElement('div'))
  const root = createRoot(box)
  await act(async () => { root.render(element) })
  cleanup.push(() => root.unmount())
  return box
}
const settle = (ms = 0): Promise<void> => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)) })
const $ = (selector: string): HTMLElement => { const el = document.querySelector<HTMLElement>(selector); if (!el) throw new Error(`没有 ${selector}`); return el }
const press = async (selector: string): Promise<void> => { await act(async () => { $(selector).click() }); await settle() }
const type = async (text: string): Promise<void> => {
  const input = $('[data-dt2-input="web"]')
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })) })
  await settle(300)
}
const sent = (path: string) => asked.filter((one) => one.path === path)

describe('照网上的课学', () => {
  it('没点开什么都不问；点开先替他填上课题，指南里的课和价钱都写着，但没有搜', async () => {
    await render(<PaperPicker topic="操作系统" />)
    await settle(300)
    expect(asked).toHaveLength(0)
    await press('[data-dt2-action="web-open"]')
    await settle(300)
    expect(($('[data-dt2-input="web"]') as HTMLInputElement).value).toBe('操作系统')
    expect($('.dt2-web-item').textContent).toContain('UC Berkeley · 约 200 小时 · 难度 4/5')
    expect($('[data-dt2-cost]').textContent).toBe('搜一次约 0.005 元，从你的 DeepSeek 余额扣，金额以账单为准。 只发出这一句： 操作系统 课程 大纲 讲义')
    expect(sent('web/search')).toHaveLength(0)
  })
  it('点了才搜，只搜一次；换了词，旧结果不留着冒充', async () => {
    await render(<PaperPicker topic="操作系统" web />)
    await settle(300)
    await press('[data-dt2-action="web-search"]')
    expect(sent('web/search')).toEqual([{ path: 'web/search', body: { words: '操作系统', locale: 'zh' } }])
    expect(document.body.textContent).toContain('操作系统公开课')
    expect(($('[data-dt2-action="web-search"]') as HTMLButtonElement).disabled).toBe(true)
    await type('编译原理')
    expect(document.body.textContent).not.toContain('操作系统公开课')
    expect(($('[data-dt2-action="web-search"]') as HTMLButtonElement).disabled).toBe(false)
    expect(sent('web/search')).toHaveLength(1)
  })
  it('搜不成时说原因，还能再点', async () => {
    await render(<PaperPicker topic="操作系统" web />)
    await settle(300)
    for (const [code, said] of [['ds-no-balance', '余额不够'], ['ds-refused', '换个说法'], ['ds-no-key', '重新登录'], ['ds-busy', '正忙']]) {
      fail = code
      await press('[data-dt2-action="web-search"]')
      expect($('[role="alert"]').textContent).toContain(said)
    }
    fail = undefined
    await press('[data-dt2-action="web-search"]')
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(document.body.textContent).toContain('操作系统公开课')
  })
  it('没登录就不给搜的按钮，说清楚去哪登录；贴网址照样能读', async () => {
    direct = false
    await render(<PaperPicker topic="操作系统" web />)
    await settle(300)
    expect(document.querySelector('[data-dt2-action="web-search"]')).toBeNull()
    expect(document.body.textContent).toContain('先在 DSH 里登录 DeepSeek')
    await type('os.edu/class')
    expect(document.body.textContent).toContain('不花钱')
    await press('[data-dt2-action="web-read"]')
    expect(sent('web/add')).toEqual([{ path: 'web/add', body: { url: 'os.edu/class' } }])
  })
  it('挑中的变成一份资料：全勾上，写着从哪来；不能改成卷子和论文', async () => {
    await render(<PaperPicker topic="操作系统" web />)
    await settle(300)
    await press('[data-dt2-action="take-web"]')
    expect(sent('web/add')).toEqual([{ path: 'web/add', body: { course: '操作系统/OS', locale: 'zh' } }])
    expect(broughtNow()).toMatchObject({ books: [{ id: BOOK.id, picks: [[1, 41]] }] })
    expect($('[data-dt2-source]').textContent).toContain('读了 2 个网页')
    expect($('.dt2-paper').textContent).toContain('选了 41 段')
    expect(document.querySelector('[data-dt2-role]')).toBeNull()
  })
  it('免费的读不出来：说原因，写着价钱再问一次，点了才花', async () => {
    fail = 'web-thin'
    await render(<PaperPicker topic="操作系统" web />)
    await settle(300)
    await press('[data-dt2-action="take-web"]')
    expect($('.dt2-paper').textContent).toContain('几乎没有字')
    expect($('[data-dt2-action="web-paid"]').textContent).toMatch(/0\.005 元.*DeepSeek 余额/)
    expect(sent('web/add')).toHaveLength(1)
    fail = undefined
    await press('[data-dt2-action="web-paid"]')
    expect(sent('web/add')[1]!.body).toEqual({ url: 'https://os.edu/', paid: true })
    expect(traysNow().papers[0]?.book?.id).toBe(BOOK.id)
  })
  it('英文界面也写着价钱', async () => {
    setLocale('en')
    await render(<PaperPicker topic="操作系统" web />)
    await settle(300)
    expect($('[data-dt2-cost]').textContent).toContain('About ¥0.005 per search')
    expect($('[data-dt2-cost]').textContent).toContain('DeepSeek balance')
    expect(document.querySelector('.dt2-web-panel h4')?.textContent).toContain('Open courses')
  })
  it('改字后不能拿上一句的价格提示提交新句子', async () => {
    await render(<PaperPicker topic="操作系统" web />)
    await settle(300)
    const input = $('[data-dt2-input="web"]')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '刚改的课题')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(document.querySelector('[data-dt2-action="web-search"]')).toBeNull()
    expect(sent('web/search')).toHaveLength(0)
    await settle(300)
    expect($('[data-dt2-cost]').textContent).toContain('刚改的课题 课程 大纲 讲义')
  })
  it('本机不能直连时网址照样能试，失败后不给付费重试入口', async () => {
    direct = false
    fail = 'web-closed'
    await render(<PaperPicker topic="os.edu/class" web />)
    await press('[data-dt2-action="web-read"]')
    expect($('.dt2-paper').textContent).toContain('DSH 0.4')
    expect($('.dt2-paper').textContent).toContain('PDF')
    expect(document.querySelector('[data-dt2-action="web-paid"]')).toBeNull()
    expect(sent('web/add')).toHaveLength(1)
  })
  it('有返回但没显示结果时不替服务商承诺账单，付费读过了也不再诱导重复点', async () => {
    hits = []
    await render(<PaperPicker topic="操作系统" web />)
    await settle(300)
    await press('[data-dt2-action="web-search"]')
    expect(document.body.textContent).not.toMatch(/不扣|没[有]?扣钱/)
    fail = 'web-thin'
    await press('[data-dt2-action="take-web"]')
    expect($('.dt2-paper').textContent).toContain('https://os.edu/')
    await press('[data-dt2-action="web-paid"]')
    expect(document.querySelector('[data-dt2-action="web-paid"]')).toBeNull()
    expect($('.dt2-paper').textContent).toContain('PDF')
    expect(sent('web/add')).toHaveLength(2)
  })
  it('分得清网址和课题', () => {
    for (const one of ['https://a.edu', 'csdiy.wiki/操作系统', 'pdos.csail.mit.edu/6.828/2021/schedule.html', 'www.bilibili.com']) expect(isLink(one), one).toBe(true)
    for (const one of ['操作系统', 'C++', 'node.js', '6.824', 'MIT 6.S081', 'asp.net 入门', 'https://']) expect(isLink(one), one).toBe(false)
  })
})

it('选教材那一步：四个选项，「不用书」还在最后，编号没变', async () => {
  const course = { sessionId: 'a', locale: 'zh', topic: '操作系统' }
  await render(<FindBooks course={course as never} selection={{ step: 'ask' } as never} />)
  const options = [...document.querySelectorAll<HTMLElement>('[data-dt2-book-choice]')]
  expect(options.map((el) => [el.dataset.dt2BookChoice, el.textContent])).toEqual([['0', 'A我有书，放进来'], ['1', 'B帮我找一本'], ['3', 'C照网上的一门课学'], ['2', 'D不用书，直接讲']])
})
