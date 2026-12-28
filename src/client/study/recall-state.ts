/**
 * 今日回顾的状态：今天该问哪几题，这一轮答到哪了。
 *
 * - 答一题存一题，中途走开也不丢。答错的在这一轮最后再来一次，那一次只在这里算，不改下次的日子。
 * - 选项每天换一次顺序，免得记住的是位置。解析里点着「选 B」说话的那几题不换。
 */
import { useSyncExternalStore } from 'react'

import { dayDate } from '../../model/course/types.js'
import type { RecallCard, RecallReply, RecallView } from '../../model/recall.js'
import { ApiError, post, request } from '../request.js'
import { showRecall } from './state.js'

export interface Entry {
  readonly card: RecallCard
  /** 第几个位置放原来的第几项。 */
  readonly order: readonly number[]
  /** 刚才没答对，再来的那一次。 */
  readonly again: boolean
  /** 选了第几个位置；null 是「说不准」。 */
  readonly chosen?: number | null
  readonly reply?: RecallReply
}
export interface RecallState {
  readonly view: RecallView | null
  readonly deck: readonly Entry[]
  readonly at: number
  readonly busy: boolean
  readonly failed: boolean
}

const INITIAL: RecallState = { view: null, deck: [], at: 0, busy: false, failed: false }
let state = INITIAL
const listeners = new Set<() => void>()
function patch(next: Partial<RecallState>): void {
  state = { ...state, ...next }
  for (const listener of [...listeners]) listener()
}
const get = (): RecallState => state
const subscribe = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useRecall = (): RecallState =>
  useSyncExternalStore(subscribe, get, get)

/** 一次最多几题。攒多了也不一下子全摆出来。 */
const ROUND = 10
export interface Round {
  readonly cards: readonly RecallCard[]
  /** 从明天起七天，每天几题。 */
  readonly week: readonly { readonly date: string; readonly count: number }[]
}
/** 这一轮问哪几题。对话已经归档或删掉的不问，和主页的列表一致。 */
export function roundOf({ today, cards, coming }: RecallView, openable: (sessionId: string) => boolean): Round {
  const open = coming.filter(({ sessionId }) => openable(sessionId))
  return {
    cards: cards.filter(({ sessionId }) => openable(sessionId)).slice(0, ROUND),
    week: Array.from({ length: 7 }, (_, i) => {
      const date = dayDate(today, i + 2)
      return { date, count: open.reduce((sum, one) => sum + (one.date === date ? one.count : 0), 0) }
    }),
  }
}

/** 同一天、同一题，顺序总是一样。 */
export function orderFor(seed: string, count: number): number[] {
  const weight = (index: number): number => {
    let hash = 2166136261
    for (const ch of `${seed}:${index}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619)
    // 只差最后一个字的，也要散得开
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507)
    return (hash ^ (hash >>> 13)) >>> 0
  }
  return Array.from({ length: count }, (_, i) => i).sort((a, b) => weight(a) - weight(b))
}

/** 读不到就当今天没有，不打扰。 */
export async function loadRecall(): Promise<void> {
  try { patch({ view: await request<RecallView>('/recall', undefined, 'study') }) } catch { /* 下次打开主页再读 */ }
}

export function startRecall(cards: readonly RecallCard[]): void {
  if (cards.length === 0) return
  const today = state.view?.today ?? ''
  patch({ deck: cards.map((card) => ({ card, order: card.fixed ? card.options.map((_, i) => i) : orderFor(today + card.id, card.options.length), again: false })), at: 0, failed: false })
  showRecall()
}

export async function answerRecall(chosen: number | null): Promise<void> {
  const { deck, at, busy } = state
  const entry = deck[at]
  if (!entry || entry.chosen !== undefined || busy) return
  const settle = (next: Entry, more: readonly Entry[] = []): void => patch({ deck: [...deck.map((one, i) => (i === at ? next : one)), ...more], busy: false, failed: false })
  // 再来的那一次，答案刚才已经给过了
  if (entry.again) return settle({ ...entry, chosen })
  patch({ busy: true, failed: false })
  try {
    const reply = await post<RecallReply>('/recall', { id: entry.card.id, choice: chosen === null ? null : entry.order[chosen] ?? null }, 'study')
    settle({ ...entry, chosen, reply }, reply.correct ? [] : [{ card: entry.card, order: entry.card.fixed ? entry.order : [...entry.order].reverse(), again: true, reply }])
  } catch (error) {
    // 在别处答过了，或者过了零点：这一题今天不算，跳过去
    if (error instanceof ApiError && error.code === 'conflict') return patch({ deck: deck.filter((_, i) => i !== at), busy: false })
    patch({ busy: false, failed: true })
  }
}

export function nextRecall(): void {
  const at = state.at + 1
  patch({ at })
  // 答完了，把后面几天的安排读回来
  if (at >= state.deck.length) void loadRecall()
}

/** 测试用。 */
export const resetRecallForTests = (next: Partial<RecallState> = {}): void => patch({ ...INITIAL, ...next })
