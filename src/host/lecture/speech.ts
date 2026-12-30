/**
 * 用 DeepSeek 的语音合成念一句话（https://api-docs.deepseek.com/zh-cn/guides/tts）。
 *
 * - 只有学习者自己选了 DeepSeek 的声音才会用到，按字数从他的余额里扣。默认用电脑自带的语音。
 * - 账号向宿主要（和宿主自带的联网搜索同一个办法），只发给 DeepSeek 自己的地址，不写进文件、日志和回复。
 * - 念过的存在系统的临时文件夹里，马上重听不用再合成。放多了就先丢最早的。
 * - 断了一下的，隔半秒自己再要一次。每次断都在同一个文件夹的 `trouble.log` 里记一行：什么时候、对方回了什么。不记念的是什么，也不记密钥。
 * - 另有一组免费的 edge-tts 音色（联网，微软 Edge 朗读，MP3）：本机起 python 子进程合成，不走 DeepSeek 的余额；
 *   桥接脚本随插件发布，在 `lib/host/lecture/` 下（源码在 `src/host/lecture/bridge/`）。
 */
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import { z } from 'zod'

import { CLOUD_VOICES } from '../../model/lecture/timing.js'
import type { WebServerLike } from '../http.js'
import { guarded } from '../trust-fence.js'

export const VOICE_PREFIX = '/diagnostic-tutor/voice'
/** edge-tts 的免费在线音色（微软 Edge 朗读）。不走 DeepSeek 余额，本地起 python 子进程合成 MP3。 */
export const EDGE_VOICES = {
  'edge:xiaoxiao': 'zh-CN-XiaoxiaoNeural',
  'edge:xiaoyi': 'zh-CN-XiaoyiNeural',
  'edge:yunyang': 'zh-CN-YunyangNeural',
  'edge:yunxi': 'zh-CN-YunxiNeural',
} as const
/** NeuTTS Mini 1 的本地离线音色（本机 python + neutts 包），输出 WAV，不联网。 */
export const NEUTTS_VOICES = {
  'neutts:mei': 'mei',
  'neutts:wei': 'wei',
  'neutts:hao': 'hao',
} as const
/** MOSS-TTS-Nano 的本地离线音色（常驻服务 127.0.0.1:18765，48kHz 立体声 WAV）。 */
export const MOSS_VOICES = {
  'moss:xiaoyu': 'Xiaoyu',
  'moss:yuewen': 'Yuewen',
  'moss:lingyu': 'Lingyu',
} as const
/** Qwen3-TTS 0.6B CustomVoice 的本地离线音色（常驻服务 127.0.0.1:18766，24kHz WAV，纯 CPU）。 */
export const QWEN3_VOICES = {
  'qwen3:vivian': 'Vivian',
  'qwen3:serena': 'Serena',
  'qwen3:unclefu': 'UncleFu',
  'qwen3:ryan': 'Ryan',
  'qwen3:aiden': 'Aiden',
  'qwen3:onoanna': 'OnoAnna',
  'qwen3:sohee': 'Sohee',
  'qwen3:eric': 'Eric',
  'qwen3:dylan': 'Dylan',
} as const
const ALL_VOICES = [
  ...CLOUD_VOICES, ...Object.keys(EDGE_VOICES), ...Object.keys(NEUTTS_VOICES), ...Object.keys(MOSS_VOICES), ...Object.keys(QWEN3_VOICES),
] as [string, ...string[]]
const HERE = dirname(fileURLToPath(import.meta.url))
const EDGE_BRIDGE = join(HERE, 'edge-tts-bridge.py')
const NEUTTS_BRIDGE = join(HERE, 'neutts-bridge.py')
const EDGE_TIMEOUT_MS = 25_000
const NEUTTS_TIMEOUT_MS = 60_000
const MOSS_URL = 'http://127.0.0.1:18765/synth'
const MOSS_PYTHON = process.env.DSH_MOSS_PYTHON || 'D:\tts\moss-venv\Scripts\python.exe'
const MOSS_SERVER = process.env.DSH_MOSS_SERVER || 'D:\tts\moss-server.py'
const MOSS_TIMEOUT_MS = 120_000
const QWEN3_URL = 'http://127.0.0.1:18766/synth'
const QWEN3_PYTHON = process.env.DSH_QWEN3_PYTHON || 'D:\tts\qwen3tts-venv\Scripts\python.exe'
const QWEN3_SERVER = process.env.DSH_QWEN3_SERVER || 'D:\tts\qwen3tts\qwen3-server.py'
const QWEN3_TIMEOUT_MS = 180_000
const QWEN3_START_MS = 20_000
/**
 * 跑桥的 python：DSH_TTS_PYTHON 优先，其次是这台机器上装好的那个（不在别的机器上就跳过），
 * 最后找 PATH 上的 python / python3 / py。换台机器也能用。
 */
