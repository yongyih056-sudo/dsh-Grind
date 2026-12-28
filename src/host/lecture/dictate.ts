/**
 * 「换你来讲」时把学习者说的话转成字。学习者点了「开口讲」才会用到。
 *
 * - 宿主开着自带的「语音输入」就用它：能在本机转就在本机转，声音不出这台电脑。
 * - 没开的，用 DeepSeek 的语音识别（https://api-docs.deepseek.com/zh-cn/guides/asr），按时长从学习者的余额里扣。
 * - 走哪条路界面会先说清楚。选了本机的，绝不悄悄改成发到网上。
 * - 声音只在内存里过一下，不写进文件和日志。账号的办法和配音一样，见 `speech.ts`。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'

import type { WebServerLike } from '../http.js'
import { RateLimiter } from '../limits.js'
import { guarded } from '../trust-fence.js'
import { hostKeys } from './speech.js'
import type { Keys } from './speech.js'

export const HEAR_PREFIX = '/diagnostic-tutor/hear'
const ENDPOINT = 'https://api.deepseek.com/v1/tools/asr'
const TIMEOUT_MS = 60_000
/** 16 千赫、单声道、16 位，两分钟。 */
const RATE = 16_000
const MAX_SECONDS = 120
export const MAX_AUDIO = 44 + RATE * 2 * MAX_SECONDS

/** `local`：就在这台电脑上转。`cloud`：发给 DeepSeek 转，要花钱。 */
export type HearWay = 'local' | 'cloud'
/** 一条路都没有时，差的是什么：没有账号，或者选了本机、但模型还没准备好。 */
export type HearLack = 'no-account' | 'unprepared'
export type HearProblem = 'no-account' | 'no-balance' | 'busy' | 'bad-audio' | 'failed'
export class HearError extends Error {
  constructor(readonly code: HearProblem) { super(code) }
}

/** 宿主的语音转字服务里，这里用得到的那一小块。它是选装的，可能没有。 */
interface Provider { readonly id: string; readonly location: 'host-local' | 'cloud'; readonly languages: readonly string[]; readonly preparation: { readonly phase: string } }
export interface SpeechToText {
  snapshot(): { readonly providers: readonly Provider[]; readonly selection: { readonly mode: 'auto' | 'explicit'; readonly providerId: string } }
  resolve(request: { readonly audio: Uint8Array; readonly providerId: string; readonly language: string }): unknown
  transcribe(spec: unknown, signal: AbortSignal): Promise<{ readonly text: string }>
}
const READY = new Set(['ready', 'standby', 'waking'])
const TROUBLE: Record<string, HearProblem> = { 'sign-in-required': 'no-account', 'api-key-invalid': 'no-account', 'quota-exceeded': 'no-balance', 'rate-limited': 'busy', 'service-unavailable': 'busy', timeout: 'busy', 'invalid-audio': 'bad-audio' }
const STATUS: Record<number, HearProblem> = { 400: 'bad-audio', 401: 'no-account', 402: 'no-balance', 413: 'bad-audio', 429: 'busy', 503: 'busy', 504: 'busy' }
const wayOf = ({ location }: Provider): HearWay => (location === 'host-local' ? 'local' : 'cloud')

export class Dictation {
  constructor(private readonly keys: Keys, private readonly service: () => SpeechToText | undefined, private readonly send: typeof fetch = fetch) {}

  /** 现在能走哪几条路，最合适的排前面。 */
  async ways(): Promise<{ readonly ways: readonly HearWay[]; readonly lack?: HearLack }> {
    const { providers, only } = this.#own()
    const own = providers.map(wayOf)
    // 学习者在宿主里点名要本机转，就只认本机的
    const direct = only !== 'local' && !own.includes('cloud') && (await this.keys.ready().catch(() => false))
    const ways = [...new Set<HearWay>([...own, ...(direct ? ['cloud' as const] : [])])]
    // 本机的不花钱、不上传，排前面；宿主里点名要云端的，云端排前面
    ways.sort((a, b) => Number(b === (only ?? 'local')) - Number(a === (only ?? 'local')))
    return ways.length > 0 ? { ways } : { ways, lack: only === 'local' ? 'unprepared' : 'no-account' }
  }

