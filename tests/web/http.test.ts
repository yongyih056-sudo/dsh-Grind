/** 花钱的那一头：点了才搜，同一句不收两次，钥匙不外露；再加上从指南里挑课、把网页收进书架。 */
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Books } from '../../src/host/book/shelf.js'
import { coursesFor, siteOfCourse } from '../../src/host/web/courses.js'
import { hostDeepSeek } from '../../src/host/web/deepseek.js'
import { guideRows } from '../../src/host/web/guide-list.js'
import { createWebHandler, queryOf, WEB_PREFIX } from '../../src/host/web/http.js'
import { linkOf } from '../../src/host/web/site.js'
import { fakeOffice, readsAs } from '../book/shelf.js'

const SECRET = 'sk-only-for-this-test'
const long = (about: string): string => `${about}讲得很细，每一讲都有讲义。`.repeat(60)
let dir: string
let sent: { url: string; init: RequestInit }[]
let answer: () => Response
let grants: unknown[]
let signedIn: boolean
const reject = vi.fn()
const auth = {
  candidates: () => (signedIn ? [{ kind: 'api-key', configured: async () => true }] : [{ kind: 'account', configured: async () => false }]),
  authorize: async (request: { destination: { path: string } }) => { grants.push(request); return signedIn ? { endpoint: `https://api.deepseek.com${request.destination.path}`, headers: { authorization: `Bearer ${SECRET}` }, reject } : undefined },
}
const found = (...results: object[]): Response => Response.json({ results: results.map((one) => ({ title: '操作系统', url: 'https://os.edu/', snippet: '一门课', summary: '', content: long('进程'), site_name: 'os.edu', date: '2025-02-01T00:00:00', authority: 3, rerank_score: 2, ...one })) })
let pages: Record<string, string>
const read = async (url: string) => { if (pages[url] === undefined) throw new Error('HTTP 404'); return { url, text: pages[url]! } }
let handler: ReturnType<typeof createWebHandler>
let books: Books
let clock: number
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dtutor-web-'))
  sent = []; grants = []; signedIn = true; pages = { 'https://os.edu/': `<title>操作系统</title><p>${long('进程')}</p>` }; clock = 1000
  answer = () => found({}, { url: 'https://closed.edu/', title: '要登录的课' }, { url: 'https://thin.edu/', title: '没有正文', content: '' }, { url: 'ftp://x' })
  reject.mockReset()
  books = new Books(fakeOffice().office, dir, readsAs())
  const deepseek = hostDeepSeek({ get: (name: string) => (name === 'deepseekAuth' ? auth : undefined) } as never, (async (url: string, init: RequestInit) => { sent.push({ url, init }); return answer() }) as never)
  handler = createWebHandler({ books, deepseek, read, now: () => clock })
})
afterEach(() => rm(dir, { recursive: true, force: true }))
const call = async (method: string, path: string, body?: unknown, peer: unknown = {}) => {
  const out = { statusCode: 200, text: '', writableEnded: false, setHeader() {}, on() {}, end(text: string) { this.text = text; this.writableEnded = true } }
  await handler(Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), { method, url: WEB_PREFIX + path }) as never, out as never, peer ?? undefined)
  expect(out.text).not.toContain(SECRET)
  return { status: out.statusCode, body: JSON.parse(out.text) as { ok: boolean; error?: { code: string }; hits: { id: string; title: string; url: string; about: string; date?: string }[]; courses: { id: string; site: string }[]; direct: boolean; query?: string; book: { id: string; kind: string; pages: number; source: object; chapters: unknown[] } } }
}
const words = { words: '操作系统', locale: 'zh' }

describe('不点就不花钱', () => {
  it('打字、看指南、贴网址都不碰 DeepSeek', async () => {
    const { body } = await call('GET', `/courses?locale=zh&words=${encodeURIComponent('操作系统')}`)
    expect(body.courses.length).toBeGreaterThan(1)
    expect(body).toMatchObject({ direct: true, query: '操作系统 课程 大纲 讲义' })
    expect((await call('POST', '/add', { url: 'os.edu' })).body.book).toMatchObject({ kind: 'web', source: { by: 'direct', from: 1 } })
    expect((await call('POST', '/add', { url: 'https://none.edu/' })).body.error).toEqual({ code: 'web-closed' })
    expect(sent).toHaveLength(0)
    expect(grants).toHaveLength(0)
  })
  it('没登录的不理', async () => { expect((await call('POST', '/search', words, null)).status).toBe(401); expect(sent).toHaveLength(0) })
})

