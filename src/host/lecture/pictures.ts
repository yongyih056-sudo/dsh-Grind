/**
 * 白板上的真实图片：到维基百科和维基共享资源里找，导师挑中的下载到本机。
 *
 * - 只连 `wikipedia.org` 和 `wikimedia.org`，发出去的只有导师写的几个英文搜索词，不带学习者写的话。学习者能整个关掉。
 * - 只要能自由转发的图（公有领域、CC0、CC BY、CC BY-SA），作者、授权和出处跟着图一起存、一起显示。
 * - 一张图一个文件，放在 DSH 数据目录下的 `diagnostic-tutor/pictures`。断网以后照样能看，存成文件发给别人时也带得走。
 * - 问得少：一次搜索通常两个请求。对方说太快了就等一下再问一次；还是不行就歇一会儿，这段时间照样讲课，只是没有图片。
 */
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { PICK } from '../../model/lecture/types.js'
import type { Picture } from '../../model/lecture/types.js'

const WIKIPEDIA = 'https://en.wikipedia.org/w/api.php'
const COMMONS = 'https://commons.wikimedia.org/w/api.php'
/** 维基那边现成的几档宽度之一，够清楚也不大。 */
const WIDTH = 960
const SEARCH_MS = 8000
const LOAD_MS = 15_000
const MAX_BYTES = 3 * 1024 * 1024
/** 两边都没回应：歇这么久再去问。 */
const REST_MS = 2 * 60_000
/** 对方说太快了：最多等这么久再问一次。 */
const BACKOFF_MS = 3000
/** 词条头图有这么多张就够挑了，不用再去图库里搜。 */
const ENOUGH = 3
const RESULTS = 6
const FREE = /^(public domain|pd\b|cc0|cc[ -]by(-sa)?[ -]\d)/i
/** 课堂上不该出现的。只看文件名和说明，尽量拦，导师挑的时候还会再看一遍。 */
const UNFIT = /\b(nud(e|es|ity)|naked|topless|erotic\w*|porn\w*|sex(ual)? (act|position)s?|genital\w*|penis|vulva|corpses?|cadavers?|beheadings?)\b/i

/** 说的是「一张什么样的图」，不是要找的东西。混在搜索词里会搜到讲摄影、讲显微镜的词条。大写的留着，可能是名字（Real Madrid）。 */
const ABOUT_PICTURES = /\b(high[ -](resolution|quality|res)|close[ -]?ups?|real|actual|realistic|macro|magnified|enlarged|detailed|photo(s|graphs?|graphy|graphic)?|pictures?|pics?|images?|micrographs?|photomicrographs?|illustrations?|diagrams?|of|the|an?)\b/g

/** 只留东西的名字。全去掉了就用原来的。 */
export const nameOf = (query: string): string => query.replace(ABOUT_PICTURES, ' ').replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim() || query
/** 标题和说明里有没有提到要找的东西。词尾不同也算（cells 和 cell，mitochondria 和 mitochondrion）。 */
export function mentions(text: string, name: string): boolean {
  const within = text.toLowerCase()
  return name.toLowerCase().split(' ').some((word) => word.length > 2 && within.includes(word.slice(0, Math.max(3, word.length - 2))))
}

export interface Found extends Omit<Picture, 'src'> { readonly pick: string; readonly about: string; readonly url: string }
export type PictureTrouble = 'unreachable' | 'off'
export class PictureError extends Error {
  constructor(readonly code: PictureTrouble) { super(code) }
}

interface Page {
  readonly title: string
  readonly index?: number
  readonly pageimage?: string
  readonly description?: string
  readonly imageinfo?: readonly { readonly thumburl?: string; readonly thumbwidth?: number; readonly thumbheight?: number; readonly descriptionurl?: string; readonly extmetadata?: Record<string, { readonly value?: unknown }> }[]
}