  /** 转一段。界面说了走哪条路，就只走那一条。 */
  async text(audio: Buffer, way: HearWay, language: string): Promise<string> {
    if (!isSpeechWav(audio)) throw new HearError('bad-audio')
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    const service = this.service()
    const own = this.#own().providers.find((one) => wayOf(one) === way)
    if (service && own) {
      try {
        const spec = service.resolve({ audio, providerId: own.id, language: own.languages.includes(language) ? language : 'auto' })
        return (await service.transcribe(spec, signal)).text.trim()
      } catch (error) { throw new HearError(TROUBLE[String((error as { code?: unknown } | null)?.code)] ?? 'failed') }
    }
    if (way === 'local') throw new HearError('failed')
    return this.#ask(audio, signal)
  }

  /** 宿主自带的、现在就能用的几条路。`only`：学习者在宿主里点名要的那一种。 */
  #own(): { readonly providers: readonly Provider[]; readonly only?: HearWay } {
    try {
      const shot = this.service()?.snapshot()
      if (!shot) return { providers: [] }
      const { providers, selection: { mode, providerId } } = shot
      const chosen = mode === 'explicit' ? providers.find(({ id }) => id === providerId) : undefined
      const ready = providers.filter(({ preparation }) => READY.has(preparation.phase))
      if (!chosen) return { providers: ready }
      const only = wayOf(chosen)
      return { providers: only === 'local' ? ready.filter((one) => one.id === chosen.id) : [...ready.filter((one) => one.id === chosen.id), ...ready.filter((one) => one.id !== chosen.id)], only }
    } catch { return { providers: [] } }
  }

  async #ask(audio: Buffer, signal: AbortSignal): Promise<string> {
    const key = await this.keys.key()
    if (!key) throw new HearError('no-account')
    try {
      const form = new FormData()
      form.append('file', new Blob([new Uint8Array(audio)], { type: 'audio/wav' }), 'speech.wav')
      const reply = await this.send(ENDPOINT, { method: 'POST', redirect: 'error', signal, headers: { authorization: `Bearer ${key}` }, body: form })
      if (!reply.ok) throw new HearError(STATUS[reply.status] ?? 'failed')
      const { text } = (await reply.json()) as { text?: unknown }
      if (typeof text !== 'string') throw new HearError('failed')
      return text.trim()
    } catch (error) {
      // 原来的错误里可能带着请求头，不往外传
      throw error instanceof HearError ? error : new HearError('failed')
    }
  }
}

/** 只收界面录出来的那一种：16 千赫、单声道、16 位的 WAV，不超过两分钟。 */
export function isSpeechWav(wav: Buffer): boolean {
  return wav.length > 44 && wav.length <= MAX_AUDIO && wav.length % 2 === 0
    && wav.toString('latin1', 0, 4) === 'RIFF' && wav.toString('latin1', 8, 16) === 'WAVEfmt ' && wav.toString('latin1', 36, 40) === 'data'
    && wav.readUInt16LE(20) === 1 && wav.readUInt16LE(22) === 1 && wav.readUInt32LE(24) === RATE && wav.readUInt16LE(34) === 16 && wav.readUInt32LE(40) === wav.length - 44
}

async function readAudio(req: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_AUDIO) return undefined
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export function createHearHandler(dictation: Dictation): ReturnType<typeof guarded> {
  const json = (res: ServerResponse, status: number, body: unknown): void => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)) }
  const limiter = new RateLimiter(60, 60_000)
  return guarded(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const route = `${req.method ?? 'GET'} ${url.pathname.replace(HEAR_PREFIX, '')}`
    if (route === 'GET /state') return json(res, 200, { ok: true, ...(await dictation.ways()) })
    if (route !== 'POST /text') return json(res, 404, { ok: false, error: { code: 'not-found' } })
    if (!limiter.allow('text')) return json(res, 429, { ok: false, error: { code: 'rate-limited' } })
    const way = url.searchParams.get('way')
    const audio = way === 'local' || way === 'cloud' ? await readAudio(req) : undefined
    if (!audio) return json(res, 400, { ok: false, error: { code: 'bad-audio' } })
    try { json(res, 200, { ok: true, text: await dictation.text(audio, way as HearWay, url.searchParams.get('lang') === 'en' ? 'en' : 'zh') }) } catch (error) {
      json(res, 502, { ok: false, error: { code: error instanceof HearError ? error.code : 'failed' } })
    }
  })
}
export const registerHearHttp = (ctx: Context, server: WebServerLike): (() => void) =>
  server.register({ kind: 'prefix', path: HEAR_PREFIX, auth: 'required', handler: createHearHandler(new Dictation(hostKeys(ctx), () => (ctx.get as (name: string) => unknown)('speechToText') as SpeechToText | undefined)) })
