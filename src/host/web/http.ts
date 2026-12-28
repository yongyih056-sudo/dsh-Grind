/**
 * 网上的课：从指南里挑、用 DeepSeek 搜、把一个网址读成资料。
 *
 * - 花钱的只有两样：`/search`，和带着 `paid` 的 `/add`。界面上写着价钱，学习者点了才会来。
 * - 搜索时正文已经一起带回来，留在这里，选中哪条就用哪条，不再收第二次钱。同一句话十分钟内再搜，直接给上次的。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'

import type { Books } from '../book/shelf.js'
import { BookError } from '../book/shelf.js'
import { webBook } from '../book/web-book.js'
import type { WebServerLike } from '../http.js'
import { RateLimiter } from '../limits.js'
import { guarded } from '../trust-fence.js'
import { coursesFor, siteOfCourse } from './courses.js'
import { DeepSeekError } from './deepseek.js'
import type { DeepSeekWeb, Hit } from './deepseek.js'
import { plainPage, sizeOf, THIN } from './page.js'
import { linkOf, readSite, SiteError } from './site.js'
import type { Reader, Site } from './site.js'

export const WEB_PREFIX = '/diagnostic-tutor/web'
const KEEP_MS = 10 * 60_000
const KEEP = 12
const SHOWN = 6
const ABOUT = 160
const Locale = z.enum(['zh', 'en'])
const Words = z.string().trim().min(2).max(120)
const Search = z.object({ words: Words, locale: Locale })
const Add = z.union([z.strictObject({ url: z.string().trim().min(4).max(2000), paid: z.literal(true).optional() }), z.strictObject({ hit: z.string().max(40) }), z.strictObject({ course: z.string().max(200), locale: Locale })])

/** 真正发出去的那句。界面上照原样给他看。 */
export const queryOf = (words: string, locale: 'zh' | 'en'): string => `${words.replace(/\s+/g, ' ').trim()} ${locale === 'zh' ? '课程 大纲 讲义' : 'course syllabus lecture notes'}`

interface Deps { readonly books: Books; readonly deepseek: DeepSeekWeb; readonly read?: Reader | undefined; readonly now?: () => number }

