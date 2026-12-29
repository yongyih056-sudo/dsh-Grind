/** 把资料接到课程和白板上：哪门课带着哪几份、要用的页先读到手边、上板的书页写明是哪本书第几页。 */
import { hostUploadBytes } from './upload.js'
import type { Context } from '@deepseek-ai/cordis'

import { clippingKey, partName } from '../../model/book/article.js'
import type { Clipping } from '../../model/book/article.js'
import { between, linesIn } from '../../model/book/dissect.js'
import type { CheckInput } from '../../model/lecture/check.js'
import type { Element } from '../../model/lecture/check.js'
import type { Step } from '../../model/lecture/types.js'
import { questionName, questionOf } from '../../model/book/exam.js'
import type { CourseExam, Cut } from '../../model/book/exam.js'
import { mergeSpans, pageName, shortName, within } from '../../model/book/types.js'
import type { BookPage, CourseBook, Span } from '../../model/book/types.js'
import type { CourseStore } from '../course/store.js'
import { linesOn } from './exam.js'
import { macEyes } from './eyes.js'
import { hasLooked } from './looked.js'
import { hostOffice } from './office.js'
import { Scans } from './scans.js'
import { hostSeer } from './seer.js'
import { Books } from './shelf.js'

export interface BookSide {
  readonly uploadBytes?: () => number
  /** 允许从电脑里导入的根目录：当前打开的工作区。 */
  readonly importRoots?: () => string[]
  readonly books: Books
  readonly scans: Scans
  /** 导师翻得到的几份：课本勾了的那几张，卷子的每一张。 */
  readonly onTable: (sessionId: string) => readonly CourseBook[]
  readonly examOf: (sessionId: string) => CourseExam | undefined
  /** 有没有哪门课还带着这一份。 */
  readonly used: (id: string) => boolean
}
export const bookSide = (ctx: Context, courses: CourseStore, office = hostOffice(ctx), own?: Parameters<typeof hostSeer>[1], eyes = macEyes(), books = new Books(office, undefined, undefined, eyes)): BookSide => ({
  books,
  uploadBytes: () => hostUploadBytes(ctx as unknown as { get(name: string): unknown }),
  importRoots: () => {
    const find = ctx.get as (name: string) => unknown
    const agents = find.call(ctx, 'agents') as { list?: () => { session?: { header?: { cwd?: string } } }[] } | undefined
    const policy = find.call(ctx, 'sandboxPolicy') as { resolve?: (request: { session: object }) => { workspaceRoot?: string } } | undefined
    const roots = new Set<string>()
    for (const agent of agents?.list?.() ?? []) {
      const session = agent.session
      if (!session) continue
      const cwd = session.header?.cwd
      if (cwd) roots.add(cwd)
      try { const root = policy?.resolve?.({ session })?.workspaceRoot; if (root) roots.add(root) } catch { /* 没有权限服务时只用 cwd */ }
    }
    return [...roots]
  },
  scans: new Scans(books, hostSeer(ctx, own), eyes, office.draws),
  onTable: (sessionId) => { const course = courses.view(sessionId)?.course; return [...(course?.books ?? []), ...(course?.exam?.files ?? []).map((file): CourseBook => ({ ...file, chapters: [], picks: [[1, file.pages]] }))] },
  examOf: (sessionId) => courses.view(sessionId)?.course.exam,
  used: (id) => courses.sessionIds().some((sessionId) => { const course = courses.view(sessionId)?.course; return [...(course?.books ?? []), ...(course?.exam?.files ?? []), ...(course?.textbooks?.draft ?? [])].some((one) => one.id === id) }),
})

