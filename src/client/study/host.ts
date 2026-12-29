/**
 * 用宿主的公开服务新建、打开对话。
 *
 * 课的对话由「学习」自己拿着（rc.5 `sessions.retain`，宿主右侧栏的附属对话也这么做），
 * 宿主主区里开着哪个对话、写了一半的话，都跟这里无关，来回都不用换。
 */
import type { Context } from '@deepseek-ai/cordis'

import type { HostSessionSummary, HostUiSessionService } from '../host-types.js'
import { ApiError, post } from '../request.js'
import { NoWorkspaceError } from './state.js'
import type { StudyHost } from './state.js'

interface Snapshot<T> { getSnapshot(): T; subscribe(listener: () => void): () => void }
export interface HostWorkspaces {
  readonly list: Snapshot<{ readonly phase?: string; readonly items: readonly { readonly workspaceId: string; readonly sessionIds: readonly string[] }[]; readonly archivedSessionIds: readonly string[] }>
}
export interface SessionHold { readonly sessionId: string; readonly binding: unknown; release(): void }
export interface HostSessions {
  readonly list: Snapshot<{ readonly phase?: string; readonly byId: Readonly<Record<string, HostSessionSummary | undefined>> }>
  /** 不指明现成的空白对话，宿主就一定新建一个（rc.5 `ISessions.create`）。 */
  create?(options: { readonly workspaceId: string }): Promise<string>
  /** 拿住一个对话并把它连上，不改宿主正开着的那个。用完 `release`。 */
  retain?(sessionId: string, options: { readonly source: string; readonly facets: { readonly conversation: true } }): SessionHold
  binding?(sessionId: string): unknown
  /** 重新读一遍对话列表。 */
  refresh?(): Promise<unknown>
}

// 这两个服务没有公开的浏览器端类型；`sessions` 在宿主端还有一个同名但不同的服务，所以不写进全局类型
const sessionList = (ctx: Context): HostSessions['list'] | undefined => (ctx.get('sessions') as unknown as HostSessions | undefined)?.list
const workspaceList = (ctx: Context): HostWorkspaces['list'] | undefined => (ctx.get('workspaces' as never) as HostWorkspaces | undefined)?.list

/** 全新安装时，宿主要先建好默认工作区，比页面出现晚一点。 */
const READY_LIMIT_MS = 4000

/** 「学习」自己开着的那段对话，跟宿主的当前对话是两回事。 */
export interface StudyWindow extends Snapshot<{ readonly key: string | undefined }> {
  /** 交给 `SessionProvider`。对话已经不在了就没有。 */
  hold(): SessionHold | undefined
}