describe('用 DeepSeek 搜', () => {
  it('发出去的只有界面上那句，不带课题原话；要回正文；只发往 DeepSeek，不跟着跳转', async () => {
    await call('POST', '/search', words)
    expect(sent).toHaveLength(1)
    expect(sent[0]!.url).toBe('https://api.deepseek.com/v1/tools/search')
    expect(JSON.parse(sent[0]!.init.body as string)).toEqual({ type: 'text', query: queryOf('操作系统', 'zh'), count: 10, need_content: true })
    expect(sent[0]!.init.redirect).toBe('error')
    expect(grants[0]).toMatchObject({ consumer: '@yongyih056/dsh-grind', accepts: ['account', 'api-key'], destination: { path: '/v1/tools/search' } })
  })
  it('同一句十分钟内只收一次，连着点两下也一样；过了十分钟才再搜', async () => {
    const [first, second] = await Promise.all([call('POST', '/search', words), call('POST', '/search', words)])
    expect(second.body.hits).toEqual(first.body.hits)
    clock += 9 * 60_000
    await call('POST', '/search', words)
    expect(sent).toHaveLength(1)
    clock += 2 * 60_000
    await call('POST', '/search', words)
    expect(sent).toHaveLength(2)
  })
  it('有正文的排前面，不是网页的不列；免费读不到的，用带回来的正文，不再收一次', async () => {
    const { hits } = (await call('POST', '/search', words)).body
    expect(hits.map(({ url }) => url)).toEqual(['https://os.edu/', 'https://closed.edu/', 'https://thin.edu/'])
    expect(hits[0]).toMatchObject({ about: '一门课', date: '2025-02-01' })
    expect((await call('POST', '/add', { hit: hits[0]!.id })).body.book.source).toMatchObject({ by: 'direct' })
    expect((await call('POST', '/add', { hit: hits[1]!.id })).body.book).toMatchObject({ name: '要登录的课', source: { by: 'deepseek', url: 'https://closed.edu/' } })
    expect((await call('POST', '/add', { hit: hits[2]!.id })).body.error).toEqual({ code: 'web-closed' })
    expect(sent).toHaveLength(1)
    expect((await call('POST', '/add', { hit: '99-0' })).body.error).toEqual({ code: 'web-link' })
  })
  it('各种不成，各说各的；钥匙失效会告诉 DSH；没搜成的下次还能再搜', async () => {
    for (const [status, code] of [[401, 'ds-no-key'], [402, 'ds-no-balance'], [429, 'ds-busy'], [503, 'ds-busy'], [400, 'ds-refused'], [403, 'ds-refused'], [500, 'ds-failed']] as const) {
      answer = () => new Response(`{"error":{"message":"${SECRET}"}}`, { status })
      const { status: got, body } = await call('POST', '/search', words)
      expect([got, body.error]).toEqual([422, { code }])
    }
    expect(sent).toHaveLength(7)
    expect(reject).toHaveBeenCalledTimes(1)
    answer = () => new Response('<html>', { status: 200 })
    expect((await call('POST', '/search', words)).body.error).toEqual({ code: 'ds-failed' })
    answer = () => found()
    expect((await call('POST', '/search', words)).body.hits).toEqual([])
  })
  it('没登录、旧版 DSH 没有登录服务：说明白，一个请求都不发', async () => {
    signedIn = false
    expect((await call('GET', '/courses?locale=zh&words=os')).body.direct).toBe(false)
    expect((await call('POST', '/search', words)).body.error).toEqual({ code: 'ds-no-key' })
    const old = hostDeepSeek({ get: () => undefined } as never, (() => { throw new Error('不该发') }) as never)
    for (const get of [
      () => { throw new Error('旧版没有这种服务') },
      () => ({}),
      () => ({ candidates: () => { throw new Error('暂不可用') } }),
      () => ({ candidates: () => [{ configured: () => { throw new Error('暂不可用') } }] }),
    ]) {
      const web = hostDeepSeek({ get } as never, (() => { throw new Error('不该发') }) as never)
      expect(await web.ready()).toBe(false)
      await expect(web.read('https://os.edu/', new AbortController().signal)).rejects.toMatchObject({ code: 'no-key' })
    }
    expect(await old.ready()).toBe(false)
    await expect(old.search('x', new AbortController().signal)).rejects.toMatchObject({ code: 'no-key' })
    expect(sent).toHaveLength(0)
  })
  it('写了价钱的「再读一次」才用 DeepSeek 读网页', async () => {
    answer = () => Response.json({ title: '编译原理', content: `# 编译原理\n\n${long('词法分析')}` })
    const { book } = (await call('POST', '/add', { url: 'https://none.edu/', paid: true })).body
    expect(book).toMatchObject({ kind: 'web', source: { by: 'deepseek', url: 'https://none.edu/' } })
    expect(sent.map(({ url, init }) => [url, JSON.parse(init.body as string)])).toEqual([['https://api.deepseek.com/v1/tools/fetch', { url: 'https://none.edu/' }]])
  })
  it('乱填的不收', async () => {
    for (const body of [{ words: '操', locale: 'zh' }, { words: '操作系统' }, { words: '长'.repeat(200), locale: 'zh' }]) expect((await call('POST', '/search', body)).status).toBe(400)
    for (const body of [{}, { url: 'https://os.edu/', paid: false }, { url: 'https://os.edu/', hit: '1-0' }]) expect((await call('POST', '/add', body)).status).toBe(400)
    expect((await call('GET', '/nope')).status).toBe(404)
    expect(sent).toHaveLength(0)
  })
})

