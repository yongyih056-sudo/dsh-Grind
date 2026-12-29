import type { Context } from '@deepseek-ai/cordis'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { relistLost } from '../src/client/study/host.js'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

/** `disk`：宿主硬盘上有的对话。`byId`：它列表里现在有的。 */
function host(disk: string[], byId: Record<string, unknown>) {
  const listeners = new Set<() => void>()
  let phase = 'ready'
  const refresh = vi.fn(async () => { byId = Object.fromEntries(disk.map((id) => [id, {}])); for (const one of [...listeners]) one() })
  const list = { getSnapshot: () => ({ phase, byId }), subscribe: (one: () => void) => { listeners.add(one); return () => { listeners.delete(one) } } }
  return {
    refresh, ctx: { get: (name: string) => (name === 'sessions' ? { list, refresh } : undefined) } as unknown as Context,
    drop: (id: string) => { byId = Object.fromEntries(Object.entries(byId).filter(([key]) => key !== id)); for (const one of [...listeners]) one() },
    phase: (next: string) => { phase = next; for (const one of [...listeners]) one() }, has: (id: string) => byId[id] !== undefined, listeners,
  }
}
const study = (...ids: string[]) => ({ ids: () => ids, watch: () => () => {} })

it('brings a course back after the host dropped its conversation during an update', async () => {
  const dsh = host(['a', 'b'], { a: {}, b: {} })
  const stop = relistLost(dsh.ctx, study('a', 'b'))
  await vi.advanceTimersByTimeAsync(5000)
  expect(dsh.refresh).not.toHaveBeenCalled()
  dsh.drop('b')
  await vi.advanceTimersByTimeAsync(0)
  expect([dsh.has('b'), dsh.refresh.mock.calls.length]).toEqual([true, 1])
  dsh.drop('b')
  await vi.advanceTimersByTimeAsync(0)
  expect(dsh.has('b')).toBe(true)
  stop()
  expect(dsh.listeners.size).toBe(0)
})
it('stops asking for a conversation that is really gone, and still finds the next one', async () => {
  const dsh = host(['a'], { a: {} })
  relistLost(dsh.ctx, study('a', 'gone'))
  await vi.advanceTimersByTimeAsync(60_000)
  expect(dsh.refresh).toHaveBeenCalledTimes(3)
  dsh.drop('a')
  await vi.advanceTimersByTimeAsync(0)
  expect(dsh.has('a')).toBe(true)
})
it('waits until the host has read its list', async () => {
  const dsh = host(['a'], {})
  dsh.phase('pending')
  relistLost(dsh.ctx, study('a'))
  await vi.advanceTimersByTimeAsync(5000)
  expect(dsh.refresh).not.toHaveBeenCalled()
  dsh.phase('ready')
  await vi.advanceTimersByTimeAsync(0)
  expect(dsh.has('a')).toBe(true)
})
