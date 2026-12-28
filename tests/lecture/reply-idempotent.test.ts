/** 回答写到一半失败：重试要把缺的补上，而不是报「已经答过」。 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { LectureStore } from '../../src/host/lecture/store.js'
import type { Lecture, Segment } from '../../src/model/lecture/types.js'

const NOW = '2026-12-28T00:00:00.000Z'

function setup(failAtPut = 0) {
  const lectures = new Map<string, Lecture>()
  const segments = new Map<string, Segment>()
  let failAt = failAtPut
  let puts = 0
  const lecture: Lecture = { v: 1, sessionId: 's', topic: 't', locale: 'en', rules: 1, createdAt: NOW, from: 1 } as Lecture
  const segment: Segment = {
    v: 1, id: 's1', sessionId: 's', seq: 1, kind: 'lesson', title: 'q', createdAt: NOW,
    steps: [
      { say: 'Question.' },
      { say: 'Pick one.', do: { type: 'ask', question: 'Pick one.', options: ['A', 'B'], answer: 'A', replies: ['Right.', 'No.'] } },
    ],
  } as Segment
  lectures.set('s', lecture)
  segments.set('s--s1', segment)
  const domain = {
    table(name: string) {
      if (name === 'lectures') return { get: (id: string) => lectures.get(id), put: (id: string, row: Lecture) => { lectures.set(id, row); return Promise.resolve() }, entries: () => lectures.entries() }
      if (name === 'segments') return {
        get: (id: string) => segments.get(id),
        put: (id: string, row: Segment) => {
          puts += 1
          if (failAt === puts) { failAt = 0; return Promise.reject(new Error('disk full')) }
          segments.set(id, row); return Promise.resolve()
        },
        entries: () => segments.entries(),
      }
      throw new Error(`unexpected table ${name}`)
    },
  }
  return { store: new LectureStore(domain as never), segments, fail: () => { failAt = puts + 2 } }
}

describe('setReply retry', () => {
  it('completes the instant answer after a partial write', async () => {
    const { store, segments, fail } = setup()
    // 第一次：写回答成功，写备好的回应时失败。
    fail()
    await expect(store.setReply('s', 's1', 'A')).rejects.toThrow('disk full')
    expect(segments.get('s--s1')?.reply).toBe('A')
    expect(segments.size).toBe(1)
    // 重试：不报「已经答过」，把缺的回应补上。
    const result = await store.setReply('s', 's1', 'A')
    expect(result.owed).toBe(false)
    expect(segments.size).toBe(2)
    expect([...segments.values()].some((one) => one.instant === true)).toBe(true)
  })

  it('for any single failed put, a retry converges to one reply and at most one instant answer', async () => {
    await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 3 }), async (failAt) => {
      const { store, segments } = setup(failAt)
      try { await store.setReply('s', 's1', 'A') } catch { await store.setReply('s', 's1', 'A') }
      const list = [...segments.values()]
      expect(list.filter((one) => one.id === 's1')).toHaveLength(1)
      expect(list.filter((one) => one.instant === true).length).toBeLessThanOrEqual(1)
      expect(new Set(list.map((one) => one.seq)).size).toBe(list.length)
    }), { numRuns: 20 })
  })
})
