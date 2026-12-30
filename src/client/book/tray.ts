/**
 * 桌上放着的几份资料：正在读的、扫描的等着认字的、读好了等着勾章节的、没读成的。
 *
 * - 主页可能随宿主切换对话重新挂载，所以放在这里，不放在组件里。
 * - 读一本厚书、转一份 Word 都要几秒，所以给够时间，也不挡着学习者先写题目、先挑学法。
 * - 照着图认字要花学习者自己的额度，他点了才开始（`readScan`），随时能停。
 */
import { useSyncExternalStore } from 'react'

import { isPaged, isPicture } from '../../model/book/formats.js'
import { allLeaves, onlyChapter, picksOf, toggled } from '../../model/book/pick.js'
import { countPages, MAX_BOOKS, SCANNED, shortName, unreadYet } from '../../model/book/types.js'
import type { DraftBook as Draft } from '../../model/book/textbook.js'
import type { FoundArticle } from '../../model/book/article.js'
import type { Book, PaperRole, ReadBy, Reading, ReadWays, Span } from '../../model/book/types.js'
import { ApiError, post, request } from '../request.js'
import { sortFolder } from './folder.js'
import type { Found as Loose } from './folder.js'
import { asJpeg } from './photo.js'
import { refreshSheets } from './sheets.js'

export interface Paper {
  readonly key: number
  readonly name: string
  /** 从哪个网址读来的。 */
  readonly link?: string | undefined
  readonly triedPaid?: boolean | undefined
  readonly book?: Book | undefined
  readonly trouble?: string | undefined
  /** 正在照着图认字，或者认到一半停下了。 */
  readonly now?: Reading | undefined
  /** 几张照片拼成的一份，原来的照片先留着，好再加几张。 */
  readonly photos?: readonly File[] | undefined
  /** 勾了目录里的哪几条。 */
  readonly chosen: readonly number[]
  /** 当教材、当往年卷子，还是当论文。程序先猜，学习者说了算。 */
  readonly role: PaperRole
  /** 手填了页码时，后台刚找到的目录不能盖掉学生的选择。 */
  readonly byPage?: boolean | undefined
  readonly range: Readonly<Span>
}
export type KeptBook = Book & { readonly used: boolean }
/** 上一次放文件夹的结果：放进来几份、因为满了没放的几份、不收的几个文件。 */
export interface FolderNote { readonly added: number; readonly left: number; readonly skipped: number }
export type FolderItem =
  | { readonly id: string; readonly kind: 'doc'; readonly name: string; readonly file: File }
  | { readonly id: string; readonly kind: 'photos'; readonly name: string; readonly files: readonly File[] }
/** 文件夹里的资料超过了剩余名额，先让学习者挑要留哪几份。 */
export interface PendingFolder {
  readonly key: number
  readonly roots: readonly string[]
  readonly items: readonly FolderItem[]
  readonly skipped: number
}
interface Tray { readonly folder?: FolderNote | undefined; readonly pending?: PendingFolder | undefined; readonly papers: readonly Paper[]; /** 以前放过的。null 是还没读到。 */ readonly kept: readonly KeptBook[] | null; /** 能请谁照着图认字。null 是还没问到。 */ readonly ways: ReadWays | null }
interface Found { readonly book: Book; readonly now?: Reading | undefined }

const PATIENCE = 30 * 60_000
/** 隔多久问一次认到哪了。 */
const ASK_EVERY = 700
/** 这么薄的，多半整份都要学，先替他全勾上。 */
const THIN = 30
/** 选了这么多页，一门课讲不细，提醒一句。 */
export const MUCH = 120

let tray: Tray = { papers: [], kept: null, ways: null }
let last = 0
const listeners = new Set<() => void>()
const put = (next: Partial<Tray>): void => { tray = { ...tray, ...next }; for (const listener of [...listeners]) listener() }
export const traysNow = (): Tray => tray
export const useTray = (): Tray => useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener) } }, traysNow, traysNow)
const change = (key: number, next: Partial<Paper>): void => put({ papers: tray.papers.map((paper) => (paper.key === key ? { ...paper, ...next } : paper)) })

