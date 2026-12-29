/**
 * Stateful model test for the lecture store's core write path: start, add a
 * lesson part, restart, erase and carry. A tiny reference model tracks which
 * sessions exist, the current telling's `from`, and each session's segments;
 * after every random command the real store must agree with it.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { LectureStore } from '../../src/host/lecture/store.js'
import type { Lecture, Segment } from '../../src/model/lecture/types.js'

const SESSIONS = ['a', 'b'] as const

type Op =
  | { readonly type: 'start'; readonly session: string }
  | { readonly type: 'add'; readonly session: string; readonly last: boolean }
  | { readonly type: 'again'; readonly session: string }
  | { readonly type: 'erase'; readonly session: string }
  | { readonly type: 'carry'; readonly from: string; readonly to: string }

interface Model {
  readonly has: Set<string>
  readonly from: Map<string, number>
  readonly segments: Map<string, { id: string; seq: number }[]>
}

function setup() {
  const lectures = new Map<string, Lecture>()
  const segments = new Map<string, Segment>()
  const table = <T>(rows: Map<string, T>) => ({
    get: (id: string) => rows.get(id),
    put: (id: string, row: T) => { rows.set(id, row); return Promise.resolve() },
    entries: () => rows.entries(),
    deleteMany: (ids: readonly string[]) => { for (const id of ids) rows.delete(id); return Promise.resolve() },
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

const session = fc.constantFrom(...SESSIONS)
const op: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ type: fc.constant('start' as const), session }),
  fc.record({ type: fc.constant('add' as const), session, last: fc.boolean() }),
  fc.record({ type: fc.constant('again' as const), session }),
  fc.record({ type: fc.constant('erase' as const), session }),
  fc.record({ type: fc.constant('carry' as const), from: session, to: session }),
)

const part = (last: boolean) => ({ kind: 'lesson' as const, title: 't', steps: [{ say: 'x' }], last, replan: undefined })

async function apply(real: ReturnType<typeof setup>, model: Model, one: Op): Promise<void> {
  switch (one.type) {
    case 'start': {
      if (model.has.has(one.session)) {
        await expect(real.store.start({ sessionId: one.session, topic: 't', locale: 'en' })).rejects.toMatchObject({ code: 'conflict' })
        return
      }
      await real.store.start({ sessionId: one.session, topic: 't', locale: 'en' })
      model.has.add(one.session)
      model.from.set(one.session, 1)
      model.segments.set(one.session, [])
      return
    }
    case 'add': {
      if (!model.has.has(one.session)) {
        await expect(real.store.addSegment(one.session, part(one.last))).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.addSegment(one.session, part(one.last))
      const list = model.segments.get(one.session)!
      const seq = (list.at(-1)?.seq ?? 0) + 1
      list.push({ id: `s${seq}`, seq })
      return
    }
    case 'again': {
      if (!model.has.has(one.session)) {
        await expect(real.store.again(one.session)).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.again(one.session)
      model.from.set(one.session, (model.segments.get(one.session)?.at(-1)?.seq ?? 0) + 1)
      return
    }
    case 'erase': {
      await real.store.erase(one.session)
      model.has.delete(one.session)
      model.from.delete(one.session)
      model.segments.delete(one.session)
      return
    }
    case 'carry': {
      await real.store.carry(one.from, one.to)
      if (!model.has.has(one.from)) return
      model.has.add(one.to)
      model.from.set(one.to, model.from.get(one.from)!)
      // carryRows overwrites rows with the same key and leaves other target rows alone.
      const byId = new Map((model.segments.get(one.to) ?? []).map((seg) => [seg.id, seg]))
      for (const seg of model.segments.get(one.from) ?? []) byId.set(seg.id, { ...seg })
      model.segments.set(one.to, [...byId.values()].sort((a, b) => a.seq - b.seq))
      return
    }
  }
}

function check(real: ReturnType<typeof setup>, model: Model): void {
  for (const s of SESSIONS) {
    expect(real.store.has(s)).toBe(model.has.has(s))
    const view = real.store.view(s)
    if (!model.has.has(s)) {
      expect(view).toBeUndefined()
      continue
    }
    expect(view).toBeDefined()
    const from = model.from.get(s)!
    const expected = (model.segments.get(s) ?? []).filter((seg) => seg.seq >= from).map((seg) => seg.id)
    expect(view!.segments.map((seg) => seg.id)).toEqual(expected)
    expect(real.store.tellings(s)).toHaveLength(1)
    const all = [...real.segments.entries()]
      .filter(([, seg]) => seg.sessionId === s)
      .map(([, seg]) => seg)
      .sort((a, b) => a.seq - b.seq)
    expect(new Set(all.map((seg) => seg.id)).size).toBe(all.length)
    expect(all.every((seg, i) => i === 0 || seg.seq > all[i - 1]!.seq)).toBe(true)
  }
  expect(real.store.sessionIds().sort()).toEqual([...model.has].sort())
}

describe('lecture store model', () => {
  it('keeps seq, current view, erase and carry consistent with the reference model', async () => {
    await fc.assert(fc.asyncProperty(fc.array(op, { maxLength: 25 }), async (ops) => {
      const real = setup()
      const model: Model = { has: new Set(), from: new Map(), segments: new Map() }
      for (const one of ops) {
        await apply(real, model, one)
        check(real, model)
      }
    }), { numRuns: runs(30) })
  })
})
