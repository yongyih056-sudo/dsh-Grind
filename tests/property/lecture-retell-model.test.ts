/**
 * Stateful model test for retelling: a pending retell is replaced by the next
 * attempt, a heard retell gets a new number, restarting moves numbered retells
 * into the past only when the lecture had a cursor, and only the last six are
 * kept.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { LectureStore } from '../../src/host/lecture/store.js'
import type { HeardBack, Lecture, Segment } from '../../src/model/lecture/types.js'

type Op =
  | { readonly type: 'start' }
  | { readonly type: 'add' }
  | { readonly type: 'cursor' }
  | { readonly type: 'tell' }
  | { readonly type: 'heed'; readonly index: number }
  | { readonly type: 'again' }

interface Model {
  has: boolean
  from: number
  segments: { id: string; seq: number }[]
  cursor: boolean
  retells: { no: number; back: boolean }[]
  pastMax: number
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
  fc.constant({ type: 'add' as const }),
  fc.constant({ type: 'cursor' as const }),
  fc.constant({ type: 'tell' as const }),
  fc.record({ type: fc.constant('heed' as const), index: fc.integer({ min: 0, max: 7 }) }),
  fc.constant({ type: 'again' as const }),
)

const back: HeardBack = { marks: [], missed: [], hard: [], say: 'ok' }
const part = { kind: 'lesson' as const, title: 't', steps: [{ say: 'x' }], last: false, replan: undefined }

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
      model.cursor = false
      model.retells = []
      model.pastMax = 0
      model.past = 0
      return
    }
    case 'add': {
      if (!model.has) {
        await expect(real.store.addSegment('a', part)).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.addSegment('a', part)
      const seq = (model.segments.at(-1)?.seq ?? 0) + 1
      model.segments.push({ id: `s${seq}`, seq })
      return
    }
    case 'cursor': {
      const segment = model.segments.findLast((seg) => seg.seq >= model.from)
      if (!model.has || !segment) {
        await expect(real.store.setCursor('a', { segmentId: segment?.id ?? 'nope', step: 0 })).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.setCursor('a', { segmentId: segment.id, step: 0 })
      model.cursor = true
      return
    }
    case 'tell': {
      if (!model.has) {
        await expect(real.store.tell('a', [{ text: 'x' }])).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.tell('a', [{ text: 'x' }])
      const last = model.retells.at(-1)
      const no = last ? last.no + (last.back ? 1 : 0) : model.pastMax + 1
      model.retells = [...(last && !last.back ? model.retells.slice(0, -1) : model.retells), { no, back: false }].slice(-6)
      return
    }
    case 'heed': {
      const retell = model.retells[one.index]
      if (!model.has) {
        await expect(real.store.heed('a', retell?.no ?? 0, back)).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      if (!retell || retell.back) {
        await expect(real.store.heed('a', retell?.no ?? 0, back)).rejects.toMatchObject({ code: 'conflict' })
        return
      }
      await real.store.heed('a', retell.no, back)
      retell.back = true
      return
    }
    case 'again': {
      if (!model.has) {
        await expect(real.store.again('a')).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.again('a')
      if (model.cursor) {
        model.past += 1
        model.pastMax = Math.max(model.pastMax, ...model.retells.map((retell) => retell.no))
      }
      model.retells = []
      model.cursor = false
      model.from = (model.segments.at(-1)?.seq ?? 0) + 1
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
  expect(view!.lecture.cursor !== undefined).toBe(model.cursor)
  expect((view!.lecture.retells ?? []).map((retell) => ({ no: retell.no, back: retell.back !== undefined }))).toEqual(model.retells)
  expect(real.store.tellings('a')).toHaveLength(1 + model.past)
  expect(real.store.sessionIds()).toEqual(['a'])
}

describe('lecture retell model', () => {
  it('keeps retell numbers, heard marks, restart history and the six-round cap consistent with the reference model', async () => {
    await fc.assert(fc.asyncProperty(fc.array(op, { maxLength: 25 }), async (ops) => {
      const real = setup()
      const model: Model = { has: false, from: 1, segments: [], cursor: false, retells: [], pastMax: 0, past: 0 }
      for (const one of ops) {
        await apply(real, model, one)
        check(real, model)
      }
    }), { numRuns: runs(40) })
  })
})
