/**
 * 看有没有新版、点一下就更新：只问自己的仓库（yongyih056-sudo/dsh-Grind）的 main，不连 npm、不连别的源。
 *
 * - 从仓库装的（`github:yongyih056-sudo/dsh-Grind#<提交>`）：走 DSH 的 `updateBundle`，按新提交换。
 * - 用安装包（`.tgz`）装的：DSH 不管升级，先移除再按新提交的 GitHub 地址装；装不上就照原来的来源装回去。
 * - 更新时这个插件会被停掉再起来，进度放在 `globalThis` 上，新起来的那一份才接得着。
 */
import { readFileSync } from 'node:fs'
import type { Context } from '@deepseek-ai/cordis'
import type { UpdatePhase, UpdateView } from '../model/update.js'

const NAME = '@yongyih056/dsh-grind'
const REPO = 'yongyih056-sudo/dsh-Grind'
const FRESH_MS = 6 * 3600_000
/** 没问到就早点再问，但别每次开主页都问。 */
const RETRY_MS = 10 * 60_000

interface Result { readonly application?: string }
interface Bundle { readonly name: string; readonly installed?: boolean; readonly enabled?: boolean; readonly source?: string; readonly removable?: boolean; readonly update?: string }
export interface PluginManager {
  listBundles(options: { readonly names: readonly string[] }): Promise<readonly Bundle[]>
  updateBundle?(name: string, version: string, options: { readonly spec?: string }): Promise<{ readonly result: Result; readonly restore?: Result }>
  removeBundle(name: string): Promise<Result>
  installBundle(spec: string, options: { readonly enabled?: boolean; readonly saveExact?: boolean }): Promise<Result>
}
interface Shared { phase: UpdatePhase; latest?: string; askedAt?: number }
interface Target { readonly version: string; readonly spec: string }

const shared = ((globalThis as Record<symbol, unknown>)[Symbol.for('yongyih056.dsh-grind.update')] ??= { phase: 'idle' }) as Shared
const ownVersion = (): string => (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version

/** 只比正式版的三个数。 */
export function newer(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.split('-')[0]!.split('.').map(Number))
  for (const i of [0, 1, 2]) if (x![i] !== y![i]) return (x![i] ?? 0) > (y![i] ?? 0)
  return false
}

/** 这个提交里 package.json 的版本号：先走 api.github.com（国内直连通常能通），不行再看 raw。 */
async function versionAt(sha: string): Promise<string> {
  const sources: (() => Promise<Response>)[] = [
    () => fetch(`https://api.github.com/repos/${REPO}/contents/package.json?ref=${sha}`, { signal: AbortSignal.timeout(5000), headers: { accept: 'application/vnd.github.raw+json' } }),
    () => fetch(`https://raw.githubusercontent.com/${REPO}/${sha}/package.json`, { signal: AbortSignal.timeout(5000) }),
  ]
  for (const get of sources) {
    try {
      const reply = await get()
      if (!reply.ok) continue
      const { version } = await reply.json() as { version?: unknown }
      if (typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version)) return version
    } catch { /* 换下一个 */ }
  }
  throw new Error('no version')
}

/** 问自己的仓库：main 最新提交，和那个提交里 package.json 的版本号。连不上就抛错（当没有新版）。 */
async function askLatest(): Promise<Target> {
  const head = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, { signal: AbortSignal.timeout(5000), headers: { accept: 'application/vnd.github+json' } })
  if (!head.ok) throw new Error('no commit')
  const { sha } = await head.json() as { sha?: unknown }
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha)) throw new Error('no commit')
  return { version: await versionAt(sha), spec: `github:${REPO}#${sha}` }
}

const worked = (result: Result): boolean => result.application === 'applied' || result.application === 'restart-required'
const attempt = (task: () => Promise<Result>): Promise<Result> => Promise.resolve().then(task).catch(() => ({ application: 'failed' }))

export interface Updates { view(): Promise<UpdateView>; start(): Promise<UpdateView> }

export function createUpdates(manager: () => PluginManager | undefined, warn: (message: string) => void, { current = ownVersion(), ask = askLatest, state = shared } = {}): Updates {
  const getHost = (): PluginManager | undefined => { try { return manager() } catch { return undefined } }
  const bundle = async (host: PluginManager | undefined): Promise<Bundle | undefined> => {
    try { return (await host?.listBundles({ names: [NAME] }))?.find(({ name, installed }) => name === NAME && installed) } catch { return undefined }
  }
  /** 开发时用 `link:` 接进来的不动。 */
  const able = (found: Bundle | undefined, host: PluginManager | undefined): found is Bundle => {
    if (!found || !host || found.source?.startsWith('link:')) return false
    if (found.update === 'git' && typeof host.updateBundle === 'function') return true
    return found.removable === true && !!found.source && typeof host.removeBundle === 'function' && typeof host.installBundle === 'function'
  }
  const look = async (): Promise<UpdateView> => {
    const host = getHost()
    const found = await bundle(host)
    const latest = state.latest !== undefined && newer(state.latest, current) ? state.latest : null
    return { current, latest, phase: state.phase, able: able(found, host) }
  }
  const run = async (host: PluginManager, found: Bundle, target: Target): Promise<UpdatePhase> => {
    if (found.update === 'git' && host.updateBundle) {
      const { result, restore } = await host.updateBundle(NAME, target.version, { spec: target.spec })
      if (worked(result)) return result.application === 'applied' ? 'idle' : 'restart'
      return restore && !worked(restore) ? 'gone' : 'failed'
    }
    const enabled = found.enabled !== false
    // 运行中不能移除的 DSH 会直接盖上去装
    const removed = worked(await attempt(() => host.removeBundle(NAME)))
    const result = await attempt(() => host.installBundle(target.spec, { enabled, saveExact: true }))
    if (worked(result)) return result.application === 'applied' ? 'idle' : 'restart'
    if (!removed) return 'failed'
    if (worked(await attempt(() => host.installBundle(found.source!, { enabled })))) return 'failed'
    return 'gone'
  }
  return {
    async view() {
      if (state.phase !== 'running' && Date.now() - (state.askedAt ?? 0) > (state.latest ? FRESH_MS : RETRY_MS)) {
        state.askedAt = Date.now()
        try { state.latest = (await ask()).version } catch { /* 没网就当没有新版 */ }
      }
      return look()
    },
    async start() {
      const host = getHost()
      const found = await bundle(host)
      if (state.phase === 'running' || state.phase === 'restart' || !host || !able(found, host)) return look()
      state.phase = 'running'
      let target: Target
      try { target = await ask() } catch { state.phase = 'failed'; return look() }
      const shown = state.latest
      state.latest = target.version
      state.askedAt = Date.now()
      if ((shown !== undefined && shown !== target.version) || !newer(target.version, current)) { state.phase = 'idle'; return look() }
      // 不等它：这个插件自己会先被停掉，等不到回话
      void run(host, found, target)
        .catch((): UpdatePhase => { warn('[diagnostic-tutor] plugin manager could not finish the update'); return 'failed' })
        .then((phase) => { state.phase = phase })
      return look()
    },
  }
}

export const hostUpdates = (ctx: Context): Updates =>
  createUpdates(() => (ctx.get as (name: string) => unknown)('pluginManager') as PluginManager | undefined, (message) => ctx.logger.warn(message))
