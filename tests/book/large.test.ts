import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as reader from '../../src/host/book/read.js'
import { render } from '../../src/host/book/drawing.js'
import { Books } from '../../src/host/book/shelf.js'
import { checkRoom, hostUploadBytes } from '../../src/host/book/upload.js'
import { fakeOffice, line, PAGES, PDF, readsAs, sheet } from './shelf.js'

let dir: string
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'grind-large-')) })
afterEach(async () => { vi.restoreAllMocks(); await rm(dir, { recursive: true, force: true, maxRetries: 3 }) })

it('宿主给了上限就照它的，旧版、缺服务和拒绝访问回退 5 GiB。收之前确认有空位', async () => {
  for (const cap of [12345, undefined, -1, NaN]) {
    const ctx = { get: (key: string) => key === 'deepseekChatImport' && cap !== undefined ? { limits: () => ({ maxUploadBytes: cap }) } : undefined }
    expect(hostUploadBytes(ctx)).toBe(cap === 12345 ? cap : 5 * 1024 ** 3)
  }
  expect(hostUploadBytes({ get() { throw new Error('not installed') } })).toBe(5 * 1024 ** 3)
  await expect(checkRoom(dir, 1000, async () => ({ bavail: 1, bsize: 100 }))).rejects.toMatchObject({ code: 'no-room' })
})

it('文件开头能跨多个块，编号和旧书一致。旧书重传不改名，不再读。中断、超额都不留临时文件', async () => {
  const read = vi.fn(readsAs())
  const books = new Books(fakeOffice().office, dir, read)
  const id = 'b' + createHash('sha256').update(PDF).digest('hex').slice(0, 10)
  const old = await books.add(PDF, '原来的.pdf')
  expect(old.id).toBe(id)
  const chunks = () => Readable.from([PDF.subarray(0, 2), PDF.subarray(2, 4), PDF.subarray(4)])
  expect(await books.receive(chunks(), '副本.pdf', PDF.length)).toEqual(old)
  expect(read).toHaveBeenCalledTimes(1)
  expect(await readFile(books.fileOf(id))).toEqual(PDF)
  await expect(books.receive(chunks(), 'a.pdf', undefined, 6)).rejects.toMatchObject({ code: 'too-big' })
  await expect(books.receive(chunks(), 'a.pdf', 100)).rejects.toThrow()
  const broken = async function* () { yield PDF; throw new Error('interrupted') }
  await expect(books.receive(broken(), 'a.pdf')).rejects.toThrow('interrupted')
  expect(await readdir(dir)).toEqual([id])
  const fresh = new Books(fakeOffice().office, dir)
  expect(await fresh.page(id, 7)).toEqual(PAGES[6])
  await writeFile(join(dir, id, 'old-note'), 'preserve')
  await expect(books.receive(chunks(), 'bad.pdf', 99, 50)).rejects.toMatchObject({ code: 'too-big' })
  expect(await readFile(join(dir, id, 'old-note'), 'utf8')).toBe('preserve')
})

it('book.json 坏了：书看不见但没丢，重传同一份能放回去，坏的那份挪到一边', async () => {
  const books = new Books(fakeOffice().office, dir, readsAs())
  const id = 'b' + createHash('sha256').update(PDF).digest('hex').slice(0, 10)
  await books.add(PDF, '原来的.pdf')
  await writeFile(join(dir, id, 'book.json'), '{"id":')
  const fresh = new Books(fakeOffice().office, dir, readsAs())
  expect(await fresh.list()).toEqual([])
  expect(await fresh.get(id)).toBeUndefined()
  const again = await fresh.add(PDF, '原来的.pdf')
  expect(again.id).toBe(id)
  expect((await fresh.get(id))?.name).toBe('原来的.pdf')
  expect((await readdir(dir)).some((name) => name.startsWith(`.${id}.broken-`))).toBe(true)
})

it('Word 和 PPT 先检查转换限制，超出时不开始读取。提取失败不给宿主整本 PDF', async () => {
  const convert = fakeOffice()
  const shelf = new Books(convert.office, dir)
  for (const name of ['课件.PPTX', '教材.doc', '教材.docx', '课件.ppt']) {
    const open = vi.fn(async function* () { yield PDF })
    await expect(shelf.receive({ [Symbol.asyncIterator]: open }, name, 50 * 1024 ** 2 + 1)).rejects.toMatchObject({ code: 'office-size' })
    expect(open).not.toHaveBeenCalled()
  }
  const input = vi.fn(async (_file: reader.Input, rest: readonly number[]) => ({ pngs: new Map(), rough: new Map(), rest }))
  const pictures = await render(convert.office, input, 'fake.pdf', 'b1234567890', [51, 93], 100, 140)
  expect(pictures.size).toBe(0)
  expect(convert.drawn).toEqual([])
})