/** 说明里带着网页标签，去掉以后收成一行短的。 */
const plain = (value: unknown, max: number): string => {
  const text = String(value ?? '').replace(/<(style|script)[^>]*>.*?<\/\1>/gis, '').replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|nbsp|#0?39);/g, (_, name: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' })[name] ?? "'")
    .replace(/[\p{Cc}\s]+/gu, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}
const ours = (url: string): boolean => { try { const { protocol, hostname } = new URL(url); return protocol === 'https:' && /(^|\.)(wikimedia|wikipedia)\.org$/.test(hostname) } catch { return false } }

/** 看文件开头认格式，不信对方说的。只认这四种，都不会带程序。 */
export function typeOf(bytes: Buffer): string | null {
  const head = bytes.toString('latin1', 0, 12)
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
  if (/^GIF8[79]a/.test(head)) return 'image/gif'
  return head.startsWith('RIFF') && head.endsWith('WEBP') ? 'image/webp' : null
}

const home = (): string => join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'diagnostic-tutor')

export class Pictures {
  /** 这次打开以来搜到过的，挑中了才下载。 */
  readonly #found = new Map<string, Found>()
  #restUntil = 0
  #on = true

  constructor(private readonly dir = home(), private readonly send: typeof fetch = fetch, private readonly now: () => number = Date.now, private readonly wait: (ms: number) => Promise<unknown> = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })) {}

  /** 读一次学习者的选择。没存过就是开着。 */
  async open(): Promise<this> {
    try { this.#on = (JSON.parse(await readFile(join(this.dir, 'settings.json'), 'utf8')) as { pictures?: unknown }).pictures !== false } catch { /* 还没存过 */ }
    return this
  }
  get on(): boolean { return this.#on }
  async turn(on: boolean): Promise<void> {
    this.#on = on
    await this.#save('settings.json', JSON.stringify({ pictures: on }))
  }

  async search(asked: string): Promise<Found[]> {
    if (!this.#on) throw new PictureError('off')
    if (this.now() < this.#restUntil) throw new PictureError('unreachable')
    const query = nameOf(asked)
    // 词条的头图是编辑们挑过的，又准又好看，排在前面；沾边的不够挑，才去图库里搜
    const articles = await this.#ask(WIKIPEDIA, { generator: 'search', gsrsearch: query, gsrlimit: '5', prop: 'pageimages|description', piprop: 'name', pilicense: 'free' })
    const leads = (articles ?? []).filter(({ pageimage }) => pageimage)
    const close = leads.filter(({ title, description = '', pageimage = '' }) => mentions(`${title} ${description} ${pageimage}`, query))
    const [details, files] = await Promise.all([
      leads.length > 0 ? this.#ask(COMMONS, { titles: leads.map(({ pageimage }) => `File:${pageimage}`).join('|'), ...INFO }) : [],
      close.length < ENOUGH ? this.#ask(COMMONS, { generator: 'search', gsrnamespace: '6', gsrsearch: `${query} filetype:bitmap`, gsrlimit: '6', ...INFO }) : [],
    ])
    const same = (name: string): string => name.replace(/^File:/, '').replaceAll('_', ' ')
    const out = new Map<string, Found>()
    const add = (page: Page | undefined, from = ''): void => {
      const found = page && read(page, from)
      if (found && !out.has(found.pick)) out.set(found.pick, found)
    }
    for (const lead of leads) add(details?.find(({ title }) => same(title) === same(lead.pageimage!)), `Main picture of the article "${lead.title}"${lead.description ? ` (${lead.description})` : ''}. `)
    for (const file of files ?? []) add(file)
    // 一张都没有，又有一边没回应：说不准是真没有，按连不上算
    if (out.size === 0 && !(articles && details && files)) {
      this.#restUntil = this.now() + REST_MS
      throw new PictureError('unreachable')
    }
    for (const [pick, found] of out) this.#found.set(pick, found)
    // 有沾边的就只给沾边的；都不沾边也交出去，由导师看说明决定要不要
    const all = [...out.values()]
    const fit = all.filter(({ title, about }) => mentions(`${title} ${about}`, query))
    return (fit.length > 0 ? fit : all).slice(0, RESULTS)
  }

  /** 把挑中的都拿到手。返回没拿到的和原因，写给导师看。 */
  async keep(picks: readonly string[]): Promise<Map<string, string>> {
    const missing = new Map<string, string>()
    await Promise.all([...new Set(picks)].map(async (pick) => {
      if (await this.read(pick)) return
      const found = this.#found.get(pick)
      if (!found) { missing.set(pick, `picture "${pick}" is unknown; use a pick from the latest whiteboard_pictures result, or draw instead`); return }
      try { await this.#download(found) } catch { missing.set(pick, `picture "${pick}" could not be downloaded; pick another one or draw instead`) }
    }))
    return missing
  }

  async read(pick: string): Promise<Picture | undefined> {
    if (!PICK.test(pick)) return undefined
    try { return JSON.parse(await readFile(join(this.dir, 'pictures', `${pick}.json`), 'utf8')) as Picture } catch { return undefined }
  }

  async #download({ pick, url, title, by, license, page }: Found): Promise<void> {
    const reply = await this.send(url, { headers: HEADERS, redirect: 'error', signal: AbortSignal.timeout(LOAD_MS) })
    if (!reply.ok || Number(reply.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('refused')
    const bytes = Buffer.from(await reply.arrayBuffer())
    const type = typeOf(bytes)
    if (!type || bytes.length > MAX_BYTES) throw new Error('not a picture')
    const picture: Picture = { title, by, license, page, src: `data:${type};base64,${bytes.toString('base64')}` }
    await this.#save(join('pictures', `${pick}.json`), JSON.stringify(picture))
  }

  async #save(name: string, text: string): Promise<void> {
    const file = join(this.dir, name)
    await mkdir(join(file, '..'), { recursive: true, mode: 0o700 })
    const draft = `${file}.${randomUUID()}.part`
    await writeFile(draft, text, { mode: 0o600 })
    await rename(draft, file)
  }

  /** 一边没回应不要紧，另一边找到的照样能用。 */
  async #ask(base: string, params: Record<string, string>, again = true): Promise<Page[] | undefined> {
    try {
      const reply = await this.send(`${base}?${new URLSearchParams({ action: 'query', format: 'json', ...params }).toString()}`, { headers: HEADERS, redirect: 'error', signal: AbortSignal.timeout(SEARCH_MS) })
      if (reply.status === 429 && again) {
        await this.wait(Math.min(BACKOFF_MS, Number(reply.headers.get('retry-after') ?? 0) * 1000 || BACKOFF_MS))
        return this.#ask(base, params, false)
      }
      if (!reply.ok) return undefined
      const pages = ((await reply.json()) as { query?: { pages?: Record<string, Page> } }).query?.pages ?? {}
      return Object.values(pages).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    } catch { return undefined }
  }
}

const HEADERS = { 'user-agent': 'lecture-board/1.0 (picture search for lessons)', accept: '*/*' }
const INFO = { prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: String(WIDTH), iiextmetadatafilter: 'LicenseShortName|Artist|ImageDescription' }

/** 搜到的一条变成能给导师挑的样子；授权不行、太小、不合适的不要。 */
function read(page: Page, from: string): Found | undefined {
  const info = page.imageinfo?.[0]
  const { thumburl: url = '', thumbwidth: width = 0, thumbheight: height = 0, descriptionurl = '', extmetadata: meta = {} } = info ?? {}
  const license = plain(meta.LicenseShortName?.value, 40)
  const title = plain(page.title.replace(/^File:/, '').replace(/\.\w{3,4}$/, '').replaceAll('_', ' '), 100)
  const about = plain(`${from}${plain(meta.ImageDescription?.value, 260)}`, 320)
  if (!FREE.test(license) || !ours(url) || !ours(descriptionurl) || width < 300 || height < 150 || height > 3000 || UNFIT.test(`${title} ${about}`)) return undefined
  const pick = `p${createHash('sha256').update(url).digest('hex').slice(0, 10)}-${Math.round(width)}x${Math.round(height)}`
  return { pick, url, title, about, by: plain(plain(meta.Artist?.value, 400).split(/ \. | When using | This (?:file|image) /)[0], 80), license, page: descriptionurl }
}