export function createStudyHost(ctx: Context, showPanel: () => void): StudyHost & { readonly window: StudyWindow; close(): void } {
  const sessions = (): HostSessions | undefined => ctx.get('sessions') as unknown as HostSessions | undefined
  const listeners = new Set<() => void>()
  let held: SessionHold | undefined
  let own: { readonly key: string | undefined } = { key: undefined }
  const window: StudyWindow = {
    getSnapshot: () => own,
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    hold: () => (held && sessions()?.binding?.(held.sessionId) === held.binding ? held : undefined),
  }
  const hold = (sessionId: string): void => {
    const next = sessions()?.retain?.(sessionId, { source: 'diagnosticTutor', facets: { conversation: true } })
    if (!next) throw new Error('this host cannot open a conversation here')
    held?.release()
    held = next
    own = { key: sessionId }
    for (const listener of [...listeners]) listener()
  }
  /** 宿主端建的对话，通知比回话晚到一步；列表里还没有就切过去，宿主会报错（rc.5 `sessions.retain`）。 */
  const listed = (sessionId: string): Promise<void> => new Promise((resolve, reject) => {
    const list = sessionList(ctx)
    const here = (): boolean => list?.getSnapshot().byId[sessionId] !== undefined
    if (!list || here()) return resolve()
    const stop = list.subscribe(() => { if (here()) { clearTimeout(timer); stop(); resolve() } })
    const timer = setTimeout(() => { stop(); reject(new Error('the new conversation never showed up')) }, READY_LIMIT_MS)
  })
  const hostSession = (): string | undefined =>
    (ctx.get('uiSession') as HostUiSessionService | undefined)?.adapter?.current.getSnapshot().key || undefined
  return {
    window,
    close: () => { held?.release(); held = undefined; own = { key: undefined } },
    currentSession: () => own.key,
    showPanel,
    isBlank: (sessionId) => sessionList(ctx)?.getSnapshot().byId[sessionId]?.blank === true,
    canOpen: openableSessions(ctx).has,
    openSession: (sessionId) => { if (own.key !== sessionId || !window.hold()) hold(sessionId) },
    ready: () => new Promise((resolve) => {
      const lists = [workspaceList(ctx), sessionList(ctx)]
      const finish = (): void => { clearTimeout(timer); for (const stop of stops) stop?.(); resolve() }
      const look = (): void => {
        if (lists.every((list) => list?.getSnapshot().phase === 'ready') && workspaceList(ctx)?.getSnapshot().items.length) finish()
      }
      const timer = setTimeout(finish, READY_LIMIT_MS)
      const stops = lists.map((list) => list?.subscribe(look))
      look()
    }),
    newSession: async () => {
      const items = workspaceList(ctx)?.getSnapshot().items ?? []
      const current = hostSession()
      const workspace = items.find(({ sessionIds }) => current !== undefined && sessionIds.includes(current)) ?? items[0]
      if (!workspace) throw new NoWorkspaceError('open a workspace first')
      // 课有自己的对话，左栏里不出现。这一版宿主给不了，才退回到新建一个普通对话。选的模型用不了时不退，那样会悄悄换成 DSH 的
      const own = await post<{ sessionId?: string }>('/room', { workspaceId: workspace.workspaceId }, 'study').catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'model-gone') throw error
        return undefined
      })
      if (own?.sessionId) { await listed(own.sessionId); return own.sessionId }
      // 宿主自己的「新对话」（`openWorkspace`）会先找现成的空白对话来用，所以直接建
      const service = sessions()
      if (!service?.create) throw new Error('this host cannot create a conversation')
      return service.create({ workspaceId: workspace.workspaceId })
    },
  }
}

/** 对话已经归档或删除的主题打不开，主页不列。对话列表还没读到时先当都在。 */
export function openableSessions(ctx: Context): Snapshot<string> & { has(sessionId: string): boolean } {
  const has = (sessionId: string): boolean => {
    const sessions = sessionList(ctx)?.getSnapshot()
    if (sessions?.phase !== 'ready') return true
    return sessions.byId[sessionId] !== undefined && workspaceList(ctx)?.getSnapshot().archivedSessionIds.includes(sessionId) !== true
  }
  return {
    has,
    subscribe: (listener) => {
      const stops = [sessionList(ctx)?.subscribe(listener), workspaceList(ctx)?.subscribe(listener)]
      return () => { for (const stop of stops) stop?.() }
    },
    // 只在对话增减、归档时变化，免得别的对话一动主页就重画
    getSnapshot: () => {
      const sessions = sessionList(ctx)?.getSnapshot()
      return `${sessions?.phase ?? ''}|${Object.keys(sessions?.byId ?? {}).length}|${workspaceList(ctx)?.getSnapshot().archivedSessionIds.length ?? 0}`
    },
  }
}

const RELIST_TIMES = 3
const RELIST_WAIT_MS = 1500

/**
 * 插件更新时，旧插件建的对话会被宿主从列表里撤掉（`api-session/removed`），对话和课其实都还在，主页却当它没了。
 * 有课找不到对话，就请宿主把列表重读一遍。读过几次还没有的才算真没了，不再问。
 */
export function relistLost(ctx: Context, study: { ids(): readonly string[]; watch(listener: () => void): () => void }): () => void {
  const gone = new Set<string>()
  let tries = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const look = (): void => {
    const list = sessionList(ctx)?.getSnapshot()
    if (timer || list?.phase !== 'ready') return
    const lost = study.ids().filter((id) => !list.byId[id] && !gone.has(id))
    if (lost.length === 0) { tries = 0; return }
    if (tries === RELIST_TIMES) { for (const id of lost) gone.add(id); tries = 0; return }
    timer = setTimeout(() => {
      tries += 1
      const again = (): void => { if (timer) { timer = undefined; look() } }
      Promise.resolve((ctx.get('sessions') as unknown as HostSessions | undefined)?.refresh?.()).then(again, again)
    }, tries === 0 ? 0 : RELIST_WAIT_MS)
  }
  const stops = [study.watch(look), sessionList(ctx)?.subscribe(look)]
  look()
  return () => { for (const stop of stops) stop?.(); clearTimeout(timer); timer = undefined }
}
