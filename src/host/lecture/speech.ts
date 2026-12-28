/**
 * 用 DeepSeek 的语音合成念一句话（https://api-docs.deepseek.com/zh-cn/guides/tts）。
 *
 * - 只有学习者自己选了 DeepSeek 的声音才会用到，按字数从他的余额里扣。默认用电脑自带的语音。
 * - 账号向宿主要（和宿主自带的联网搜索同一个办法），只发给 DeepSeek 自己的地址，不写进文件、日志和回复。
 * - 念过的存在系统的临时文件夹里，马上重听不用再合成。放多了就先丢最早的。
 * - 断了一下的，隔半秒自己再要一次。每次断都在同一个文件夹的 `trouble.log` 里记一行：什么时候、对方回了什么。不记念的是什么，也不记密钥。
 */
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { z } from 'zod'
import { RateLimiter } from '../limits.js'

import { CLOUD_VOICES } from '../../model/lecture/timing.js'
import type { WebServerLike } from '../http.js'
import { guarded } from '../trust-fence.js'

export const VOICE_PREFIX = '/diagnostic-tutor/voice'
const ENDPOINT = 'https://api.deepseek.com/v1/tools/tts'
const KEY_NAME = 'DEEPSEEK_API_KEY'
const TIMEOUT_MS = 30_000
const KEEP_BYTES = 300 * 1024 * 1024
const AGAIN_MS = 500
const LOG = 'trouble.log'
const LOG_LINES = 200
const Speak = z.object({ text: z.string().trim().min(1).max(1000), voice: z.enum(CLOUD_VOICES) })

/** `offline`：根本没连上。`failed`：连上了，对方出了错，或者回来的不是声音。 */
export type SpeechProblem = 'no-account' | 'no-balance' | 'busy' | 'offline' | 'failed'
const PROBLEMS: Record<number, SpeechProblem> = { 401: 'no-account', 402: 'no-balance', 429: 'busy', 503: 'busy', 504: 'busy' }
export class SpeechError extends Error {
  constructor(readonly code: SpeechProblem) { super(code) }
}

/** 宿主的账号服务里，这里用得到的那一小块。 */
interface Credentials { resolve(ref: string): Promise<{ value: string } | undefined>; describe(ref: string): Promise<{ configured: boolean }> }
interface Account { resolveToken(url: string): Promise<string | undefined> }
export interface Keys { ready(): Promise<boolean>; key(): Promise<string | undefined> }
export function hostKeys(ctx: Context): Keys {
  const service = <T>(name: string): T | undefined => (ctx.get as (name: string) => unknown)(name) as T | undefined
  const token = async (): Promise<string | undefined> => service<Account>('deepseekAccount')?.resolveToken(ENDPOINT)
  return {
    ready: async () => (await service<Credentials>('credentials')?.describe(KEY_NAME))?.configured === true || (await token()) !== undefined,
    key: async () => (await service<Credentials>('credentials')?.resolve(KEY_NAME))?.value ?? token(),
  }
}

/** 一边合成一边返回的 WAV，文件头里的长度是占位的。按实际收到的写回去，播放器才知道有多长。 */
export function fixLength(wav: Buffer): Buffer {
  const data = wav.indexOf('data', 12, 'latin1')
  if (wav.toString('latin1', 0, 4) !== 'RIFF' || data < 0 || data + 8 >= wav.length) throw new SpeechError('failed')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.writeUInt32LE(wav.length - data - 8, data + 4)
  return wav
}

/** 为什么没连上。只取系统给的错误代号：原来的话里可能带着请求头。 */
function reasonOf(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') return 'timeout'
  const code = (error as { cause?: { code?: unknown } } | undefined)?.cause?.code
  return typeof code === 'string' && /^[A-Z0-9_]{2,40}$/.test(code) ? code : 'network'
}

export class Speech {
  /** 同一句话正在合成时，后来的等同一份，不多花一份钱。 */
  readonly #pending = new Map<string, Promise<Buffer>>()

  constructor(readonly keys: Keys, private readonly send: typeof fetch = fetch, private readonly dir = join(tmpdir(), 'dsh-diagnostic-tutor-voice'), private readonly againMs = AGAIN_MS) {}

  speak(text: string, voice: string): Promise<Buffer> {
    const name = createHash('sha256').update(`${voice}\n${text}`).digest('hex').slice(0, 40)
    const running = this.#pending.get(name)
    if (running) return running
    const work = this.#load(join(this.dir, `${name}.wav`), text, voice).finally(() => this.#pending.delete(name))
    this.#pending.set(name, work)
    return work
  }

