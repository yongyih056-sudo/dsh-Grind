/**
 * 会话状态的共享 store（useSyncExternalStore）：白板、右侧栏镜像和对话里的卡片看同一份 `GoalView`。
 *
 * - 只存服务端算好的结果，界面绝不自己推算掌握状态或阶段。
 * - 每个会话同一时间只有一个读取在跑。写操作更新过 store，在它之前发出的读取就作废：不管成功还是失败都不发布，
 *   返回后补读一次。
 * - 要求刷新时已经有读取在跑，它可能早于刚发生的变化，所以等它返回后再读一次。
 * - 一个读取在跑期间，不管来了几次写操作和刷新，都只补读一次。
 * - 会话投影更新时刷新。仅在有订阅者时轮询（10 秒一次，只作兜底：rc.5 实跑确认投影推送能到，出题到白板显示约 34 毫秒）。
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react'

import type { GoalView } from '../model/derive.js'
import type { UseBoardProjection } from './host-types.js'
import { request } from './request.js'

const POLL_MS = 10000
/** 最后一个订阅者离开后，槽位再留这么久；期间有人回来就继续用。 */
const GRACE_MS = 30_000

export interface SessionGoalSnapshot {
  readonly view: GoalView | null
  /** 导师是不是正在跑（宿主给的运行状态）。还没读到，或宿主没给这个字段时，按在跑处理。 */
  readonly tutorRunning: boolean
  readonly loading: boolean
  readonly error: string | null
}

interface GoalResponse {
  readonly ok: true
  readonly view: GoalView | null
  readonly tutorRunning?: boolean
}

const EMPTY_SNAPSHOT: SessionGoalSnapshot = { view: null, tutorRunning: true, loading: false, error: null }

interface SessionSlot {
  snapshot: SessionGoalSnapshot
  readonly listeners: Set<() => void>
  timer: ReturnType<typeof setInterval> | null
  evict: ReturnType<typeof setTimeout> | null
  /** 有没有读取在跑，包括它后面的补读。 */
  reading: boolean
  /** 正在跑的读取已经作废：它发出以后，写操作更新过 store。 */
  outdated: boolean
  /** 正在跑的读取返回后，还要再读一次。 */
  readAgain: boolean
  /** 在等下一次发出的读取的 `refreshGoal` 调用。 */
  waiting: (() => void)[]
}

const slots = new Map<string, SessionSlot>()

function getSlot(sessionId: string): SessionSlot {
  let slot = slots.get(sessionId)
  if (slot === undefined) {
    slot = {
      snapshot: { ...EMPTY_SNAPSHOT, loading: true },
      listeners: new Set(),
      timer: null,
      evict: null,
      reading: false,
      outdated: false,
      readAgain: false,
      waiting: [],
    }
    slots.set(sessionId, slot)
  }
  return slot
}

function publish(slot: SessionSlot, next: SessionGoalSnapshot): void {
  slot.snapshot = next
  for (const listener of [...slot.listeners]) listener()
}

/* ------------------------------------------------------------- 写操作 */

function publishWrite(slot: SessionSlot, next: SessionGoalSnapshot): void {
  slot.outdated = true
  slot.readAgain = true
  publish(slot, next)
}

/** `prompted` 是写操作叫没叫到导师：叫到了就先当它在跑，不等下次读取。不传时保留原值。 */
export function updateView(sessionId: string, view: GoalView | null, prompted?: boolean): void {
  const slot = getSlot(sessionId)
  publishWrite(slot, { view, tutorRunning: prompted ?? slot.snapshot.tutorRunning, loading: false, error: null })
}

/** 同上，给不返回 view 的写操作用（请导师起草、重排）。 */
export function updateTutorRunning(sessionId: string, prompted: boolean): void {
  const slot = getSlot(sessionId)
  publishWrite(slot, { ...slot.snapshot, tutorRunning: prompted })
}

/* --------------------------------------------------------------- 读取 */