export function createWebHandler({ books, deepseek, read, now = Date.now }: Deps): ReturnType<typeof guarded> {
  const limiter = new RateLimiter(60, 60_000)
  const kept = new Map<string, { readonly no: number; readonly at: number; readonly hits: Promise<Hit[]> }>()
  let last = 0
  const json = (res: ServerResponse, status: number, body: unknown): void => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)) }
  const bodyOf = async (req: IncomingMessage): Promise<unknown> => {
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of req as AsyncIterable<Buffer>) { chunks.push(chunk); if ((size += chunk.length) > 8192) return undefined }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return undefined }
  }
  /** 一次搜索的结果。正在搜的那一次也共用，点快了不会收两次。 */
  function search(query: string): Promise<Hit[]> {
    for (const [key, { at }] of kept) if (now() - at > KEEP_MS) kept.delete(key)
    const had = kept.get(query)
    if (had) return had.hits
    // 他关掉页面也让它搜完：钱已经花了，回来还能用
    const hits = deepseek.search(query, new AbortController().signal)
    kept.set(query, { no: (last += 1), at: now(), hits })
    hits.catch(() => { if (kept.get(query)?.hits === hits) kept.delete(query) })
    for (const old of [...kept.keys()].slice(0, -KEEP)) kept.delete(old)
    return hits
  }
  async function hitOf(id: string): Promise<Hit | undefined> {
    const [, search, at] = /^(\d+)-(\d+)$/.exec(id) ?? []
    const found = [...kept.values()].find(({ no }) => String(no) === search)
    return found && (await found.hits.catch(() => []))[Number(at)]
  }
  const siteOf = async (wanted: z.infer<typeof Add>, signal: AbortSignal): Promise<Site> => {
    const hit = 'hit' in wanted ? await hitOf(wanted.hit) : undefined
    // 名字用他挑的时候看到的那个。网页自己的标题常常只写「日程」
    const chosen = 'course' in wanted ? siteOfCourse(wanted.course, wanted.locale) : hit
    const raw = 'url' in wanted ? wanted.url : chosen?.url
    const link = raw === undefined ? undefined : linkOf(raw)
    if (!link) throw new SiteError('web-link')
    if (!('url' in wanted) || !wanted.paid) {
      const site = await readSite(link, signal, { ...(read ? { read } : {}), ...(hit?.text ? { spare: hit } : {}) })
      return chosen ? { ...site, title: chosen.title } : site
    }
    const { title, text } = await deepseek.read(link.href, signal)
    const page = plainPage(text, title || link.hostname)
    if (sizeOf(page.rows) < THIN) throw new SiteError('web-thin')
    return { title: page.title, url: link.href, by: 'deepseek', parts: [{ title: page.title, url: link.href, rows: page.rows }] }
  }
  return guarded(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const gone = new AbortController()
    res.on?.('close', () => gone.abort())
    try {
      switch (`${req.method ?? 'GET'} ${url.pathname.replace(WEB_PREFIX, '')}`) {
        // 指南里有没有对得上的课，这个 DSH 能不能直连。都不花钱
        case 'GET /courses': {
          const locale = Locale.catch('zh').parse(url.searchParams.get('locale'))
          const words = (url.searchParams.get('words') ?? '').slice(0, 200)
          return json(res, 200, { ok: true, courses: coursesFor(words, locale), direct: await deepseek.ready(), ...(Words.safeParse(words).success ? { query: queryOf(words, locale) } : {}) })
        }
        case 'POST /search': {
          if (!limiter.allow('search')) return json(res, 429, { ok: false, error: { code: 'rate-limited' } })
          const wanted = Search.safeParse(await bodyOf(req))
          if (!wanted.success) return json(res, 400, { ok: false, error: { code: 'invalid-input' } })
          const query = queryOf(wanted.data.words, wanted.data.locale)
          const hits = await search(query)
          const { no: round } = kept.get(query) ?? { no: 0 }
          // 有正文的在前：没正文的多半也读不出来
          const order = hits.map((hit, at) => ({ hit, at })).sort((a, b) => Number(b.hit.text.length >= THIN) - Number(a.hit.text.length >= THIN))
          return json(res, 200, { ok: true, hits: order.slice(0, SHOWN).map(({ hit: { title, url: link, about, date }, at }) => ({ id: `${round}-${at}`, title: title.slice(0, 160), url: link, about: about.replace(/\s+/g, ' ').slice(0, ABOUT), ...(date ? { date: date.slice(0, 10) } : {}) })) })
        }
        case 'POST /add': {
          if (!limiter.allow('add')) return json(res, 429, { ok: false, error: { code: 'rate-limited' } })
          const wanted = Add.safeParse(await bodyOf(req))
          if (!wanted.success) return json(res, 400, { ok: false, error: { code: 'invalid-input' } })
          return json(res, 200, { ok: true, book: await books.adopt(webBook(await siteOf(wanted.data, gone.signal))) })
        }
        default: return json(res, 404, { ok: false, error: { code: 'not-found' } })
      }
    } catch (error) {
      if (res.writableEnded || gone.signal.aborted) return
      const known = error instanceof SiteError || error instanceof DeepSeekError || error instanceof BookError
      json(res, known ? 422 : 500, { ok: false, error: { code: known ? (error instanceof DeepSeekError ? `ds-${error.code}` : error.code) : 'failed' } })
    }
  })
}
export const registerWebHttp = (server: WebServerLike, deps: Deps): (() => void) => server.register({ kind: 'prefix', path: WEB_PREFIX, auth: 'required', handler: createWebHandler(deps) })
