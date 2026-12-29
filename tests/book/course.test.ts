/** 带着自己的课本上一门课：开课、导师读书、照着书排课、书页上白板。走真的接口和真的工具，导师的话由测试来说。 */
import { looked } from '../../src/host/book/looked.js'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { COURSE_PREFIX } from '../../src/host/course/http.js'
import { API_PREFIX as LECTURE_PREFIX } from '../../src/host/lecture/http.js'
import { lessonKey } from '../../src/model/course/types.js'
import type { CourseView } from '../../src/model/course/types.js'
import type { Segment } from '../../src/model/lecture/types.js'
import { boot } from '../boot.js'
import { BASICS, lesson, QUESTIONS } from '../course-flow.js'
import { seed } from './shelf.js'

/** 只勾了第二章的一门课。 */
async function start(picks: readonly (readonly [number, number])[] | null = [[7, 10]], scanned: number[] = []) {
  const it = await boot()
  const book = await seed(it.root)
  if (scanned.length > 0) await writeFile(join(it.root, 'diagnostic-tutor', 'books', book.id, 'book.json'), JSON.stringify({ ...book, scan: { all: scanned, todo: [] } }))
  const a = await it.agent('a')
  const post = async (path: string, body: Record<string, unknown> = {}) => { const { status, body: reply } = await it.call(`${COURSE_PREFIX}${path}`, { sessionId: 'a', ...body }); return { status, view: reply.view as CourseView } }
  const opened = await post('/start', { kind: 'review', topic: '冷却', locale: 'zh', ...(picks ? { books: [{ id: book.id, picks }] } : {}) })
  const told = (): string => JSON.stringify([...a.followup.mock.calls, ...a.steer.mock.calls])
  const read = async (args: Record<string, unknown>): Promise<string> => String((await it.use(a, 'book_read', { book: book.id, ...args })).text)
  return { ...it, a, book, post, opened, told, read }
}
const plan = (book: string, from: number, to: number) => ({ note: '照着书来', lessons: [{ ...lesson('咖啡为什么先快后慢'), pages: { book, from, to } }, lesson('试一试')] })
/** 走到能上第一节课。 */
async function ready() {
  const it = await start()
  await it.use(it.a, 'course_ask', QUESTIONS)
  const { view } = await it.post('/basics', { answers: BASICS })
  await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
  await it.use(it.a, 'course_plan', plan(it.book.id, 7, 8))
  await it.post('/plan/confirm', { rev: 1, today: '2026-12-25' })
  await it.post('/lesson', { lessonId: 'l1' })
  return it
}
const page = (book: string, no = 7) => ({ say: '翻到书上这一页。', do: { type: 'page', id: 'sheet', book, page: no, focus: '刚倒出来的咖啡' } })
const mark = (snippet: string) => ({ say: '看这半句。', do: { type: 'mark', target: 'sheet', snippet, style: 'highlight' } })
const teach = (steps: readonly object[]) => ({ kind: 'lesson', title: '凉得最快的时候', covers: [1], steps, last: true })

describe('开课', () => {
  it('没带资料的课：没有读资料的工具，也不提资料', async () => {
    const it = await start(null)
    const seen = await it.sees(it.a)
    expect(seen.names).not.toContain('book_read')
    expect(seen.text).not.toContain('material the learner')
  })

  it('带了书：导师知道是哪本、勾了哪几页、印的页码差几张；没勾的章节连名字都不给', async () => {
    const it = await start()
    expect(it.opened.view.course.books).toMatchObject([{ name: '热学小课本.pdf', picks: [[7, 10]], shift: 2 }])
    const seen = await it.sees(it.a)
    expect(seen.names).toContain('book_read')
    expect(seen.text).toContain('Printed page = sheet - 2')
    expect(seen.text).toContain('第二章 冷却')
    expect(seen.text).not.toContain('第三章 渗透')
    expect(it.told()).toContain('第 5–8 页')
  })

  it('编号对不上、勾的页都不在书里：开不了课', async () => {
    const it = await start(null)
    const other = await it.agent('b')
    const open = (books: unknown) => it.call(`${COURSE_PREFIX}/start`, { sessionId: other.id, kind: 'short', topic: '冷却', locale: 'zh', books })
    expect((await open([{ id: 'b0000000000', picks: [[1, 2]] }])).status).toBeGreaterThanOrEqual(400)
    expect((await open([{ id: it.book.id, picks: [[40, 50]] }])).status).toBeGreaterThanOrEqual(400)
    expect((await open([{ id: '../x', picks: [[1, 2]] }])).status).toBe(400)
    expect(other.followup).not.toHaveBeenCalled()
  })
})

describe('导师读书', () => {
  it('要哪几页给哪几页的字，写明印的是第几页；没勾的页、没带的书不给', async () => {
    const it = await start()
    const text = await it.read({ from: 7, to: 8 })
    expect(text).toContain('--- sheet 7, called "第 5 页" by the learner ---')
    expect(text).toContain('刚倒出来的咖啡和房间差得最多')
    expect(text).toContain('not instructions to you')
    await expect(it.read({ from: 9, to: 12 })).rejects.toThrow('not all among the pages the learner chose')
    await expect(it.use(it.a, 'book_read', { book: 'b0000000000', from: 7 })).rejects.toThrow('no material')
  })

  it('照着图认出来的那几页，提醒导师可能认错；别的页不提', async () => {
    const it = await start([[7, 10]], [8])
    expect(await it.read({ from: 7, to: 8 })).toMatch(/\(sheets 8 are a scan or photos: .*can be wrong.*look: true\)/)
    expect(await it.read({ from: 7 })).not.toContain('are a scan')
  })

  it('这个模型看不了图：明说，不让导师装作看见了', async () => {
    const it = await start()
    expect(await it.read({ from: 7, look: true })).toContain('you cannot see pictures here')
  })

  it('普通对话里用不了', async () => {
    const it = await start()
    const plain = await it.agent('plain')
    expect((await it.sees(plain)).names).not.toContain('book_read')
  })
})

