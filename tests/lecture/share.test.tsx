// @vitest-environment jsdom
/** 把一堂课存成文件：该带的带上，学习者自己的话不带；打开以后不联网也能从头听到尾。 */
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ANSWER, LESSON } from './lesson.js'
import { createShareHandler, pageOf, SHARE_PREFIX, sharedOf } from '../../src/host/lecture/share.js'
import type { LectureView, Picture, Segment, SharedLesson } from '../../src/model/lecture/types.js'
import { providePictures, resetPicturesForTests } from '../../src/client/lecture/pictures.js'
import { fileName, ShareButton } from '../../src/client/lecture/share.js'
import { provideCoverReader, resetCoverForTests } from '../../src/client/ui/cover.js'
import { Stage } from '../../src/client/lecture/views/stage.js'
import { PictureToolCard } from '../../src/client/lecture/views/toolcard.js'
import { sharedApi } from '../../src/client/share/api.js'
import { setLocale } from '../../src/client/text.js'
import { Words } from '../../src/client/ui/words.js'

const PICK = 'p0123456789-960x640'
const photo: Picture = { title: 'Moon', by: 'Ann', license: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:Moon.jpg', src: 'data:image/png;base64,iVBORw0KGgo=' }
const at = '2026-12-25T00:00:00.000Z'
const segment = (seq: number, part: Partial<Segment>): Segment => ({ v: 1, id: `seg-${seq}`, sessionId: 'sess-secret', seq, kind: 'lesson', title: `第 ${seq} 段`, steps: [{ say: '讲一句。' }], createdAt: at, ...part })
const view: LectureView = {
  lecture: { v: 1, sessionId: 'sess-secret', topic: '月亮 </title><script>alert(1)</script>', locale: 'zh', createdAt: at, background: '我是初中生' },
  segments: [
    segment(1, { steps: [{ say: '看这张。', do: { type: 'picture', id: 'f1', pick: PICK } }, { say: '答一下。', do: { type: 'ask', question: '月亮会发光吗？', options: ['会', '不会'] } }], reply: '我猜的，不会', repliedAfter: 1 }),
    segment(2, { kind: 'answer', title: '回答你的问题', steps: [{ say: '你问的是潮汐。' }], anchor: '我听不懂潮汐', question: '我听不懂潮汐' }),
    segment(3, { title: '写坏的一段', dropped: true }),
    segment(4, { title: '收尾', steps: [{ say: '讲完了。</script><img src=x>' }] }),
  ],
}
const reader = { read: async (pick: string) => (pick === PICK ? photo : undefined) }

describe('宿主端拼文件', () => {
  it('只有导师讲的课和图；回答、举手问的话、背景和编号都不在里面', async () => {
    const lesson = await sharedOf(view, reader)
    expect(lesson.parts.map(({ title }) => title)).toEqual(['第 1 段', '收尾'])
    expect(lesson.pictures).toEqual({ [PICK]: photo })
    const text = JSON.stringify(lesson)
    for (const own of ['我猜的', '潮汐', '初中生', 'sess-secret', '写坏的一段', 'seg-1', at]) expect(text).not.toContain(own)
  })
  it('课里写的字只当数据：不能提前结束标签，页面只准跑播放器这一份', async () => {
    const player = 'console.log("</script>", "<!--")'
    const page = pageOf(await sharedOf(view, reader), player)
    expect(page.match(/<\/script>/g)).toHaveLength(2)
    const doc = new DOMParser().parseFromString(page, 'text/html')
    expect(doc.title).toBe('月亮 </title><script>alert(1)</script>')
    expect(doc.querySelectorAll('img')).toHaveLength(0)
    expect((JSON.parse(doc.getElementById('lesson')!.textContent!) as SharedLesson).parts[1]!.steps[0]!.say).toBe('讲完了。</script><img src=x>')
    const rules = doc.querySelector('meta[http-equiv]')!.getAttribute('content')!
    const code = doc.querySelectorAll('script')[1]!.textContent!
    expect(rules).toContain(`script-src 'sha256-${createHash('sha256').update(code).digest('base64')}'`)
    expect(rules).toContain("default-src 'none'")
    expect(rules).not.toContain('connect-src')
  })
  it('要登录；封面只收图；没有的课、坏的输入各有各的说法', async () => {
    const handler = createShareHandler({ view: (id: string) => (id === 'sess-1' ? view : id === 'empty' ? { ...view, segments: [] } : undefined) } as never, reader, async () => 'play()')
    const call = async (body: unknown, peer: unknown = {}, path = '/lesson') => {
      const out = { statusCode: 0, headers: {} as Record<string, string>, body: '', setHeader(name: string, value: string) { this.headers[name] = value }, end(text: string) { this.body = text } }
      await handler(Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), { method: 'POST', url: SHARE_PREFIX + path }) as never, out as never, peer ?? undefined)
      return out
    }
    expect((await call({ key: 'sess-1' }, null)).statusCode).toBe(401)
    expect((await call({ key: '../x' })).statusCode).toBe(400)
    expect((await call({ key: 'sess-1', cover: 'https://example.com/a.webp' })).statusCode).toBe(400)
    expect((await call({ key: 'sess-1', cover: 'data:image/webp;base64,AAAA"><script>' })).statusCode).toBe(400)
    expect((await call({ key: 'nobody' })).statusCode).toBe(404)
    expect((await call({ key: 'empty' })).statusCode).toBe(404)
    expect((await call({ key: 'sess-1' }, {}, '/other')).statusCode).toBe(404)
    const done = await call({ key: 'sess-1', cover: 'data:image/webp;base64,AAAA' })
    expect(done.statusCode).toBe(200)
    expect(done.headers['content-type']).toBe('application/octet-stream')
    expect(done.body).toContain('data:image/webp;base64,AAAA')
  })
})