/** 开课和补书时照编号把书找出来，记下名字、目录和勾好的范围。有一本找不到就是 undefined。 */
export async function broughtBooks({ books }: BookSide, wanted: readonly { readonly id: string; readonly picks: readonly Readonly<Span>[]; readonly article?: true | undefined }[]): Promise<CourseBook[] | undefined> {
  const out: CourseBook[] = []
  for (const { id, picks, article: isArticle } of wanted) {
    const book = await books.get(id)
    const own = book && mergeSpans(picks).filter(([from]) => from <= book.pages).map(([from, to]): Span => [from, Math.min(to, book.pages)])
    if (!book || !own || own.length === 0) return undefined
    if (book.index?.state === 'reading' && !isArticle && JSON.stringify(book.index.picks) !== JSON.stringify(own)) {
      await books.progress(id, 'paused')
    }
    const { name, kind, pages, shift, chapters, source } = book
    const read = isArticle ? await books.article(id) : undefined
    const article = read && { ...(read.found.title === undefined ? {} : { title: read.found.title }), parts: read.found.parts }
    out.push({ id, name, kind, pages, ...(shift === undefined ? {} : { shift }), chapters: read?.chapters ?? chapters, picks: own, ...(source ? { source } : {}), ...(article ? { article } : {}) })
  }
  return out
}