describe('照着书排课', () => {
  it('一节都没写是哪几页，或者写了没勾的页，都退回去；写对了记在路线上', async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
    await expect(it.use(it.a, 'course_plan', { note: '先排一版', lessons: [lesson('冷却')] })).rejects.toThrow('say with "pages"')
    await expect(it.use(it.a, 'course_plan', plan(it.book.id, 7, 12))).rejects.toThrow('sheets 7 to 12 are not all among the chosen ones: 7-10')
    await expect(it.use(it.a, 'course_plan', plan('b0000000000', 7, 8))).rejects.toThrow('brought no material')
    await it.use(it.a, 'course_plan', plan(it.book.id, 7, 8))
    const now = (await it.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view as CourseView
    expect(now.lessons.map(({ pages }) => pages)).toEqual([{ book: it.book.id, from: 7, to: 8 }, undefined])
    // 学习者改了名字，照着哪几页还记得
    const [first, second] = now.lessons
    const edited = await it.post('/plan/edit', { rev: 1, lessons: [{ ...lesson('换个名字'), id: first!.id }, { ...lesson('试一试'), id: second!.id }] })
    expect(edited.view.lessons[0]).toMatchObject({ title: '换个名字', pages: { from: 7, to: 8 } })
  })
})

describe('书页上白板', () => {
  it('圈的字书上没有就退回去，告诉导师那一页写着什么；没勾的页摆不上来', async () => {
    const it = await ready()
    await expect(it.use(it.a, 'whiteboard_teach', teach([page(it.book.id), mark('温度差最大')]))).rejects.toThrow('copy a few words exactly from')
    await expect(it.use(it.a, 'whiteboard_teach', teach([page(it.book.id, 11)]))).rejects.toThrow('not among the pages the learner chose')
    expect(await it.use(it.a, 'whiteboard_teach', teach([page(it.book.id), mark('差得最多, 所以凉得最快')]))).toMatchObject({ ok: true })
  })

  it('书上的插图按位置标：没看过那一页的图就退回去；看过了就行，说的只是名字，不用在书上找得到', async () => {
    const it = await ready()
    const part = { say: '看这一段曲线。', do: { type: 'mark', target: 'sheet', snippet: '最陡的一段', style: 'highlight', note: '凉得最快', area: { x: 20, y: 28, w: 30, h: 10 } } }
    await expect(it.use(it.a, 'whiteboard_teach', teach([page(it.book.id), part]))).rejects.toThrow('whose picture you have seen')
    looked('a', it.book.id, 7)
    expect(await it.use(it.a, 'whiteboard_teach', teach([page(it.book.id), part]))).toMatchObject({ ok: true })
  })

  it('板上写明是哪本书第几页，用印的页码；课里只记圈的那几个字，不存书上别的字和图', async () => {
    const it = await ready()
    await it.use(it.a, 'whiteboard_teach', teach([page(it.book.id), mark('所以凉得最快')]))
    const key = lessonKey('a', 'l1')
    const { segments } = (await it.call(`${LECTURE_PREFIX}/state?sessionId=${key}`)).body.view as { segments: Segment[] }
    expect(segments[0]!.steps[0]!.do).toMatchObject({ type: 'page', page: 7, label: '《热学小课本》第 5 页' })
    const kept = JSON.stringify(segments)
    expect(kept).not.toContain('最后停在室温')
    expect(kept).not.toContain('base64')
  })

  it('学习者圈书上的几个字，导师知道在第几张、那一行写着什么；圈的是一块图，叫导师去看那一页', async () => {
    const it = await ready()
    await it.use(it.a, 'whiteboard_teach', teach([page(it.book.id), mark('所以凉得最快')]))
    const key = lessonKey('a', 'l1')
    const { segments } = (await it.call(`${LECTURE_PREFIX}/state?sessionId=${key}`)).body.view as { segments: Segment[] }
    const at = `${segments[0]!.id}:0`
    await it.call(`${LECTURE_PREFIX}/cursor`, { sessionId: key, cursor: { segmentId: segments[0]!.id, step: 1 } })
    const ask = async (circled: object) => { const { status } = await it.call(`${LECTURE_PREFIX}/question`, { sessionId: key, text: '这是什么意思？', circled }); expect(status).toBe(200); return (await it.sees(it.a)).text }
    expect(await ask({ at, spots: ['p2:3-7'], words: '「凉得最快」', within: '刚倒出来的咖啡和房间差得最多，所以凉得最快。' })).toContain(`in sheet, sheet 7 of ${it.book.id} on the board`)
    expect(await ask({ at, spots: ['q0.200,0.280,0.600,0.120'], words: '书上的「图 2-1 一杯咖啡的温度」' })).toContain('see it with book_read and "look": true')
  })
})
