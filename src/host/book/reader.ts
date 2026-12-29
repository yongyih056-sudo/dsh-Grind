/**
 * 读一份 PDF：每页有哪些字、写在哪，书签和页码。扫描的页，把贴着的那张图拿出来（`plate.ts`）。
 *
 * 单独打成 `lib/book-reader.js`，在自己的进程里跑（`read.ts` 开它）：书再厚也不卡住 DSH；
 * 文件是别处来的，读坏了只坏这一个进程。PDF 里带的程序一概不跑。
 */
import { flushCompileCache } from 'node:module'

import './bare-dom.js'
import { getDocument, OPS, Util, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import 'pdfjs-dist/legacy/build/pdf.worker.mjs'

import { linesOf } from '../../model/book/lines.js'
import type { Mark } from '../../model/book/outline.js'
import type { BookPage } from '../../model/book/types.js'
import { pastedOn, plateOf, scanned } from './plate.js'
import type { Drawing, Matrix, Picture } from './plate.js'
import { Ranges } from './ranges.js'
import type { BookTrouble, Drawn, Progress, ReadReply, ReadTask } from './read.js'

type Outline = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>

async function pageOf(doc: PDFDocumentProxy, no: number): Promise<BookPage> {
  const page = await doc.getPage(no)
  const view = page.getViewport({ scale: 1 })
  const { items } = await page.getTextContent()
  const pieces = items.flatMap((item) => {
    if (!('str' in item) || item.str === '') return []
    const [a = 0, b = 0, , d = 0, x = 0, base = 0] = Util.transform(view.transform, item.transform) as number[]
    // 斜着的多半是水印，竖着的认不了
    if (Math.abs(b) > Math.abs(a) * 0.05 || a <= 0) return []
    return [{ text: item.str, x, base, w: item.width, size: Math.abs(d) || item.height }]
  })
  page.cleanup()
  return { w: Math.round(view.width), h: Math.round(view.height), lines: linesOf(pieces, view.width, view.height) }
}

async function marksOf(doc: PDFDocumentProxy, items: Outline, level = 1): Promise<Mark[]> {
  const out: Mark[] = []
  for (const { title, dest, items: inner } of items ?? []) {
    try {
      const to = typeof dest === 'string' ? await doc.getDestination(dest) : dest
      const first: unknown = to?.[0]
      const page = typeof first === 'number' ? first + 1 : first ? (await doc.getPageIndex(first as Parameters<PDFDocumentProxy['getPageIndex']>[0])) + 1 : undefined
      if (page !== undefined) out.push({ title, page, level })
    } catch { /* 这一条书签指的地方不在了，跳过 */ }
    if (level < 4) out.push(...await marksOf(doc, inner as Outline, level + 1))
  }
  return out
}

/** pdf.js 说得准的只有这两种，别的都不能怪文件。 */
const TROUBLES: Readonly<Record<string, BookTrouble>> = { PasswordException: 'locked', InvalidPDFException: 'broken' }

/** 再大的图就不是一页纸了。A4 按 600 的密度扫是三千五百万个点。 */
const MOST_PIXELS = 60_000_000
/** `strict`：有一样没弄明白就算没成，不悄悄跳过去。 */
// DSH 关了，这边也跟着关。一直听着这件事，进程才不会在话送到之前自己先退出。
process.once('disconnect', () => process.exit())
const tell = (message: Progress | ReadReply | Drawn | undefined): void => { process.send!(message ?? null) }
const asked = new Promise<ReadTask>((resolve) => process.once('message', (message) => resolve(message as ReadTask)))
// 只缓存程序代码。先交给 Node 落盘，随后才打开教材，进程中断也不影响下一批。
try { flushCompileCache() } catch { /* 不影响读书 */ }
const task = await asked
const range = task.file ? new Ranges(task.file) : undefined
const input = range ? { range, rangeChunkSize: range.block, disableAutoFetch: true, disableStream: true } : { data: task.data! }
const open = ({ cmaps, wasm }: ReadTask, strict = false): Promise<PDFDocumentProxy> => getDocument({ ...input, stopAtErrors: strict, cMapUrl: cmaps, cMapPacked: true, wasmUrl: wasm, maxImageSize: MOST_PIXELS, disableFontFace: true, useSystemFonts: false, verbosity: VerbosityLevel.ERRORS }).promise

async function draw(task: ReadTask, { pages, long }: NonNullable<ReadTask['draw']>): Promise<Drawn | undefined> {
  const doc = await open(task, true).catch(() => undefined)
  if (!doc) return undefined
  const [pngs, rough] = [new Map<number, Uint8Array>(), new Map<number, Uint8Array>()]
  for (const no of pages) {
    try {
      const page = await doc.getPage(no)
      const { width, height } = page.getViewport({ scale: 1 })
      const view = page.getViewport({ scale: long / Math.max(width, height) })
      const paper = { w: Math.round(view.width), h: Math.round(view.height), at: view.transform as unknown as Matrix }
      const pictureOf = (id: string): Promise<Picture | null> => new Promise((resolve) => { (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, resolve) })
      const { pasted, whole } = await pastedOn(await page.getOperatorList() as Drawing, paper, OPS, pictureOf)
      if (whole || scanned(pasted, paper)) (whole ? pngs : rough).set(no, plateOf(pasted, paper))
      page.cleanup()
    } catch { /* 这一页拿不出来，留给别的程序画 */ }
  }
  const rest = pages.filter((no) => !pngs.has(no))
  const pdf = rest.length > 0 ? await doc.extractPages([{ document: null, includePages: rest.map((no) => no - 1) }]).catch(() => undefined) : undefined
  return { pngs, rough, rest, pdf }
}

async function read(task: ReadTask): Promise<ReadReply> {
  let doc: PDFDocumentProxy
  try {
    doc = await open(task)
  } catch (error) { return { trouble: TROUBLES[(error as Error | null)?.name ?? ''] ?? 'unread' } }
  if (!Number.isSafeInteger(doc.numPages) || doc.numPages < 1) return { trouble: 'broken' }
  const total = doc.numPages
  if (range && !task.sheets) tell({ opened: { pages: [], marks: [], labels: null, total } })
  const marks = task.sheets ? [] : await doc.getOutline().then((outline) => marksOf(doc, outline)).catch(() => [])
  const labels = task.sheets || total > 100_000 ? null : await doc.getPageLabels().catch(() => null)
  const pages: BookPage[] = []
  const reply = { pages, marks, labels, ...(range ? { total } : {}) }
  // 有书签的书不必等全部读完才选章。短卷子、短论文和无书签的普通材料保留全文识别。
  const separate = !!range && (!!task.sheets || total > (marks.length > 1 ? 40 : 100) || range.length >= 32 * 1024 ** 2)
  const count = separate ? Math.min(marks.length > 1 ? 6 : 12, total) : total
  const wanted = task.sheets ?? Array.from({ length: count }, (_, i) => i + 1)
  if (range) tell({ opened: reply })
  for (const no of wanted) {
    try {
      const page = await pageOf(doc, no)
      pages.push(page)
      if (range) tell({ page })
    } catch {
      if (range) return { ...reply, stopped: true }
      pages.push({ w: 595, h: 842, lines: [] })
    }
  }
  return reply
}

void (task.draw ? draw(task, task.draw) : read(task)).then((reply) => {
  range?.abort()
  // 逐页传过的字不再整批复制。
  if (range && reply && 'pages' in reply) tell({ finished: true, stopped: !!reply.stopped })
  else tell(reply)
})
