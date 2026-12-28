/** The batch lookup used by CourseStore.view must return exactly what per-lesson tellings() returns. */
import { describe, expect, it } from 'vitest'

import { LectureStore } from '../../src/host/lecture/store.js'
import type { Lecture, Segment } from '../../src/model/lecture/types.js'

const NOW = '2026-12-28T00:00:00.000Z'
const makeLecture = (key: string, seqs: number[]): { lecture: Lecture; segments: Segment[] } => ({
  lecture: { v: 1, sessionId: key, topic: `topic ${key}`, locale: 'en', rules: 1, createdAt: NOW } as Lecture,
  segments: seqs.map((seq): Segment => ({
    v: 1, id: `s${seq}`, sessionId: key, seq, kind: 'lesson', title: `Part ${seq}`, steps: [{ say: `part ${seq}` }], createdAt: NOW,
  } as Segment)),
})

describe('LectureStore.tellingsMany', () => {
  it('matches individual tellings for every key, independent of row order, and skips missing keys', () => {
    const lectureRecords = new Map<string, Lecture>()
    const segmentRecords = new Map<string, Segment>()
    const add = (key: string, seqs: number[]): void => {
      const made = makeLecture(key, seqs)
      lectureRecords.set(key, made.lecture)
      for (const segment of made.segments) segmentRecords.set(`${key}--${segment.id}`, segment)
    }
    add('sess--l1', [1, 2, 3])
    add('sess--l2', [5, 4])
    add('other--l1', [1])
    const domain = {
      table(name: string) {
        if (name === 'lectures') return { get: (id: string) => lectureRecords.get(id), entries: () => lectureRecords.entries() }
        if (name === 'segments') return { entries: () => segmentRecords.entries() }
        throw new Error(`unexpected table ${name}`)
      },
    }
    const store = new LectureStore(domain as never)
    const keys = ['sess--l1', 'sess--l2', 'missing']
    const batch = store.tellingsMany(keys)
    for (const key of keys) expect(batch.get(key) ?? []).toEqual(store.tellings(key))
    expect(batch.has('other--l1')).toBe(false)
    expect(batch.get('sess--l1')!.at(-1)!.segments.map(({ seq }) => seq)).toEqual([1, 2, 3])
    expect(batch.get('sess--l2')!.at(-1)!.segments.map(({ seq }) => seq)).toEqual([4, 5])
  })
})