/** 卷子和论文整份都要，不算在「选了几页」里。 */
export const spansOf = ({ book, chosen, range, role, byPage }: Paper): Span[] => (!book || role !== 'book' ? [] : !byPage && book.chapters.length > 0 ? picksOf(book, chosen) : [[range[0], range[1]]])
export const pagesIn = (paper: Paper): number => countPages(spansOf(paper))

// 厚书可先选章再认字。按勾选的范围计算张数，也按这个范围请模型看图。
export function scanPages(paper: Paper): number[] {
  const todo = paper.book?.scan?.todo ?? []
  const picks = spansOf(paper)
  return paper.book?.index && picks.length ? todo.filter((no) => picks.some(([a, b]) => no >= a && no <= b)) : todo
}
export function needsScan(paper: Paper): boolean {
  const book = paper.book
  if (!book?.scan) return false
  const count = pagesIn(paper)
  if (!book.index || !count) return unreadYet(book)
  if (scanPages(paper).length < count * SCANNED) return false
  const picked = spansOf(paper)
  const blank = new Set(book.blank)
  return !book.scan.all.some((no) => !blank.has(no) && picked.some(([a, b]) => no >= a && no <= b))
}

export async function loadKept(): Promise<void> {
  try { put({ kept: (await request<{ books: KeptBook[] }>('/list', undefined, 'book')).books }) } catch { /* 读不到就不列 */ }
}

const progressTickets = new Map<number, number>()
let nextTicket = 0
/** 轮询不能把学生刚勾的章、改的角色或刚点的暂停改回去。 */
export async function bookProgress(key: number, state?: 'reading' | 'paused', picks?: Span[]): Promise<void> {
  const paper = paperOf(key)
  const id = paper?.book?.id
  if (!id || (state === undefined && progressTickets.has(key))) return
  const ticket = ++nextTicket
  progressTickets.set(key, ticket)
  try {
    const { book } = state ? await post<Found>('/progress', { id, state, picks }, 'book')
      : await request<Found>(`/one?id=${id}`, undefined, 'book')
    if (progressTickets.get(key) !== ticket || paperOf(key)?.book?.id !== id) return
    const now = paperOf(key)!
    const start = 1 + (book.shift ?? 0)
    const range: Span = [start, Math.min(book.pages, start + THIN - 1)]
    change(key, { book, ...(!now.byPage && start > now.range[0] ? { range } : {}) })
    if (book.scan?.todo.length && tray.ways === null) void loadWays()
    if (book.index?.state !== 'reading') void loadKept()
  } catch { /* 状态下次再取，翻页仍可用 */ } finally {
    if (progressTickets.get(key) === ticket) progressTickets.delete(key)
  }
}

/** 眼下能请谁认字。学习者可能刚在 DSH 里换了模型，每次要用都重新问。 */
export async function loadWays(): Promise<ReadWays> {
  const ways = await request<{ ways: ReadWays }>('/eyes', { patience: 20_000 }, 'book').then((got) => got.ways, (): ReadWays => ({ others: [], draws: true, mac: false }))
  put({ ways })
  return ways
}

