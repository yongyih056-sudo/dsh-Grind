/**
 * Stateful model test for the lecture cursor: add parts, move the cursor,
 * restart, and check that the current telling, heardTo, finishedAt and past
 * tellings agree with a small reference model.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { LectureStore } from '../../src/host/lecture/store.js'
import type { Lecture, Segment } from '../../src/model/lecture/types.js'

type Op =
  | { readonly type: 'start' }
  | { readonly type: 'add'; readonly steps: number; readonly last: boolean }
  | { readonly type: 'cursor'; readonly segment: number; readonly step: number }
  | { readonly type: 'again' }

interface Model {
  has: boolean
  from: number
  segments: { id: string; seq: number; steps: number; last: boolean }[]
  cursor: { segmentId: string; step: number } | undefined
  heardTo: number
  finished: boolean
  past: number
}

function setup() {
  const lectures = new Map<string, Lecture>()
  const segments = new Map<string, Segment>()
  const table = <T>(rows: Map<string, T>) => ({
    get: (id: string) => rows.get(id),
    put: (id: string, row: T) => { rows.set(id, row); return Promise.resolve() },
    entries: () => rows.entries(),
  })
  const domain = {
    table(name: string) {
      if (name === 'lectures') return table(lectures)
      if (name === 'segments') return table(segments)
      throw new Error(`unexpected table ${name}`)
    },
  }
  return { store: new LectureStore(domain as never), lectures, segments }
}

const op: fc.Arbitrary<Op> = fc.oneof(
  fc.constant({ type: 'start' as const }),
  fc.record({ type: fc.constant('add' as const), steps: fc.integer({ min: 1, max: 2 }), last: fc.boolean() }),
  fc.record({ type: fc.constant('cursor' as const), segment: fc.integer({ min: 0, max: 6 }), step: fc.integer({ min: 0, max: 2 }) }),
  fc.constant({ type: 'again' as const }),
)

const part = (steps: number, last: boolean) => ({
  kind: 'lesson' as const, title: 't', last, replan: undefined,
  steps: Array.from({ length: steps }, (_, i) => ({ say: `step ${i}` })),
})

async function apply(real: ReturnType<typeof setup>, model: Model, one: Op): Promise<void> {
  switch (one.type) {
    case 'start': {
      if (model.has) {
        await expect(real.store.start({ sessionId: 'a', topic: 't', locale: 'en' })).rejects.toMatchObject({ code: 'conflict' })
        return
      }
      await real.store.start({ sessionId: 'a', topic: 't', locale: 'en' })
      model.has = true
      model.from = 1
      model.segments = []
      model.cursor = undefined
      model.heardTo = 0
      model.finished = false
      model.past = 0
      return
    }
    case 'add': {
      if (!model.has) {
        await expect(real.store.addSegment('a', part(one.steps, one.last))).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.addSegment('a', part(one.steps, one.last))
      const seq = (model.segments.at(-1)?.seq ?? 0) + 1
      model.segments.push({ id: `s${seq}`, seq, steps: one.steps, last: one.last })
      return
    }
    case 'cursor': {
      const segment = model.segments[one.segment]
      // setCursor only looks at the current telling, so a past segment is "no such step".
      if (!model.has || !segment || segment.seq < model.from || one.step >= segment.steps) {
        await expect(real.store.setCursor('a', { segmentId: segment?.id ?? 'nope', step: one.step })).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.setCursor('a', { segmentId: segment.id, step: one.step })
      model.cursor = { segmentId: segment.id, step: one.step }
      const end = one.step === segment.steps - 1
      model.heardTo = Math.max(model.heardTo, end ? segment.seq : segment.seq - 1)
      // atEnd() only sees the current telling; past tellings keep their own last parts.
      const last = model.segments.find((seg) => seg.seq >= model.from && seg.last)
      if (last && segment.id === last.id && one.step === last.steps - 1) model.finished = true
      return
    }
    case 'again': {
      if (!model.has) {
        await expect(real.store.again('a')).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.again('a')
      if (model.cursor) model.past += 1
      model.from = (model.segments.at(-1)?.seq ?? 0) + 1
      model.cursor = undefined
      model.heardTo = 0
      model.finished = false
      return
    }
  }
}

function check(real: ReturnType<typeof setup>, model: Model): void {
  expect(real.store.has('a')).toBe(model.has)
  const view = real.store.view('a')
  if (!model.has) {
    expect(view).toBeUndefined()
    expect(real.store.sessionIds()).toEqual([])
    return
  }
  expect(view).toBeDefined()
  expect(view!.segments.map((seg) => seg.id)).toEqual(model.segments.filter((seg) => seg.seq >= model.from).map((seg) => seg.id))
  expect(view!.lecture.cursor).toEqual(model.cursor)
  expect(view!.lecture.heardTo ?? 0).toBe(model.heardTo)
  expect(view!.lecture.finishedAt !== undefined).toBe(model.finished)
  expect(real.store.tellings('a')).toHaveLength(1 + model.past)
  expect(real.store.sessionIds()).toEqual(['a'])
}

describe('lecture cursor model', () => {
  it('keeps cursor, heardTo, finishedAt and past tellings consistent with the reference model', async () => {
    await fc.assert(fc.asyncProperty(fc.array(op, { maxLength: 25 }), async (ops) => {
      const real = setup()
      const model: Model = { has: false, from: 1, segments: [], cursor: undefined, heardTo: 0, finished: false, past: 0 }
      for (const one of ops) {
        await apply(real, model, one)
        check(real, model)
      }
    }), { numRuns: runs(40) })
  })
})