it('读到一半卡住，已存的页和跨 1500 页的目录还在。重开后可跳过坏页读不相邻的章，认字不覆盖整本', async () => {
  const extract = vi.spyOn(reader, 'readSheets').mockResolvedValueOnce({
    pages: [PAGES[6]!], marks: [], labels: null, total: 1800, stopped: true,
  }).mockImplementation(async (_, wanted) => ({
    pages: wanted.map((n) => n === 1750 ? sheet() : sheet(line(0.2, '练习题目与解答 ' + n))), marks: [], labels: null, total: 1800,
  }))
  const marks = [1, 90, 92, 1750, 1751].map((page, i) => ({ title: '第 ' + (i + 1) + ' 章 温度', page, level: 1 }))
  const books = new Books(fakeOffice().office, dir, readsAs({ marks, pages: PAGES.slice(0, 6), total: 1800 }))
  const { id, chapters } = await books.receive(Readable.from([PDF]), '厚书.pdf', PDF.length)
  expect(chapters.at(-1)?.to).toBe(1800)
  await vi.waitFor(async () => expect((await books.get(id))?.index).toMatchObject({ done: 7, state: 'stopped' }), { timeout: 3000 })
  const opened = new Books(fakeOffice().office, dir)
  expect(await opened.page(id, 7)).toEqual(PAGES[6])
  await opened.progress(id, 'reading', [[90, 91], [1750, 1750]])
  await vi.waitFor(async () => expect((await opened.get(id))?.index).toMatchObject({ done: 7, state: 'selected', through: 1750 }), { timeout: 3000 })
  expect(extract.mock.calls[1]?.[1]).toEqual([90, 91, 1750])
  expect(await readdir(join(dir, id))).not.toContain('text-8.json')
  expect((await opened.get(id))?.scan?.todo).toContain(1750)
  const lines = [line(0.4, '认出的第 1750 页的字')]
  await opened.learn(id, new Map([[1750, { lines, turn: 90 as const }]]), 'Mac')
  await opened.settle(id)
  const restored = new Books(fakeOffice().office, dir)
  expect(await restored.get(id)).toMatchObject({ pages: 1800, chapters, scan: { todo: [] } })
  expect(await restored.page(id, 1750)).toMatchObject({ lines, turn: 90, w: 700, h: 500 })
  expect(extract).toHaveBeenCalledTimes(2)
})

it('刚读出页数和目录就被中断，仍能保留 PDF，扫描页没认出字也能重新选', async () => {
  vi.spyOn(reader, 'readSheets').mockResolvedValue({ pages: [sheet()], marks: [], labels: null })
  const books = new Books(fakeOffice().office, dir, readsAs({ total: 1800, pages: [], stopped: true }))
  const { id } = await books.receive(Readable.from([PDF]), '无字练习.pdf')
  expect(await books.get(id)).toMatchObject({ index: { done: 0, state: 'stopped' } })
  expect(await books.page(id, 1700)).toEqual(sheet())
  await books.learn(id, new Map([[1700, { lines: [] }]]), 'Mac')
  expect(await books.settle(id)).toBe('faint')
  expect(await readFile(books.fileOf(id))).toEqual(PDF)
  expect((await books.get(id))?.scan?.todo).toEqual([1700])
})

it('没有书签，目录在第 14 张。读过目录以后补上印刷页码和后面章节，重开仍能勾', async () => {
  const pages = [...Array.from({ length: 12 }, () => sheet(line(0.4, '这是前面几页的序言'))), ...PAGES]
  vi.spyOn(reader, 'readSheets').mockImplementation(async (_, wanted) => ({
    pages: wanted.map((n) => pages[n - 1] ?? sheet(line(0.4, '没有页码的习题解答'))), marks: [], labels: null,
  }))
  const books = new Books(fakeOffice().office, dir, readsAs({ marks: [], pages: pages.slice(0, 12), total: 60 }))
  const { id, chapters } = await books.receive(Readable.from([PDF]), '后面才有目录.pdf')
  expect(chapters).toEqual([])
  await vi.waitFor(async () => expect((await books.get(id))?.index?.state).toBe('ready'), { timeout: 3000 })
  const again = await new Books(fakeOffice().office, dir).get(id)
  expect(again?.shift).toBe(14)
  expect(again?.chapters).toContainEqual({ level: 1, title: '第二章 冷却', from: 19, to: 22 })
  expect(again?.chapters.at(-1)?.to).toBe(60)
})

it('没有目录时不把开头的第 2 章延长到全书结尾。后台读到后面的章也能选', async () => {
  const pages = Array.from({ length: 64 }, (_, i) => sheet(
    ...([1, 8, 52].includes(i) ? [line(0.1, '第 ' + (i === 1 ? '一' : i === 8 ? '二' : '三') + ' 章 水温', 0.05)] : []),
    line(0.6, '盛满热水的杯子放在窗户旁边。'),
  ))
  vi.spyOn(reader, 'readSheets').mockImplementation(async (_, wanted) => ({
    pages: wanted.map((n) => pages[n - 1]!), marks: [], labels: null,
  }))
  const books = new Books(fakeOffice().office, dir, readsAs({ pages: pages.slice(0, 12), total: pages.length, marks: [] }))
  const { id, chapters } = await books.receive(Readable.from([PDF]), '没有书签.pdf')
  expect(chapters).toEqual([])
  await vi.waitFor(async () => expect((await books.get(id))?.index?.state).toBe('ready'), { timeout: 3000 })
  expect((await books.get(id))?.chapters.at(-1)).toMatchObject({ from: 53, to: 64 })
})