/** 刚读好的一份，先替他勾上什么。只认了一部分的，就从认好的那几页里挑。 */
function fresh(book: Book): Partial<Paper> {
  const todo = new Set(book.scan?.todo)
  let start = 1
  let end = book.pages
  while (start <= book.pages && todo.has(start)) start++
  while (end >= 1 && todo.has(end)) end--
  const from = Math.max(1 + (book.shift ?? 0), start <= book.pages ? start : 1)
  return { book, name: book.name, role: desk ? 'book' : book.article?.likely ? 'article' : book.exam?.likely ? 'exam' : 'book', chosen: book.pages <= THIN || book.kind === 'web' ? allLeaves(book.chapters) : [], range: [from, Math.max(from, Math.min(end || book.pages, from + THIN - 1))] }
}
/** 读好了，摆上桌。同一份放了两次，只留一份。 */
async function fetchInto(key: number, ask: () => Promise<Found>, draft?: Draft): Promise<boolean> {
  try {
    const { book, now } = await ask()
    if (!paperOf(key)) {
      if (!tray.papers.some((p) => p.book?.id === book.id)) stopIndex(book)
      return false
    }
    if (tray.papers.some((paper) => paper.key !== key && paper.book?.id === book.id)) { dropPaper(key); return true }
    const initial = fresh(book)
    if (draft) {
      const selected = new Set(draft.chosen)
      const chosen = allLeaves(book.chapters).filter((i) => selected.has(i))
      const [from, to] = draft.range
      const range = Number.isInteger(from) && Number.isInteger(to) && from > 0 && from <= to && to <= book.pages ? draft.range : initial.range
      change(key, { ...initial, chosen, byPage: draft.byPage, ...(range ? { range } : {}), now })
    } else change(key, { ...initial, now })
    void loadKept()
    if (book.scan?.todo.length) void loadWays()
    // 上次点了头、还没认完的，接着看它认
    if (now && now.trouble === undefined) void follow(key, book, () => Promise.resolve({ book, now }))
    return true
  } catch (error) { change(key, { trouble: (error instanceof ApiError && error.code) || 'failed' }); return false }
}
/** 点了「先停在这」的，和正隔着一会儿才再问的。 */
const halting = new Set<number>()
const waking = new Map<number, () => void>()
/** 看着它一页一页地认，到认完、停下、出岔子，或者学习者不带这一份了。`before`：开始认之前的样子。 */
async function follow(key: number, before: Book, first: () => Promise<Found>): Promise<void> {
  for (let ask = first; ;) {
    let found: Found
    try { found = await ask() } catch (error) {
      const paper = paperOf(key)
      if (!paper?.now) return
      // 整份认过了，一个字都没有，宿主就不留着了
      if (error instanceof ApiError && error.code === 'not-found') change(key, { trouble: 'faint', book: undefined, now: undefined })
      else change(key, { now: { ...paper.now, trouble: 'failed' } })
      return
    }
    if (!paperOf(key)) return
    if (!found.now || found.now.trouble !== undefined) { readUp(key, before, found); return }
    change(key, { book: found.book, now: found.now })
    if (!halting.has(key)) await new Promise<void>((resolve) => { waking.set(key, resolve); setTimeout(resolve, ASK_EVERY) })
    ask = () => (halting.delete(key) ? post<Found>('/halt', { id: before.id }, 'book') : request<Found>(`/one?id=${before.id}`, undefined, 'book'))
  }
}
/** 认完了，或者先停在这。原来就能用的那一份，他勾好的不动。 */
function readUp(key: number, before: Book, { book, now }: Found): void {
  const paper = paperOf(key)
  halting.delete(key)
  waking.delete(key)
  if (!paper) return
  refreshSheets(book.id)
  change(key, { ...(!book.index && unreadYet(before) && !unreadYet(book) ? fresh(book) : { book, name: book.name, chosen: book.chapters.length === before.chapters.length ? paper.chosen : [] }), now })
  void loadKept()
  if (now) void loadWays()
}
/** 学习者点了头：请 `by` 认第 `from` 张到第 `to` 张里还没认的。 */
export function readScan(key: number, by: ReadBy, from: number, to: number): void {
  const paper = paperOf(key)
  if (!paper?.book?.scan) return
  const { book } = paper
  const picks = book.index && pagesIn(paper) ? spansOf(paper) : undefined
  change(key, { now: { done: 0, of: scanPages(paper).filter((no) => no >= from && no <= to).length, by: by === 'mac' ? 'Mac' : by.name } })
  void follow(key, book, () => post<Found>('/scan', { id: book.id, from, to, by, picks }, 'book'))
}
/** 先停在这：认好的几页留着用。 */
export function stopScan(key: number): void { halting.add(key); waking.get(key)?.() }
async function read(name: string, ask: () => Promise<Found>, photos?: readonly File[], link?: string): Promise<boolean> {
  if (tray.papers.filter(({ trouble }) => trouble === undefined).length >= MAX_BOOKS) { put({ papers: [...tray.papers, { key: (last += 1), name, trouble: 'full', role: 'book', chosen: [], range: [1, 1] }] }); return false }
  const key = (last += 1)
  put({ papers: [...tray.papers, { key, name, photos, link, role: 'book', chosen: [], range: [1, 1] }] })
  return fetchInto(key, ask)
}
const askWeb = (body: object) => (): Promise<Found> => request('/add', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), patience: 75_000 }, 'web')
/** 网上的一门课。`body` 说从哪来：网址、搜到的那条，或者指南里的那门。 */
export function addWeb(name: string, link: string, body: object): void { put({ folder: undefined }); void read(name, askWeb(body), undefined, link) }
/** 免费的读不出来，他点了写着价钱的那个，才请 DeepSeek 读。 */
export function readPaid(key: number): void {
  const paper = paperOf(key)
  if (!paper?.link || paper.triedPaid || (paper.trouble !== 'web-thin' && paper.trouble !== 'web-closed')) return
  const { link } = paper
  change(key, { trouble: undefined, triedPaid: true })
  void fetchInto(key, askWeb({ url: link, paid: true }))
}
/** 一份一份地读，几本厚书一起来也不会把电脑拖住。 */
let queue: Promise<unknown> = Promise.resolve()
const send = (path: string, body: Blob): Promise<{ book: Book }> => {
  const turn = queue.then(async () => {
    if (body.size > 8 * 1024 * 1024 && path.startsWith('/add?')) await post('/check', { size: body.size, name: (body as File).name }, 'book')
    return request<{ book: Book }>(path, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body, patience: PATIENCE }, 'book')
  })
  queue = turn.catch(() => undefined)
  return turn
}
/** 只收一份文件，不摆上桌：别人发来的课缺这本书。 */
export const putBook = async (file: File): Promise<Book> => (await send(`/add?name=${encodeURIComponent(file.name)}`, file)).book
const isPhoto = ({ name, type }: File): boolean => isPicture(name) || type.startsWith('image/')
/** 照片按名字里的数排：手机拍的是接着编的。 */
const inOrder = (photos: readonly File[]): File[] => [...photos].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
const sendPhotos = (photos: readonly File[], name: string) => async (): Promise<Found> => {
  const list: Blob[] = []
  // 一张一张来，几十张一起转太占地方
  if ((await loadWays()).mac) list.push(...photos); else for (const photo of photos) list.push(await asJpeg(photo))
  return send(`/photos?name=${encodeURIComponent(name)}&sizes=${list.map(({ size }) => size).join()}`, new Blob(list))
}
/** 一起放进来的几张照片算一份：一张卷子常常要拍好几张。`photoName`：几张照片的一份叫什么。 */
export function addFiles(files: readonly File[], photoName: (count: number) => string): void {
  put({ folder: undefined })
  for (const file of files) if (!isPhoto(file)) void read(file.name, () => send(`/add?name=${encodeURIComponent(file.name)}`, file))
  const photos = inOrder(files.filter(isPhoto))
  if (photos.length > 0) void read(photoName(photos.length), sendPhotos(photos, photoName(photos.length)), photos)
}
export const slotsLeft = (state: Pick<Tray, 'papers'> = tray): number => Math.max(0, MAX_BOOKS - state.papers.filter(({ trouble }) => trouble === undefined).length)
function addFolderItem(item: FolderItem): void {
  if (item.kind === 'doc') void read(item.name, () => send(`/add?name=${encodeURIComponent(item.name)}`, item.file))
  else {
    const photos = inOrder(item.files)
    void read(item.name, sendPhotos(photos, item.name), photos)
  }
}
/** 整个文件夹。放得下的直接收进来；已经满了只说一声；超过剩余名额时先让学习者勾选留哪几份。 */
export function addFolder(found: readonly Loose[]): void {
  const { docs, photos, skipped } = sortFolder(found)
  const items: FolderItem[] = [
    ...docs.map(({ file, name }, i) => ({ id: `d${i}`, kind: 'doc' as const, name, file })),
    ...photos.map(({ name, files }, i) => ({ id: `p${i}`, kind: 'photos' as const, name, files })),
  ]
  const room = slotsLeft()
  if (items.length === 0) {
    put({ pending: undefined, folder: { added: 0, left: 0, skipped } })
    return
  }
  if (room === 0) {
    put({ pending: undefined, folder: { added: 0, left: items.length, skipped } })
    return
  }
  if (items.length <= room) {
    put({ pending: undefined, folder: { added: items.length, left: 0, skipped } })
    for (const item of items) addFolderItem(item)
    return
  }
  const roots = [...new Set(found.map(({ path }) => path.split('/').slice(0, -1)[0]).filter((part): part is string => Boolean(part)))]
  put({ folder: undefined, pending: { key: (last += 1), roots, items, skipped } })
}
/** 确认放进勾选的那几份。若等待期间名额变少，按当前剩余名额截断。 */
export function confirmFolder(ids: readonly string[]): void {
  const pending = tray.pending
  if (!pending) return
  const room = slotsLeft()
  const chosen = new Set(ids)
  const picked = pending.items.filter(({ id }) => chosen.has(id)).slice(0, room)
  if (picked.length === 0) {
    put({ pending: undefined, ...(room === 0 ? { folder: { added: 0, left: pending.items.length, skipped: pending.skipped } } : {}) })
    return
  }
  const left = picked.length === room ? pending.items.length - picked.length : 0
  put({ pending: undefined, folder: { added: picked.length, left, skipped: pending.skipped } })
  for (const item of picked) addFolderItem(item)
}
export const dismissFolder = (): void => { put({ pending: undefined }) }
/** 还有几张没拍上，接在这一份后面。认过的几张宿主会接过来，只要再认新加的。 */
export async function morePhotos(key: number, files: readonly File[], photoName: (count: number) => string): Promise<void> {
  const paper = paperOf(key)
  const photos = [...(paper?.photos ?? []), ...inOrder(files.filter(isPhoto))]
  if (!paper?.photos || photos.length === paper.photos.length) return
  change(key, { name: photoName(photos.length), photos, book: undefined, trouble: undefined, now: undefined })
  // 新的一份放好了，原来那一份才没用了，不留在电脑里
  if (await fetchInto(key, sendPhotos(photos, photoName(photos.length))) && paper.book) { await post('/forget', { id: paper.book.id }, 'book').catch(() => undefined); void loadKept() }
}
/** 学习者在 DSH 里正看着这个文件。 */
export const addPath = (path: string, name: string): Promise<boolean> =>
  read(name, () => request('/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path }), patience: PATIENCE }, 'book'))
export const readable = isPaged
/** 以前放过的。还有页没认的，可能正认着，去问一声。 */
export const takeKept = (book: Book): void => { void read(book.name, () => (book.index || book.scan?.todo.length ? request<Found>(`/one?id=${book.id}`, undefined, 'book') : Promise.resolve({ book }))) }

/** 不带这一份了。正在认的，马上停，不再花他的额度。 */
function stopIndex(book: Book): void {
  if (book.index?.state === 'reading' && !book.index.picks) void post('/progress', { id: book.id, state: 'paused' }, 'book').catch(() => undefined)
}
export function dropPaper(key: number): void {
  const { book, now } = paperOf(key) ?? {}
  if (book) stopIndex(book)
  if (book && now && now.trouble === undefined) void post('/halt', { id: book.id }, 'book').catch(() => undefined)
  put({ papers: tray.papers.filter((paper) => paper.key !== key) })
}
/** 从电脑上删掉存着的一份。有课在用的删不掉。 */
export async function forget(id: string): Promise<void> {
  try { await post('/forget', { id }, 'book') } catch { /* 重新读一遍就知道还在不在 */ }
  put({ papers: tray.papers.filter(({ book }) => book?.id !== id) })
  await loadKept()
}

/** 学习者说了这一份是什么。程序原来没看出是论文的，现在才去找里面的图、表、公式。 */
export function readAs(key: number, role: PaperRole): void {
  change(key, { role })
  const book = paperOf(key)?.book
  if (role !== 'article' || !book || book.article?.likely || (book.article?.parts.length ?? 0) > 0) return
  void request<{ article: FoundArticle }>(`/article?id=${book.id}`, undefined, 'book').then(({ article }) => { const now = paperOf(key)?.book; if (now?.id === book.id) change(key, { book: { ...now, article } }) }, () => undefined)
}
const paperOf = (key: number): Paper | undefined => tray.papers.find((paper) => paper.key === key)
export function tick(key: number, at: number): void { const paper = paperOf(key); if (paper?.book) change(key, { chosen: toggled(paper.book.chapters, paper.chosen, at) }) }
export function tickAll(key: number, on: boolean): void { const paper = paperOf(key); if (paper?.book) change(key, { chosen: on ? allLeaves(paper.book.chapters) : [] }) }
export const chooseByPage = (key: number, byPage: boolean): void => change(key, { byPage })
export function setRange(key: number, from: number, to: number): void {
  const paper = paperOf(key)
  if (!paper?.book) return
  const fit = (value: number): number => Math.min(paper.book!.pages, Math.max(1, Math.round(value) || 1))
  change(key, { byPage: true, range: [Math.min(fit(from), fit(to)), Math.max(fit(from), fit(to))] })
}

type Ready = Paper & { readonly book: Book }
const inRole = (want: PaperRole) => ({ papers }: Pick<Tray, 'papers'>): Ready[] => papers.filter((paper): paper is Ready => paper.role === want && paper.book !== undefined && paper.trouble === undefined)
export const examsIn = inRole('exam')
export const articlesIn = inRole('article')
export const booksIn = inRole('book')
/** 论文印在上面的名字：文件名常常是一串数字。 */
export const nameOfPaper = ({ role, book, name }: Pick<Paper, 'role' | 'book' | 'name'>): string => (role === 'article' ? book?.article?.title : undefined) ?? name
/** 能不能开课：`none` 是没带资料，`wait` 是还在读，`scan` 是有一份扫描的还没认字，`pick` 是有一份还没勾。带了卷子或者论文，教材不勾也行：用到哪，翻到哪。 */
/** `folder`：文件夹里放不下的还没挑完。这时开课，挑的那几份会悄悄丢掉，所以先等他点「放进」或者「取消」。 */
export function trayState({ papers, pending }: Pick<Tray, 'papers' | 'pending'>): 'none' | 'folder' | 'wait' | 'scan' | 'pick' | 'ready' {
  if (pending) return 'folder'
  const good = papers.filter(({ trouble }) => trouble === undefined)
  return good.length === 0 ? 'none' : good.some(({ book, now }) => !book || (now && now.trouble === undefined)) ? 'wait' : good.some(needsScan) ? 'scan' : good.some((paper) => paper.role === 'book' && pagesIn(paper) === 0) && examsIn({ papers }).length + articlesIn({ papers }).length === 0 ? 'pick' : 'ready'
}
/** 开课时交上去的。 */
export function broughtNow(): { readonly books: { id: string; picks: Span[]; article?: true }[]; /** 论文叫什么。 */ readonly articles: string[]; readonly exams: string[]; /** 一共几张卷子。 */ readonly papers: number; readonly names: string[]; readonly chapter: string | undefined } | undefined {
  if (trayState(tray) !== 'ready') return undefined
  const [good, exams, articles] = [booksIn(tray), examsIn(tray), articlesIn(tray)]
  return {
    books: [...articles.map(({ book }) => ({ id: book.id, picks: [[1, book.pages] as Span], article: true as const })), ...good.map((paper) => ({ id: paper.book.id, picks: pagesIn(paper) === 0 ? [[1, paper.book.pages] as Span] : spansOf(paper) }))],
    articles: articles.map((paper) => shortName(nameOfPaper(paper), 120)),
    exams: exams.map(({ book }) => book.id), papers: exams.reduce((sum, { book }) => sum + Math.max(1, book.exam?.papers.length ?? 1), 0),
    names: (good.length > 0 ? good : exams).map(({ book }) => shortName(book.name)), chapter: good.length === 1 && !good[0]!.byPage && exams.length === 0 ? onlyChapter(good[0]!.book, good[0]!.chosen) : undefined,
  }
}
/** 开课了，桌上收干净。这几份从现在起有课在用，不等下次去问宿主，免得回主页时删除按钮亮一下。 */
export function clearTray(): void {
  const gone = new Set(tray.papers.flatMap(({ book }) => book?.id ?? []))
  put({ papers: [], folder: undefined, pending: undefined, kept: tray.kept?.map((one) => (gone.has(one.id) ? { ...one, used: true } : one)) ?? null })
}
export function resetTrayForTests(): void { lately.clear(); tray = { papers: [], kept: null, ways: null }; queue = Promise.resolve() }

/** 补书时借用主页的目录和扫描。按课程分桌，本机只暂存书架编号和勾选，不存书页。 */
let desk: string | undefined
const draftKey = (session: string): string => 'diagnostic-tutor:textbooks:' + session
let saving = Promise.resolve()
/** 这一页里勾好的。存进课程以后，界面手里的课程还是旧的，回来时要从这里拿。 */
const lately = new Map<string, readonly Draft[]>()
export function closeDraft(session: string): void {
  if (desk === session) desk = undefined
  lately.delete(session)
  try { localStorage.removeItem(draftKey(session)) } catch { /* 存储被禁用 */ }
}
export function borrowTray(session: string, savedRows: readonly Draft[] = []): () => void {
  const home = tray.papers
  const homeFolder = tray.folder
  const homePending = tray.pending
  const key = draftKey(session)
  desk = session
  put({ papers: [], folder: undefined, pending: undefined })
  let drafts = lately.get(session) ?? savedRows
  // 浏览器里仅暂存还没落盘的勾选。宿主重启换端口也能从课程中恢复。
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Draft[] | null
    if (Array.isArray(saved)) drafts = saved.filter((row) => /^b[\da-f]{10}$/.test(row?.id) && Array.isArray(row.chosen) && Array.isArray(row.range)).slice(0, MAX_BOOKS)
  } catch { /* 本地缓存不可用 */ }
  const restoring = new Set<number>()
  let previous = JSON.stringify(savedRows)
  const save = (): void => {
    if (desk !== session || tray.papers.some(({ book, trouble, key }) => !book && (!trouble || restoring.has(key)))) return
    const rows = tray.papers.flatMap(({ book, chosen, range, byPage }) => book ? [{ id: book.id, chosen, range, ...(byPage ? { byPage } : {}) }] : [])
    const value = JSON.stringify(rows)
    if (value === previous) return
    previous = value
    lately.set(session, rows.map((row) => ({ ...row, chosen: [...row.chosen], range: [row.range[0], row.range[1]] })))
    try { localStorage.setItem(key, value) } catch { /* 仍然可以选书 */ }
    saving = saving.then(async () => {
      if (previous !== value) return
      const body = JSON.stringify({ sessionId: session, draft: rows })
      await request('/textbooks/draft', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }, 'course')
      try { if (localStorage.getItem(key) === value) localStorage.removeItem(key) } catch { /* 课程里已有 */ }
    }).catch(() => { if (previous === value) previous = '' })
  }
  for (const { id, chosen, range, byPage } of drafts) {
    const n = last += 1
    restoring.add(n)
    put({ papers: [...tray.papers, { key: n, name: '', role: 'book', chosen, range }] })
    void fetchInto(n, () => request<Found>(`/one?id=${id}`, undefined, 'book'), { id, chosen, range, byPage })
  }
  listeners.add(save)
  return () => {
    listeners.delete(save)
    for (const paper of tray.papers) dropPaper(paper.key)
    desk = undefined
    put({ papers: home, folder: homeFolder, pending: homePending })
  }
}