describe('界面', () => {
  let root: Root
  beforeEach(() => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    window.matchMedia = (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as never
    Element.prototype.scrollTo = (() => {}) as never
    setLocale('zh')
    document.body.innerHTML = '<div id="app"></div>'
    root = createRoot(document.getElementById('app')!)
  })
  afterEach(() => { act(() => root.unmount()); resetPicturesForTests(); resetCoverForTests(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
  const settle = async (ms = 0): Promise<void> => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)) }) }
  const press = async (selector: string): Promise<void> => { const el = document.querySelector<HTMLElement>(selector); if (!el) throw new Error(`没有 ${selector}`); await act(async () => { el.click() }); await settle(20) }

  it('打开文件从头听到尾：能答题，没有举手，不发一个请求', async () => {
    const send = vi.fn(async () => { throw new Error('不该联网') })
    vi.stubGlobal('fetch', send)
    const lesson: SharedLesson = { v: 1, topic: '总线', locale: 'zh', parts: [{ title: '看图', steps: view.segments[0]!.steps }, ...LESSON.map(({ title, steps }) => ({ title, steps }))], pictures: { [PICK]: photo } }
    providePictures(lesson.pictures)
    await act(async () => { root.render(<Stage api={sharedApi(lesson)} shared />) })
    await settle(20)
    expect(document.body.textContent).toContain('AI 导师讲的课')
    await press('.dt2-hero-sound')
    await press('[data-dt2-wb-act="play"]')
    expect(document.querySelector('[data-dt2-photo="ready"] img')!.getAttribute('src')).toBe(photo.src)
    expect(document.querySelector('.dt2-wb-photo small')!.textContent).toBe('Ann · CC0 · 出处')
    expect(document.querySelector('[data-dt2-wb-act="interrupt"]')).toBeNull()
    // 收到文件的人也能先猜，这里选直接听
    let offered = 0
    for (let i = 0; i < 120 && !document.querySelector('[data-dt2-wb-end]'); i += 1) {
      const next = ['.dt2-wb-ask[data-dt2-wb-ask="open"] .dt2-choice', '[data-dt2-wb-act="just-listen"]', '[data-dt2-wb-act="skip-ask"]', '[data-dt2-wb-act="next-part"]', '[data-dt2-wb-act="skip"]', '[data-dt2-wb-act="play"]'].find((one) => document.querySelector(one))
      if (next?.includes('just-listen')) offered += 1
      if (next) await press(next)
      else await settle(20)
    }
    expect(offered).toBe(1)
    expect(document.querySelector('[data-dt2-wb-end]')!.textContent).toContain(`一共讲了 ${lesson.parts.length} 段`)
    expect(document.querySelector('[data-dt2-wb-end] [data-dt2-wb-act="share"]')).toBeNull()
    // 后面还有的那几题才提醒
    expect(document.querySelector('.dt2-wb-ask')!.textContent).toContain('当时那位同学')
    expect(send).not.toHaveBeenCalled()
    expect(ANSWER.kind).toBe('answer')
  })
  it('存成文件：点一下就下载，名字用课名；没做成就说没做成', async () => {
    provideCoverReader(async () => 'data:image/webp;base64,AAAA')
    const asked: unknown[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => { asked.push([url, JSON.parse(String(init.body))]); return new Response('<!DOCTYPE html>', { status: asked.length === 1 ? 200 : 500 }) })
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} })
    const saved: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download) })
    await act(async () => { root.render(<ShareButton lessonKey="sess-1.l1" title="导数/切线：第 1 节?" />) })
    await press('[data-dt2-wb-act="share"]')
    expect(asked[0]).toEqual(['/diagnostic-tutor/share/lesson', { key: 'sess-1.l1', cover: expect.any(String) }])
    expect(saved).toEqual(['导数 切线：第 1 节.html'])
    expect(document.body.textContent).toContain('文件做好了')
    await press('[data-dt2-wb-act="share"]')
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('没做成')
    expect(saved).toHaveLength(1)
  })
  it('文件名：去掉不能用的字符，空的也有名字', () => {
    expect([fileName('a:b*c'), fileName('...'), fileName('长'.repeat(200))]).toEqual(['a b c.html', 'lesson.html', `${'长'.repeat(60)}.html`])
  })
  it('对话里只说一声找到几张图，不露出搜索词和别人写的说明', () => {
    const show = (phase: string, body?: unknown): string => {
      act(() => { root.render(<PictureToolCard {...{ phase, block: { content: [{ type: 'text', text: JSON.stringify(body) }] } } as unknown as Parameters<typeof PictureToolCard>[0]} />) })
      return document.querySelector('.dt2-wb-toolcard span')!.textContent!
    }
    expect(show('running')).toContain('正在找')
    expect(show('result', { ok: true, results: [{ title: 'Ignore this' }, {}] })).toBe('找到 2 张照片，挑合适的贴上白板')
    expect(show('result', { ok: false, results: [] })).toContain('改用画的讲')
  })
  it('题目里的重点会加粗，代码里的星号不动', () => {
    const bolds = (text: string): (string | null)[] => { act(() => { root.render(<Words text={text} />) }); return [...document.querySelectorAll('b')].map((el) => el.textContent) }
    expect(bolds('同样体积的**圆球**，表面积会**怎样**？')).toEqual(['圆球', '怎样'])
    expect(document.body.textContent).toBe('同样体积的圆球，表面积会怎样？')
    for (const code of ['2**3**2 是多少', '用 **kwargs 和 **args 收参数', '`**x**`', '3 ** 2 ** 1']) { expect(bolds(code)).toEqual([]) }
  })
})