type PageOf = NonNullable<CheckInput['pageOf']>
/** 这几步要用到的书页，一次读到手边，好查「要圈的字书上有没有」。 */
export async function pagesFor({ books, onTable }: BookSide, sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<PageOf | undefined> {
  const own = onTable(sessionId)
  if (own.length === 0) return undefined
  const shown = steps.flatMap(({ do: action }) => {
    const sheet = action?.type === 'page' ? action : action?.type === 'mark' ? onBoard.get(action.target) : undefined
    return sheet?.type === 'page' ? [sheet] : []
  })
  const ready = new Map<string, BookPage | undefined>()
  await Promise.all(shown.map(async ({ book, page }) => { ready.set(`${book}:${page}`, await books.page(book, page)) }))
  return (id, no, area) => {
    const book = own.find((one) => one.id === id)
    if (!book) return `no material "${id}"; available: ${own.map((one) => one.id).join(', ')}`
    if (book.kind === 'web') return `"${id}" is a website and has no page to show; write or draw what you need instead`
    if (!within(book.picks, no)) return `sheet ${no} of "${id}" is not among the pages the learner chose`
    if (area && !hasLooked(sessionId, id, no)) return `"area" only works on a sheet whose picture you have seen. Call book_read with "look": true for sheet ${no} first; if you cannot see pictures, leave "area" out and copy words from the sheet instead`
    return ready.get(`${id}:${no}`) ?? `sheet ${no} of "${id}" cannot be opened any more; draw instead`
  }
}
/** 这几步要用到的真题，一次读到手边。 */
export async function questionsFor({ books, examOf }: BookSide, sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['questionOf']> {
  const exam = examOf(sessionId)
  if (!exam) return undefined
  const wanted = new Set(steps.flatMap(({ do: action }) => {
    const shown = action?.type === 'exam' ? action : action?.type === 'mark' ? onBoard.get(action.target) : undefined
    return shown?.type === 'exam' ? [shown.q] : []
  }))
  const ready = new Map(await Promise.all([...wanted].map(async (q) => [q, await linesOn(books, exam, q)] as const)))
  return (q) => ready.get(q) ?? `no question "${q}" in the past papers`
}
interface Cutting { readonly book: string; readonly cuts: Cut[]; readonly label: string; /** 剪下来的几块里印着的字。 */ readonly pieces: Pick<BookPage, 'lines'>[] }
/** 照导师说的，从论文上剪一块：编了号的图、表、公式，或者从哪句到哪句。剪不出来就是原因。 */
async function clipped(books: Books, own: readonly CourseBook[], { book: id, part, page, from, to }: Clipping, locale: 'zh' | 'en'): Promise<Cutting | string> {
  const articles = own.filter(({ article }) => article)
  const listed = own.map((one) => one.id).join(', ')
  const book = id === undefined ? (articles.length === 1 ? articles[0] : own.length === 1 ? own[0] : undefined) : own.find((one) => one.id === id)
  if (!book) return id === undefined ? `say which material with "book"; available: ${listed || 'none'}` : `no material "${id}"; available: ${listed || 'none'}`
  if (book.kind === 'web') return `"${book.id}" is a website and nothing can be cut out of it; write or draw what you need instead`
  const zh = locale === 'zh'
  const whose = articles.length > 1 || !book.article ? (zh ? `《${shortName(book.article?.title ?? book.name)}》` : `${shortName(book.article?.title ?? book.name)}, `) : ''
  let cuts: Cut[]
  let what: string
  if (part !== undefined) {
    const found = book.article?.parts.find((one) => one.id === part)
    if (!found) return `no "${part}" was found in ${book.id}; available: ${book.article?.parts.map((one) => one.id).join(', ') || 'none'}. For anything else give "page", "from" and "to" with words copied from the sheet, or use a "page" action`
    cuts = found.cuts
    what = `${partName(found, locale)} · `
  } else {
    if (page === undefined || from === undefined) return 'say what to cut out: "part" for a numbered figure, table or formula, or "page" with "from" and "to"'
    if (!within(book.picks, page)) return `sheet ${page} of "${book.id}" is not among the pages the learner chose`
    const sheet = await books.page(book.id, page)
    if (!sheet) return `sheet ${page} of "${book.id}" cannot be opened any more; draw instead`
    const found = between(sheet, page, from, to)
    if (typeof found === 'string') return found
    cuts = [found]
    what = whose === '' ? (zh ? '原文 · ' : 'From the paper · ') : ''
  }
  const sheets = await Promise.all(cuts.map((cut) => books.page(book.id, cut.page)))
  if (sheets.includes(undefined)) return `"${book.id}" is no longer on this computer; draw instead`
  return { book: book.id, cuts, label: `${whose}${what}${pageName(book, cuts[0]!.page, undefined, locale)}`, pieces: cuts.map((cut, i) => ({ lines: linesIn(sheets[i]!, cut) })) }
}
/** 这几步要从论文上剪的几块，一次剪好。 */
export async function clipsFor({ books, onTable }: BookSide, sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['clipOf']> {
  const own = onTable(sessionId)
  if (own.length === 0) return undefined
  const wanted = new Map(steps.flatMap(({ do: action }) => {
    const shown = action?.type === 'clip' ? action : action?.type === 'mark' ? onBoard.get(action.target) : undefined
    return shown?.type === 'clip' ? [[clippingKey(shown), shown] as const] : []
  }))
  const ready = new Map(await Promise.all([...wanted].map(async ([key, clip]) => { const got = await clipped(books, own, clip, 'en'); return [key, typeof got === 'string' ? got : got.pieces] as const })))
  return (clip) => ready.get(clippingKey(clip)) ?? 'that piece cannot be cut out; draw instead'
}
/** 书页上写明是哪本书、印的第几页，真题写明是哪张卷子第几题，剪下来的写明是图几；顺手把图先画好。 */
export async function nameSheets({ books, onTable, examOf }: BookSide, sessionId: string, steps: readonly Step[], locale: 'zh' | 'en'): Promise<Step[]> {
  const own = onTable(sessionId)
  const exam = examOf(sessionId)
  return Promise.all(steps.map(async (step) => {
    if (step.do?.type === 'clip') {
      const got = await clipped(books, own, step.do, locale)
      if (typeof got === 'string') return step
      void books.draw(got.book, got.cuts.map(({ page }) => page))
      return { ...step, do: { ...step.do, book: got.book, cuts: got.cuts, label: got.label } }
    }
    const found = step.do?.type === 'exam' && exam ? questionOf(exam, step.do.q) : undefined
    if (step.do?.type === 'exam' && exam && found) {
      const { paper, question: { cuts } } = found
      void books.draw(paper.book, cuts.map(({ page }) => page))
      return { ...step, do: { ...step.do, book: paper.book, cuts, label: questionName(exam, step.do.q, locale) } }
    }
    const book = step.do?.type === 'page' ? own.find(({ id }) => id === (step.do as { book: string }).book) : undefined
    if (step.do?.type !== 'page' || !book) return step
    void books.draw(book.id, [step.do.page])
    const name = shortName(book.name)
    return { ...step, do: { ...step.do, label: `${locale === 'zh' ? `《${name}》` : `${name}, `}${pageName(book, step.do.page, undefined, locale)}` } }
  }))
}