const PYTHONS: readonly string[] = [
  ...(process.env.DSH_TTS_PYTHON ? [process.env.DSH_TTS_PYTHON] : []),
  'C:\\Users\\Obz\\.aside\\runtime\\python\\runtime\\python.exe',
  'python', 'python3', 'py',
]

function probe(cmd: string): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (ok: boolean): void => { if (!settled) { settled = true; resolve(ok) } }
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(cmd, ['-c', 'import edge_tts'], { stdio: 'ignore', windowsHide: true })
    } catch {
      finish(false)
      return
    }
    const timer = setTimeout(() => { child.kill(); finish(false) }, 5000)
    child.on('error', () => { clearTimeout(timer); finish(false) })
    child.on('close', (code) => { clearTimeout(timer); finish(code === 0) })
  })
}
let found: string | undefined
let probing: Promise<string | undefined> | undefined
/** 找第一个装了 edge_tts 的解释器；找到了记住。都没找到时下一次再找，装上以后不用重启。 */
const python = (): Promise<string | undefined> => (found ? Promise.resolve(found) : (probing ??= (async () => {
  for (const cmd of PYTHONS) if (await probe(cmd)) { found = cmd; return cmd }
  return undefined
})().finally(() => { probing = undefined })))

/** 起 python 桥，stdin 送文本，stdout 收音频字节。 */
function runBridge(cmd: string, args: readonly string[], text: string, timeoutMs: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(cmd, [...args], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    } catch {
      reject(new SpeechError('failed'))
      return
    }
    const out: Buffer[] = []
    let settled = false
    const timer = setTimeout(() => { if (settled) return; settled = true; child.kill(); reject(new SpeechError('busy')) }, timeoutMs)
    child.stdout?.on('data', (chunk: Buffer) => out.push(chunk))
    child.stderr?.on('data', () => undefined)
    child.on('error', () => { if (settled) return; settled = true; clearTimeout(timer); reject(new SpeechError('failed')) })
    child.on('close', (code) => { if (settled) return; settled = true; clearTimeout(timer); if (code === 0 && out.length) resolve(Buffer.concat(out)); else reject(new SpeechError('failed')) })
    child.stdin?.on('error', () => undefined)
    child.stdin?.end(Buffer.from(text, 'utf8'))
  })
}
const edgeSpeak = async (text: string, voice: string): Promise<Buffer> => {
  const cmd = await python()
  if (!cmd) throw new SpeechError('failed')
  return runBridge(cmd, [EDGE_BRIDGE, EDGE_VOICES[voice as keyof typeof EDGE_VOICES] ?? voice], text, EDGE_TIMEOUT_MS)
}
const neuttsSpeak = async (text: string, voice: string): Promise<Buffer> => {
  const cmd = await python()
  if (!cmd) throw new SpeechError('failed')
  return runBridge(cmd, [NEUTTS_BRIDGE, NEUTTS_VOICES[voice as keyof typeof NEUTTS_VOICES] ?? voice, 'zh'], text, NEUTTS_TIMEOUT_MS)
}
/** 调本地常驻 TTS 服务；服务没起就拉起来再试一次。`name` 用于错误信息。 */
async function localSpeak(text: string, voice: string, url: string, pythonCmd: string, server: string, timeoutMs: number, startMs: number, name: string): Promise<Buffer> {
  const body = JSON.stringify({ text, voice })
  const call = async (): Promise<Buffer> => {
    const reply = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(timeoutMs) })
    if (!reply.ok) throw new Error(`${name} http ${reply.status}`)
    const buf = Buffer.from(await reply.arrayBuffer())
    if (!buf.length) throw new Error(`${name} empty`)
    return buf
  }
  try {
    return await call()
  } catch {
    try {
      const child = spawn(pythonCmd, [server], { detached: true, stdio: 'ignore', windowsHide: true })
      child.on('error', () => undefined)
      child.unref()
    } catch { /* ignore */ }
    await new Promise((resolve) => setTimeout(resolve, startMs))
    try {
      return await call()
    } catch {
      throw new SpeechError('failed')
    }
  }
}
const mossSpeak = (text: string, voice: string): Promise<Buffer> =>
  localSpeak(text, MOSS_VOICES[voice as keyof typeof MOSS_VOICES] ?? voice, MOSS_URL, MOSS_PYTHON, MOSS_SERVER, MOSS_TIMEOUT_MS, 14_000, 'moss')
const qwen3Speak = (text: string, voice: string): Promise<Buffer> =>
  localSpeak(text, QWEN3_VOICES[voice as keyof typeof QWEN3_VOICES] ?? voice, QWEN3_URL, QWEN3_PYTHON, QWEN3_SERVER, QWEN3_TIMEOUT_MS, QWEN3_START_MS, 'qwen3')

