/**
 * Stateful model test for raised hands: each question gets the next qN id,
 * the last one is projected onto the lecture, and restarting clears the
 * pending hands but keeps the counter.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { LectureStore } from '../../src/host/lecture/store.js'
import type { Circled, Lecture, Segment } from '../../src/model/lecture/types.js'

type Op =
  | { readonly type: 'start' }
  | { readonly type: 'ask'; readonly asked: boolean; readonly question: boolean; readonly point: number | undefined; readonly mends: boolean }
  | { readonly type: 'again' }

interface Hand {
  id: string
  asked?: Circled
  question?: string
  point?: number
  mends?: string
}

interface Model {
  has: boolean
  handCount: number
  hands: Hand[]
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
  fc.record({
    type: fc.constant('ask' as const),
    asked: fc.boolean(),
    question: fc.boolean(),
    point: fc.option(fc.integer({ min: 1, max: 5 }), { nil: undefined }),
    mends: fc.boolean(),
  }),
  fc.constant({ type: 'again' as const }),
)

const askedOf = (): Circled => ({ at: 's1:0', spots: ['a'], words: 'x' })

async function apply(real: ReturnType<typeof setup>, model: Model, one: Op): Promise<void> {
  switch (one.type) {
    case 'start': {
      if (model.has) {
        await expect(real.store.start({ sessionId: 'a', topic: 't', locale: 'en' })).rejects.toMatchObject({ code: 'conflict' })
        return
      }
      await real.store.start({ sessionId: 'a', topic: 't', locale: 'en' })
      model.has = true
      model.handCount = 0
      model.hands = []
      return
    }
    case 'ask': {
      const asked = one.asked ? askedOf() : undefined
      const question = one.question ? 'why?' : undefined
      const mends = one.mends ? 'l1:2' : undefined
      if (!model.has) {
        await expect(real.store.setAsked('a', asked, question, one.point, mends)).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.setAsked('a', asked, question, one.point, mends)
      model.handCount += 1
      const hand: Hand = { id: `q${model.handCount}` }
      if (asked) hand.asked = asked
      if (question !== undefined) hand.question = question
      if (one.point !== undefined) hand.point = one.point
      if (mends !== undefined) hand.mends = mends
      model.hands.push(hand)
      return
    }
    case 'again': {
      if (!model.has) {
        await expect(real.store.again('a')).rejects.toMatchObject({ code: 'not-found' })
        return
      }
      await real.store.again('a')
      model.hands = []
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
  expect(view!.lecture.handCount ?? 0).toBe(model.handCount)
  expect(view!.lecture.hands ?? []).toEqual(model.hands)
  expect(view!.lecture.raised === true).toBe(model.hands.length > 0)
  const last = model.hands.at(-1)
  expect(view!.lecture.asked).toEqual(last?.asked)
  expect(view!.lecture.question).toEqual(last?.question)
  expect(view!.lecture.point).toEqual(last?.point)
  expect(view!.lecture.mends).toEqual(last?.mends)
  expect(real.store.tellings('a')).toHaveLength(1)
  expect(real.store.sessionIds()).toEqual(['a'])
}

describe('lecture raised-hand model', () => {
  it('keeps hand ids, the projected question and the counter consistent with the reference model', async () => {
    await fc.assert(fc.asyncProperty(fc.array(op, { maxLength: 25 }), async (ops) => {
      const real = setup()
      const model: Model = { has: false, handCount: 0, hands: [] }
      for (const one of ops) {
        await apply(real, model, one)
        check(real, model)
      }
    }), { numRuns: runs(40) })
  })
})
