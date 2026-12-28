/** 扫描的、拍照的资料：学习者点了头才认、一页一页存、走开就停、出了岔子怎么说。模型和眼睛都是假的；真的宿主在 `tools/e2e/scan-walk.mjs` 里。 */
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Eyes } from '../../src/host/book/eyes.js'
import { noEyes } from '../../src/host/book/eyes.js'
import { BOOK_PREFIX, createBookHandler } from '../../src/host/book/http.js'
import { grayOf, turnedPng } from '../../src/host/book/png.js'
import { photoType, scannedLines } from '../../src/host/book/scan.js'
import { Scans } from '../../src/host/book/scans.js'
import { ReadError } from '../../src/host/book/seer.js'
import type { Seer, Seen } from '../../src/host/book/seer.js'
import { Books } from '../../src/host/book/shelf.js'
import { lineText, unreadYet } from '../../src/model/book/types.js'
import type { Book, BookPage, PageLine, Reading, ReadWays } from '../../src/model/book/types.js'
import { P2022, P2023 } from './papers.js'
import { drawn, pngOf, rowsOf } from './picture.js'
import { fakeOffice, readsAs, sheet } from './shelf.js'

const JPG = Buffer.from('ffd8ffe000104a464946', 'hex')
/** 一张最短的、有大小的 JPEG。 */
const PLAIN = Buffer.concat([Buffer.from('ffd8ffe00004abcdffc0000b08', 'hex'), Buffer.from([4, 0, 3, 0]), Buffer.from('03011100ffd9', 'hex')])
const ME = { provider: 'deepseek', model: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }
const PDF = Buffer.from('%PDF-1.7 扫描')
const seen = (x: number, y: number, w: number, text: string): PageLine => ({ y, h: 0.02, runs: [[x, w, text]] })

interface Rig { books: Books; scans: Scans; asked: number[]; eyed: number[][]; mode: { fail?: ReadError; hold?: Promise<void> | undefined; at?: number } }
let dir: string
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'dtutor-scan-')) })
afterEach(async () => { vi.restoreAllMocks(); await rm(dir, { recursive: true, force: true }) })

/**
 * `pages` 是这几页上真的印着的字：DSH 画得出它们的图，模型也抄得出来，只是原文件里一个字都没有。
 * `mac`：这台电脑有没有自带的认字。`own`：原文件里就有字的那几页。
 */
function rig(pages: readonly BookPage[], { mac = false, own = pages.map(() => sheet()), turn = {} as Record<number, 90 | 270> } = {}): Rig {
  const office = fakeOffice().office
  const asked: number[] = []
  const eyed: number[][] = []
  const mode: Rig['mode'] = {}
  const inked = (no: number): Buffer => { const png = pngOf(drawn(rowsOf(pages[no - 1]!)), undefined, 1); return turn[no] ? turnedPng(png, turn[no] === 90 ? 270 : 90)! : png }
  const draw = { ...office, draw: async (_: unknown, __: string, wanted: readonly number[]) => new Map(wanted.map((no) => [no, inked(no)])) }
  const eyes: Eyes = mac ? { ready: () => true, read: async (_, wanted) => { eyed.push([...wanted]); return new Map(wanted.map((no) => [no, pages[no - 1]!.lines])) }, photos: async (_, pdf) => { await writeFile(pdf, PDF) } } : noEyes
  const seer: Seer = {
    choices: async () => ({ chosen: { ...ME, sees: true }, others: [] }),
    read: async (_, png, { no }, signal): Promise<Seen> => {
      asked.push(no)
      await mode.hold
      if (signal.aborted) throw new ReadError('failed')
      if (mode.fail && asked.length > (mode.at ?? 0)) throw mode.fail
      if (turn[no] && grayOf(png)!.w > grayOf(png)!.h) return { turn: turn[no], lines: [] }
      return { turn: 0, lines: pages[no - 1]!.lines.map(lineText) }
    },
  }
  const books = new Books(draw, dir, readsAs({ pages: own, marks: [] }), eyes, async (_, wanted) => ({
    pngs: new Map(wanted.map((no) => [no, inked(no)])), rough: new Map(), rest: [],
  }))
  return { books, scans: new Scans(books, seer, eyes, office.draws), asked, eyed, mode }
}
/** 像界面那样，隔一会儿问一次，问到不再认为止。 */
async function settled(scans: Scans, id: string): Promise<{ book: Book; now?: Reading | undefined } | undefined> {
  for (let i = 0; i < 400; i += 1) { const found = await scans.look(id); if (!found?.now || found.now.trouble !== undefined) return found; await new Promise((resolve) => { setTimeout(resolve, 5) }) }
  throw new Error('一直没认完')
}
const pause = (ms = 40): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms) })