  async #load(file: string, text: string, voice: string): Promise<Buffer> {
    const kept = await readFile(file).catch(() => undefined)
    if (kept) return kept
    const wav = await this.#synthesize(text, voice)
    // 存不下来不要紧，这一次照样能念
    await this.#keep(file, wav).catch(() => undefined)
    return wav
  }

  async #synthesize(text: string, voice: string): Promise<Buffer> {
    const key = await this.keys.key()
    if (!key) throw new SpeechError('no-account')
    for (let tries = 1; ; tries += 1) {
      const from = Date.now()
      let status: number | undefined
      let why = 'not-audio'
      try {
        const reply = await this.send(ENDPOINT, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
          body: JSON.stringify({ text, voice_id: voice, format: 'wav' }),
        })
        status = reply.status
        if (reply.ok) return fixLength(Buffer.from(await reply.arrayBuffer()))
        why = `http-${status}`
      } catch (error) {
        if (!(error instanceof SpeechError)) why = reasonOf(error)
      }
      await this.#note({ at: new Date().toISOString(), why, ms: Date.now() - from, chars: text.length, tries }).catch(() => undefined)
      // 等太久的、已经开始回话又断掉的，可能已经收过钱，不再要第二次
      const again = tries === 1 && (status === undefined ? why !== 'timeout' : [500, 502, 503].includes(status))
      if (!again) throw new SpeechError(status === undefined ? (why === 'timeout' ? 'busy' : 'offline') : PROBLEMS[status] ?? 'failed')
      await new Promise((resolve) => setTimeout(resolve, this.againMs))
    }
  }

  async #note(line: Record<string, string | number>): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    const file = join(this.dir, LOG)
    const before = (await readFile(file, 'utf8').catch(() => '')).split('\n').filter(Boolean)
    await writeFile(file, `${[...before, JSON.stringify(line)].slice(-LOG_LINES).join('\n')}\n`, { mode: 0o600 })
  }

  async #keep(file: string, wav: Buffer): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    await writeFile(`${file}.part`, wav, { mode: 0o600 })
    await rename(`${file}.part`, file)
    const files = await Promise.all((await readdir(this.dir)).filter((name) => /^[0-9a-f]{40}\.wav$/.test(name)).map(async (name) => { const path = join(this.dir, name); const { size, mtimeMs } = await stat(path); return { path, size, mtimeMs } }))
    let total = files.reduce((sum, { size }) => sum + size, 0)
    for (const { path, size } of files.sort((a, b) => a.mtimeMs - b.mtimeMs)) {
      if (total <= KEEP_BYTES) break
      await rm(path, { force: true })
      total -= size
    }
  }
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let text = ''
  for await (const chunk of req as AsyncIterable<Buffer>) { text += chunk.toString('utf8'); if (text.length > 8192) return undefined }
  try { return JSON.parse(text) as unknown } catch { return undefined }
}

export function createVoiceHandler(speech: Speech): ReturnType<typeof guarded> {
  const json = (res: ServerResponse, status: number, body: unknown): void => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)) }
  const limiter = new RateLimiter(60, 60_000)
  return guarded(async (req, res) => {
    const route = `${req.method ?? 'GET'} ${new URL(req.url ?? '/', 'http://127.0.0.1').pathname.replace(VOICE_PREFIX, '')}`
    if (route === 'GET /state') return json(res, 200, { ok: true, ready: await speech.keys.ready().catch(() => false) })
    if (route !== 'POST /speak') return json(res, 404, { ok: false, error: { code: 'not-found' } })
    if (!limiter.allow('speak')) return json(res, 429, { ok: false, error: { code: 'rate-limited' } })
    const parsed = Speak.safeParse(await readJson(req))
    if (!parsed.success) return json(res, 400, { ok: false, error: { code: 'invalid-input' } })
    try {
      const wav = await speech.speak(parsed.data.text, parsed.data.voice)
      res.statusCode = 200
      res.setHeader('content-type', 'audio/wav')
      res.setHeader('content-length', String(wav.length))
      res.setHeader('cache-control', 'no-store')
      res.end(wav)
    } catch (error) {
      json(res, 502, { ok: false, error: { code: error instanceof SpeechError ? error.code : 'failed' } })
    }
  })
}
export const registerVoiceHttp = (ctx: Context, server: WebServerLike): (() => void) =>
  server.register({ kind: 'prefix', path: VOICE_PREFIX, auth: 'required', handler: createVoiceHandler(new Speech(hostKeys(ctx))) })