/** 读一次，返回快照里要换掉的部分。失败时只带错误，已有的内容留着。 */
async function fetchGoal(sessionId: string): Promise<Partial<SessionGoalSnapshot>> {
  try {
    const res = await request<GoalResponse>(`/goal?sessionId=${encodeURIComponent(sessionId)}`)
    return { view: res.view, tutorRunning: res.tutorRunning ?? true, error: null }
  } catch (error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * 一直读到没人再要求补读为止。`reading` 在最后一次判断之后立刻清掉，中间没有空当，不会漏掉新的刷新。
 * 每次读取有了结果，就放行等它的调用，后面排队的补读不拖住它们；读取作废了，就改等下一次。
 */
async function readUntilSettled(sessionId: string, slot: SessionSlot): Promise<void> {
  slot.reading = true
  do {
    slot.outdated = false
    slot.readAgain = false
    const waiting = slot.waiting
    slot.waiting = []
    const result = await fetchGoal(sessionId)
    if (slot.outdated) {
      slot.waiting.push(...waiting)
    } else {
      publish(slot, { ...slot.snapshot, ...result, loading: false })
      for (const done of waiting) done()
    }
  } while (slot.readAgain)
  slot.reading = false
  if (slot.listeners.size === 0 && slot.timer === null) scheduleEvict(sessionId, slot)
}

/** 没有读取在跑就发一个。轮询和首次订阅用，不要求比在跑的那个更新。 */
function ensureRead(sessionId: string, slot: SessionSlot): void {
  if (!slot.reading) void readUntilSettled(sessionId, slot)
}

function scheduleEvict(sessionId: string, slot: SessionSlot): void {
  if (slot.evict !== null || slot.listeners.size > 0) return
  slot.evict = setTimeout(() => {
    slot.evict = null
    if (slot.listeners.size > 0) return
    if (slot.reading) { scheduleEvict(sessionId, slot); return }
    slots.delete(sessionId)
  }, GRACE_MS)
}

/** 立刻拉取该会话的最新 GoalView。返回的 Promise 等到这次调用之后才发出的读取有了结果（成功或失败）。 */
export function refreshGoal(sessionId: string): Promise<void> {
  const slot = getSlot(sessionId)
  slot.readAgain = true
  return new Promise((resolve) => {
    slot.waiting.push(resolve)
    ensureRead(sessionId, slot)
  })
}

/* --------------------------------------------------------------- 订阅 */

function subscribeSession(sessionId: string | undefined, listener: () => void): () => void {
  if (sessionId === undefined || sessionId.length === 0) return () => {}
  const slot = getSlot(sessionId)
  if (slot.evict !== null) { clearTimeout(slot.evict); slot.evict = null }
  slot.listeners.add(listener)
  if (slot.timer === null) {
    ensureRead(sessionId, slot)
    slot.timer = setInterval(() => ensureRead(sessionId, slot), POLL_MS)
  }
  return () => {
    slot.listeners.delete(listener)
    if (slot.listeners.size === 0 && slot.timer !== null) {
      clearInterval(slot.timer)
      slot.timer = null
    }
    if (slot.listeners.size === 0) scheduleEvict(sessionId, slot)
  }
}

function snapshotSession(sessionId: string | undefined): SessionGoalSnapshot {
  if (sessionId === undefined || sessionId.length === 0) return EMPTY_SNAPSHOT
  return getSlot(sessionId).snapshot
}

/** 订阅当前会话的 GoalView（空会话时返回空快照，不发请求）。 */
export function useGoalState(sessionId: string | undefined): SessionGoalSnapshot {
  const subscribe = useCallback((listener: () => void) => subscribeSession(sessionId, listener), [sessionId])
  return useSyncExternalStore(subscribe, () => snapshotSession(sessionId), () => EMPTY_SNAPSHOT)
}

/** 会话投影的 `rev` 变了就刷新。嵌入对话和镜像页都在 session 作用域，能拿到投影。 */
export function useBoardSignal(sessionId: string, useProjection?: UseBoardProjection): number | undefined {
  const rev = useProjection?.('dtutor')
  useEffect(() => {
    if (rev !== undefined) void refreshGoal(sessionId)
  }, [sessionId, rev])
  return rev
}

/** 测试用：清空客户端缓存与定时器。 */
export function resetClientStoreForTests(): void {
  for (const slot of slots.values()) {
    if (slot.timer !== null) clearInterval(slot.timer)
  }
  slots.clear()
}