describe('认出来的字怎么排', () => {
  it('Mac 认的，两栏先读完左边再读右边；一行里从左到右；「°C」换成书上的写法', () => {
    const left = Array.from({ length: 6 }, (_, i) => seen(0.05, 0.1 + i * 0.1, 0.35, `${i + 1}．左边第 ${i + 1} 题说的是什么？`))
    const right = Array.from({ length: 6 }, (_, i) => seen(0.55, 0.1 + i * 0.1, 0.35, `${i + 7}．右边第 ${i + 7} 题说的是什么？`))
    const mixed = left.flatMap((one, i) => [right[i]!, one])
    expect(scannedLines(mixed).map((line) => Number.parseInt(lineText(line), 10))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(scannedLines([seen(0.5, 0.1, 0.1, 'B. 变多'), seen(0.1, 0.101, 0.1, 'A. 90° C'), seen(0.1, 0.05, 0.3, '  '), seen(0.1, 0.2, 0, '没有宽')]).map(lineText)).toEqual(['A. 90℃', 'B. 变多'])
  })

  it('照片看开头几个字节认格式，不看名字', () => {
    expect(photoType(JPG)).toBe('jpg')
    expect(photoType(Buffer.from('89504e470d0a1a0a', 'hex'))).toBe('png')
    expect(photoType(Buffer.from('\0\0\0\x18ftypheic\0\0\0\0', 'latin1'))).toBe('heic')
    expect(photoType(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'))).toBe('webp')
    expect(photoType(Buffer.from('%PDF-1.7'))).toBeNull()
  })
})

describe('扫描的 PDF', () => {
  it('先收下，等他点头，一张图都不发；点了头才认，题剪在图上量出来的地方', async () => {
    const { books, scans, asked } = rig(P2022)
    const first = await books.add(PDF, '热学 2022 期末.pdf')
    expect(first).toMatchObject({ scan: { all: [1, 2], todo: [1, 2] }, blank: [1, 2] })
    expect(unreadYet(first)).toBe(true)
    expect((await scans.look(first.id))!.now).toBeUndefined()
    await pause()
    expect(asked).toEqual([])
    expect(await scans.start(first.id, ME, 1, 2)).toMatchObject({ now: { done: 0, of: 2, by: ME.name } })
    const { book, now } = (await settled(scans, first.id))!
    expect(now).toBeUndefined()
    expect(book).toMatchObject({ scan: { all: [1, 2], todo: [], by: ME.name }, blank: [] })
    const { questions } = book.exam!.papers[0]!
    expect(questions.map(({ no }) => no)).toEqual(['1', '2', '3', '4', '5'])
    expect(questions[0]!.cuts[0]!.y).toBeCloseTo(0.196, 1)
    // 重开以后还在，不用再认
    const again = rig(P2022)
    expect((await again.scans.look(first.id))!.book.exam!.papers[0]!.questions).toHaveLength(5)
    expect(lineText((await again.books.page(first.id, 1))!.lines[3]!)).toContain('一杯咖啡')
    expect(asked.sort()).toEqual([1, 2])
  })

  it('厚的只认他说的那几页；认好的就能用，剩下的回头接着认', async () => {
    const { books, scans, asked } = rig(Array.from({ length: 20 }, () => P2023[0]!))
    const { id } = await books.add(PDF, '厚.pdf')
    await scans.start(id, ME, 3, 8)
    const { book } = (await settled(scans, id))!
    expect(asked.sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8])
    expect(book.scan!.todo).toHaveLength(14)
    expect(unreadYet(book)).toBe(false)
    expect(book.exam!.papers.length).toBeGreaterThan(0)
    await scans.start(id, ME, 1, 20)
    expect((await settled(scans, id))!.book.scan!.todo).toEqual([])
    expect(asked).toHaveLength(20)
  })

  it('他走开了就停，不背着他花额度；回来一问，从停的地方接着认，认过的不再认', async () => {
    const { books, scans, asked } = rig(Array.from({ length: 20 }, () => P2023[0]!))
    const { id } = await books.add(PDF, '厚.pdf')
    const now = vi.spyOn(Date, 'now')
    await scans.start(id, ME, 1, 20)
    now.mockReturnValue(9e15) // 走开了很久
    await pause(150)
    const stopped = asked.length
    expect(stopped).toBeLessThanOrEqual(6)
    await pause()
    expect(asked).toHaveLength(stopped)
    now.mockRestore()
    expect((await settled(scans, id))!.book.scan!.todo).toEqual([])
    expect([...asked].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
  })

  it('认到一半没额度了：停下说清楚，认好的都在；充好了再点一次，只认剩下的', async () => {
    const it = rig(Array.from({ length: 12 }, () => P2023[0]!))
    it.mode.fail = new ReadError('no-balance')
    it.mode.at = 4
    const { id } = await it.books.add(PDF, '厚.pdf')
    await it.scans.start(id, ME, 1, 12)
    const { book, now } = (await settled(it.scans, id))!
    expect(now).toMatchObject({ trouble: 'no-balance', of: 12 })
    expect(now!.done).toBe(12 - book.scan!.todo.length)
    expect(now!.done).toBeGreaterThanOrEqual(3)
    const before = it.asked.length
    await pause()
    expect(it.asked).toHaveLength(before)
    delete it.mode.fail
    await it.scans.start(id, ME, 1, 12)
    expect((await settled(it.scans, id))!.book.scan!.todo).toEqual([])
    expect(it.asked.length - before).toBe(book.scan!.todo.length)
  })

  it('点「先停在这」：马上停，认好的几页能用', async () => {
    const it = rig(Array.from({ length: 9 }, () => P2023[0]!))
    const { id } = await it.books.add(PDF, '厚.pdf')
    await it.scans.start(id, ME, 1, 3)
    await settled(it.scans, id)
    let go!: () => void
    it.mode.hold = new Promise<void>((resolve) => { go = resolve })
    await it.scans.start(id, ME, 1, 9)
    await vi.waitFor(() => { expect(it.asked.length).toBeGreaterThan(3) })
    await it.scans.halt(id)
    go()
    await pause()
    const found = (await it.scans.look(id))!
    expect(found.now).toBeUndefined()
    expect(found.book.scan!.todo).toEqual([4, 5, 6, 7, 8, 9])
  })

  it('横着扫的：转正了再认一遍，存着的图也是正的', async () => {
    const { books, scans, asked } = rig(P2022, { turn: { 2: 90 } })
    const { id } = await books.add(PDF, '横着的.pdf')
    await scans.start(id, ME, 1, 2)
    const { book } = (await settled(scans, id))!
    expect(book.exam!.papers[0]!.questions).toHaveLength(5)
    expect(asked.sort()).toEqual([1, 2, 2])
    const page = (await books.page(id, 2))!
    expect(page.turn).toBe(90)
    const upright = async (): Promise<boolean> => { const { w, h } = grayOf((await books.picture(id, 2))!)!; return h > w }
    expect(await upright()).toBe(true)
    // 存着的图没了，重画出来的还是正的
    await rm(join(dir, id, 'p2.png'))
    expect(await upright()).toBe(true)
  })

  it('课本里夹着几页图：不认也能用；认的时候只认那几页，别的不动', async () => {
    const { books, scans, asked } = rig([P2023[0]!, P2022[1]!, P2023[0]!], { own: [P2023[0]!, sheet(), P2023[0]!] })
    const first = await books.add(PDF, '混着的.pdf')
    expect(unreadYet(first)).toBe(false)
    expect(first.scan!.todo).toEqual([2])
    await scans.start(first.id, ME, 1, 3)
    expect((await settled(scans, first.id))!.book.blank).toEqual([])
    expect(asked).toEqual([2])
    expect(lineText((await books.page(first.id, 2))!.lines[0]!)).toContain('简答题')
  })

  it('一个字都没认出来：全认过的不留着；只认了几页的，说一声，还能换几页再认', async () => {
    const whole = rig([sheet(), sheet()])
    const { id } = await whole.books.add(PDF, '糊的.pdf')
    await whole.scans.start(id, ME, 1, 2)
    expect(await settled(whole.scans, id)).toBeUndefined()
    // 书先查不到，文件夹随后才删完
    await vi.waitFor(async () => { expect(await readdir(dir)).toEqual([]) })
    const some = rig([sheet(), sheet(), sheet(), ...P2022])
    const { id: other } = await some.books.add(PDF, '封面是图.pdf')
    await some.scans.start(other, ME, 1, 3)
    const { book, now } = (await settled(some.scans, other))!
    expect(now!.trouble).toBe('faint')
    expect(unreadYet(book)).toBe(true)
    await some.scans.start(other, ME, 4, 5)
    expect((await settled(some.scans, other))!.book.exam!.papers[0]!.questions).toHaveLength(5)
  })

  it('认到一半被删掉：不写回去', async () => {
    const it = rig(P2022)
    let go!: () => void
    it.mode.hold = new Promise<void>((resolve) => { go = resolve })
    const { id } = await it.books.add(PDF, '删掉.pdf')
    await it.scans.start(id, ME, 1, 2)
    await vi.waitFor(() => { expect(it.asked.length).toBeGreaterThan(0) })
    await it.books.remove(id)
    go()
    await pause()
    expect(await readdir(dir)).toEqual([])
  })

  it('模型用不了时，用这台 Mac 自带的：一批六页，字在哪它自己知道', async () => {
    const { books, scans, asked, eyed } = rig(Array.from({ length: 8 }, () => P2022[0]!), { mac: true })
    const { id } = await books.add(PDF, '厚.pdf')
    await scans.start(id, 'mac', 1, 8)
    expect((await settled(scans, id))!.book.scan).toMatchObject({ todo: [], by: 'Mac' })
    expect(eyed).toEqual([[1, 2, 3, 4, 5, 6], [7, 8]])
    expect(asked).toEqual([])
  })
})

describe('照片', () => {
  it('Mac 上先拉正；别的系统上收 JPEG，自己拼成一份；认完用卷子上印的标题当名字', async () => {
    const mac = rig(P2022, { mac: true })
    const first = await mac.books.addPhotos([JPG, Buffer.concat([JPG, Buffer.from('2')])], '照片（2 张）')
    expect(first).toMatchObject({ kind: 'photos', name: '照片（2 张）', pages: 2 })
    expect(await readdir(dir)).toEqual([first.id])
    const other = rig(P2022)
    const second = await other.books.addPhotos([PLAIN, Buffer.concat([PLAIN, Buffer.from('2')])], '照片（2 张）')
    expect((await readFile(join(dir, second.id, 'file.pdf'))).subarray(0, 5).toString()).toBe('%PDF-')
    await other.scans.start(second.id, ME, 1, 2)
    expect((await settled(other.scans, second.id))!.book.name).toBe('2022年《热学》期末考试试卷')
    expect((await other.books.addPhotos([PLAIN, Buffer.concat([PLAIN, Buffer.from('2')])], '再放一次')).id).toBe(second.id)
    expect((await other.books.addPhotos([Buffer.concat([PLAIN, Buffer.from('2')]), PLAIN], '换个顺序')).id).not.toBe(second.id)
  })

  it('认好以后又补一张：认过的接过来，只认新加的那张', async () => {
    const [two, three] = [[PLAIN, Buffer.concat([PLAIN, Buffer.from('2')])], Buffer.concat([PLAIN, Buffer.from('3')])]
    const first = rig(P2022, { turn: { 2: 90 } })
    const { id } = await first.books.addPhotos(two, '照片（2 张）')
    await first.scans.start(id, ME, 1, 2)
    await settled(first.scans, id)
    const more = rig([...P2022, P2023[0]!])
    const book = await more.books.addPhotos([...two, three], '照片（3 张）')
    expect(book).toMatchObject({ name: '2022年《热学》期末考试试卷', scan: { all: [1, 2, 3], todo: [3], by: ME.name } })
    expect(unreadYet(book)).toBe(false)
    expect((await more.books.page(book.id, 2))!.turn).toBe(90)
    expect(await readFile(join(dir, book.id, 'p2.png'))).toEqual(await readFile(join(dir, id, 'p2.png')))
    await more.scans.start(book.id, ME, 1, 3)
    expect((await settled(more.scans, book.id))!.book.scan!.todo).toEqual([])
    expect(more.asked).toEqual([3])
  })

  it('不是照片、有一张打不开，各说各的，不留东西', async () => {
    const { books } = rig(P2022)
    await expect(books.addPhotos([Buffer.from('hello')], 'a')).rejects.toMatchObject({ code: 'type' })
    await expect(books.addPhotos([PLAIN, JPG], 'a')).rejects.toMatchObject({ code: 'bad-photo' })
    const bad = new Books(fakeOffice().office, dir, readsAs(), { ready: () => true, read: async () => new Map(), photos: async () => { throw new Error('坏的') } })
    await expect(bad.addPhotos([JPG], 'a')).rejects.toMatchObject({ code: 'bad-photo' })
    expect(await readdir(dir)).toEqual([])
  })
})

describe('接口', () => {
  it('问能请谁、点头、问到哪了、停下；没说请谁的不收；没认过的也列进「以前放过的」', async () => {
    const it = rig(P2022)
    const handler = createBookHandler({ books: it.books, scans: it.scans, used: () => false })
    const call = async (path: string, body?: Buffer | object) => {
      const req = Object.assign(Readable.from(body ? [Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))] : []), { method: body ? 'POST' : 'GET', url: `${BOOK_PREFIX}${path}`, headers: {} })
      const res = { statusCode: 200, text: '', headers: {} as Record<string, string>, setHeader(name: string, value: string) { this.headers[name] = value }, end(text: string) { this.text = text } }
      await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse, {})
      return { status: res.statusCode, cache: res.headers['cache-control'], body: JSON.parse(res.text) as { book: Book; books: Book[]; now?: Reading; ways: ReadWays } }
    }
    const photos = Buffer.concat([PLAIN, PLAIN])
    expect((await call('/photos?name=a&sizes=3,4', photos)).status).toBe(400)
    expect((await call('/photos?name=a&sizes=x', photos)).status).toBe(400)
    const { body: { book } } = await call(`/photos?name=a&sizes=${PLAIN.length},${PLAIN.length}`, photos)
    expect((await call('/eyes')).body.ways).toEqual({ chosen: { ...ME, sees: true }, others: [], draws: true, mac: false })
    expect((await call('/list')).body.books.map(({ id }) => id)).toEqual([book.id])
    expect((await call('/scan', { id: book.id, from: 1, to: 2 })).status).toBe(400)
    expect((await call('/scan', { id: 'b0000000000', from: 1, to: 2, by: ME })).status).toBe(404)
    expect(it.asked).toEqual([])
    expect((await call('/scan', { id: book.id, from: 1, to: 2, by: ME })).body.now).toMatchObject({ done: 0, of: 2 })
    await settled(it.scans, book.id)
    expect((await call(`/one?id=${book.id}`)).body).toMatchObject({ book: { scan: { todo: [] } } })
    // 认完就变了，浏览器不能留着旧的
    expect((await call(`/page?id=${book.id}&no=1`)).cache).toBe('no-store')
    expect((await call('/halt', { id: book.id })).body.book.id).toBe(book.id)
    expect((await call('/forget', { id: book.id })).status).toBe(200)
    expect((await call('/halt', { id: book.id })).status).toBe(404)
  })

  it('照片分块跨过照片边界也能拼对', async () => {
    const it = rig(P2022)
    const handler = createBookHandler({ books: it.books, scans: it.scans, used: () => false })
    const photos = Buffer.concat([PLAIN, PLAIN])
    const chunks = [photos.subarray(0, 3), photos.subarray(3, 7), photos.subarray(7, PLAIN.length + 2), photos.subarray(PLAIN.length + 2)]
    const req = Object.assign(Readable.from(chunks), { method: 'POST', url: `${BOOK_PREFIX}/photos?name=a&sizes=${PLAIN.length},${PLAIN.length}`, headers: {} })
    const res = { statusCode: 200, text: '', setHeader() {}, end(text: string) { this.text = text } }
    await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse, {})
    expect(res.statusCode).toBe(200)
    const book = (JSON.parse(res.text) as { book: Book }).book
    expect(book.pages).toBe(2)
    await it.books.draw(book.id, [1])
  })
})