describe('收进书架', () => {
  it('字和目录都在，没有原文件也不去画页；再放一次还是同一份', async () => {
    const { book } = (await call('POST', '/add', { url: 'https://os.edu/' })).body
    expect((await readdir(join(dir, book.id))).sort()).toEqual(['book.json', 'text.json'])
    const again = new Books(fakeOffice().office, dir, readsAs())
    expect(await again.get(book.id)).toMatchObject({ kind: 'web', name: '操作系统' })
    expect((await again.page(book.id, 1))?.lines[0]?.runs[0]?.[2]).toContain('进程')
    await expect(again.draw(book.id, [1])).resolves.toBeUndefined()
    expect((await call('POST', '/add', { url: 'https://os.edu/' })).body.book.id).toBe(book.id)
    expect((await readdir(dir)).filter((name) => !name.startsWith('.'))).toHaveLength(1)
  })
})

describe('指南里的课', () => {
  const titles = (said: string, locale: 'zh' | 'en' = 'zh'): string[] => coursesFor(said, locale).map(({ title }) => title)
  it('说方向、说编号、说语言都挑得准，别的学科不硬凑', () => {
    expect(titles('我想学操作系统')[0]).toContain('6.S081')
    expect(titles('CS144')).toEqual([expect.stringContaining('CS144')])
    expect(titles('15-445 数据库')[0]).toContain('15-445')
    expect(titles('Rust').every((title) => /CS110L|CS220|CS431/.test(title))).toBe(true)
    expect(titles('机器学习系统').join()).not.toContain('CS229')
    expect(titles('javascript').join()).not.toContain('Java')
    for (const other of ['光合作用', '宋词', '法国大革命', 'Kant', '热力学第二定律', '有机化学']) expect(titles(other)).toEqual([])
    expect(titles('compilers', 'en').join()).toContain('CS143')
  })
  it('列表里的网站都是能打开的写法，没有的就是空', () => {
    expect(guideRows.length).toBeGreaterThan(100)
    for (const [id, , , , , , , , hard, , site] of guideRows) { expect(site === '' || linkOf(site) !== undefined, id).toBe(true); expect(hard).toBeLessThanOrEqual(5) }
    expect(siteOfCourse('操作系统/MIT6.S081', 'zh')).toMatchObject({ title: expect.stringContaining('6.S081'), url: expect.stringContaining('pdos.csail.mit.edu') })
    expect(siteOfCourse('没有这门', 'zh')).toBeUndefined()
  })
})