const ENDPOINT = 'https://api.deepseek.com/v1/tools/tts'
const KEY_NAME = 'DEEPSEEK_API_KEY'
const TIMEOUT_MS = 30_000
const KEEP_BYTES = 300 * 1024 * 1024
const AGAIN_MS = 500
const LOG = 'trouble.log'
const LOG_LINES = 200
const Speak = z.object({ text: z.string().trim().min(1).max(1000), voice: z.enum(ALL_VOICES) })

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
const serviceOf = <T>(ctx: Context, name: string): T | undefined => (ctx.get as (name: string) => unknown)(name) as T | undefined
/** 只认填好的 API Key。配音用这个：它不收账号登录的令牌，带过去只会回 401。 */
export function apiKey(ctx: Context): Keys {
  return {
    ready: async () => (await serviceOf<Credentials>(ctx, 'credentials')?.describe(KEY_NAME))?.configured === true,
    key: async () => (await serviceOf<Credentials>(ctx, 'credentials')?.resolve(KEY_NAME))?.value,
  }
}
/** 没填 API Key 的，用在 DSH 里登录的账号。语音识别用这个。 */
export function hostKeys(ctx: Context): Keys {
  const own = apiKey(ctx)
  const token = async (): Promise<string | undefined> => serviceOf<Account>(ctx, 'deepseekAccount')?.resolveToken(ENDPOINT)
  return { ready: async () => (await own.ready()) || (await token()) !== undefined, key: async () => (await own.key()) ?? token() }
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
  #noting: Promise<void> = Promise.resolve()

  constructor(readonly keys: Keys, private readonly send: typeof fetch = fetch, private readonly dir = join(tmpdir(), 'dsh-diagnostic-tutor-voice'), private readonly againMs = AGAIN_MS) {}

  speak(text: string, voice: string): Promise<Buffer> {
    const name = createHash('sha256').update(`${voice}\n${text}`).digest('hex').slice(0, 40)
    const running = this.#pending.get(name)
    if (running) return running
    const ext = Object.hasOwn(EDGE_VOICES, voice) ? 'mp3' : 'wav'
    const work = this.#load(join(this.dir, `${name}.${ext}`), text, voice).finally(() => this.#pending.delete(name))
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
    if (Object.hasOwn(EDGE_VOICES, voice)) return edgeSpeak(text, voice)
    if (Object.hasOwn(NEUTTS_VOICES, voice)) return neuttsSpeak(text, voice)
    if (Object.hasOwn(MOSS_VOICES, voice)) return mossSpeak(text, voice)
    if (Object.hasOwn(QWEN3_VOICES, voice)) return qwen3Speak(text, voice)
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

  #note(line: Record<string, string | number>): Promise<void> {
    // 一次只写一条：两条同时读旧文件再各写各的，会丢行
    this.#noting = this.#noting.then(async () => {
      await mkdir(this.dir, { recursive: true, mode: 0o700 })
      const file = join(this.dir, LOG)
      const before = (await readFile(file, 'utf8').catch(() => '')).split('\n').filter(Boolean)
      await writeFile(file, `${[...before, JSON.stringify(line)].slice(-LOG_LINES).join('\n')}\n`, { mode: 0o600 })
    }).catch(() => undefined)
    return this.#noting
  }

  async #keep(file: string, wav: Buffer): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    const draft = `${file}.${randomUUID()}.part`
    await writeFile(draft, wav, { mode: 0o600 })
    await rename(draft, file)
    const files = await Promise.all((await readdir(this.dir)).filter((name) => /^[0-9a-f]{40}\.(wav|mp3)$/.test(name)).map(async (name) => { const path = join(this.dir, name); const { size, mtimeMs } = await stat(path); return { path, size, mtimeMs } }))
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
  return guarded(async (req, res) => {
    const route = `${req.method ?? 'GET'} ${new URL(req.url ?? '/', 'http://127.0.0.1').pathname.replace(VOICE_PREFIX, '')}`
    if (route === 'GET /state') return json(res, 200, { ok: true, ready: await speech.keys.ready().catch(() => false) })
    if (route !== 'POST /speak') return json(res, 404, { ok: false, error: { code: 'not-found' } })
    const parsed = Speak.safeParse(await readJson(req))
    if (!parsed.success) return json(res, 400, { ok: false, error: { code: 'invalid-input' } })
    try {
      const wav = await speech.speak(parsed.data.text, parsed.data.voice)
      res.statusCode = 200
      res.setHeader('content-type', Object.hasOwn(EDGE_VOICES, parsed.data.voice) ? 'audio/mpeg' : 'audio/wav')
      res.setHeader('content-length', String(wav.length))
      res.setHeader('cache-control', 'no-store')
      res.end(wav)
    } catch (error) {
      json(res, 502, { ok: false, error: { code: error instanceof SpeechError ? error.code : 'failed' } })
    }
  })
}
export const registerVoiceHttp = (ctx: Context, server: WebServerLike): (() => void) =>
  server.register({ kind: 'prefix', path: VOICE_PREFIX, auth: 'required', handler: createVoiceHandler(new Speech(apiKey(ctx))) })
