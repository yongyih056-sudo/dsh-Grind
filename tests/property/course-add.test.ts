import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { addLessons } from '../../src/model/course/add.js'
import type { PlanLesson } from '../../src/model/course/types.js'

const RUN = { numRuns: runs(150), seed: 20261226 }

type RouteCase = {
  plan: PlanLesson[]
  started: string[]
  fresh: PlanLesson[]
  after: string | undefined
  insteadOf: string[]
  fixed: boolean
}

const caseOf = (input: {
  units: number
  lens: number[]
  started: boolean[]
  replace: boolean[]
  afterChoice: number
  afterUsed: boolean
  freshCount: number
  freshNewUnit: boolean
  freshDays: number[]
  gaps: number[]
  dayBase: number
  fixed: boolean
}): RouteCase => {
  const plan: PlanLesson[] = []
  let day = input.dayBase + 1
  let at = 0
  for (let u = 0; u < input.units; u += 1) {
    for (let j = 0; j < input.lens[u]!; j += 1) {
      if (plan.length > 0) day += input.gaps[at] ?? 0
      plan.push({
        id: `l${at}`, kind: at % 2 === 0 ? 'lesson' : 'test', title: `Lesson ${at}`,
        goal: `Goal ${at}`, points: [`Point ${at}`], minutes: 10 + (at % 3), day, unit: `U${u}`,
      })
      at += 1
    }
  }
  const started = plan.filter((_, i) => input.started[i]).map(({ id }) => id)
  const startedSet = new Set(started)
  let afterIndex: number | undefined = input.afterUsed ? input.afterChoice % plan.length : undefined
  const replaced = plan.filter((_, i) => i !== afterIndex && input.replace[i] && !startedSet.has(plan[i]!.id))
  if (afterIndex === undefined && replaced.length === 0) afterIndex = 0
  const after = afterIndex === undefined ? undefined : plan[afterIndex]!.id
  const homeUnit = afterIndex !== undefined ? plan[afterIndex]!.unit : plan.find(({ id }) => id === replaced[0]!.id)!.unit
  const unit = input.freshNewUnit ? `N${input.units}` : homeUnit
  const fresh = Array.from({ length: input.freshCount }, (_, i): PlanLesson => ({
    id: `n${i}`, kind: 'lesson', title: `Fresh ${i}`, goal: `Fresh goal ${i}`,
    points: [`Fresh point ${i}`], minutes: 12, day: input.freshDays[i]!, unit,
  }))
  return { plan, started, fresh, after, insteadOf: replaced.map(({ id }) => id), fixed: input.fixed }
}

const arbitraryCase = fc.record({
  units: fc.integer({ min: 1, max: 2 }),
  lens: fc.array(fc.integer({ min: 1, max: 3 }), { minLength: 2, maxLength: 2 }),
  started: fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
  replace: fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
  afterChoice: fc.integer({ min: 0, max: 5 }),
  afterUsed: fc.boolean(),
  freshCount: fc.integer({ min: 1, max: 3 }),
  freshNewUnit: fc.boolean(),
  freshDays: fc.array(fc.integer({ min: -5, max: 20 }), { minLength: 3, maxLength: 3 }),
  gaps: fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 6, maxLength: 6 }),
  dayBase: fc.integer({ min: 0, max: 5 }),
  fixed: fc.boolean(),
}).map(caseOf)

describe('incremental course-route edits (historical bug d2e0de7)', () => {
  it('keeps every old lesson, adds only the requested new ones, and leaves dates ordered', async () => {
    await fc.assert(fc.property(arbitraryCase, (input) => {
      const before = input.plan.map((lesson) => ({ ...lesson }))
      const result = addLessons(input.plan, new Set(input.started), input.fresh, { after: input.after, insteadOf: input.insteadOf }, input.fixed)
      expect(typeof result, JSON.stringify(input)).not.toBe('string')
      if (typeof result === 'string') return
      const oldIds = before.map(({ id }) => id)
      const freshIds = input.fresh.map(({ id }) => id)
      const survivors = before.filter(({ id }) => !input.insteadOf.includes(id))
      expect(new Set(result.map(({ id }) => id)).size).toBe(result.length)
      expect(result.map(({ id }) => id).sort()).toEqual([...survivors.map(({ id }) => id), ...freshIds].sort())
      expect(result.length).toBe(before.length - input.insteadOf.length + input.fresh.length)
      // Relative order of all old survivors is stable; only the new lessons are inserted.
      expect(result.map(({ id }) => id).filter((id) => oldIds.includes(id))).toEqual(survivors.map(({ id }) => id))
      for (let i = 1; i < result.length; i += 1) expect(result[i]!.day).toBeGreaterThanOrEqual(result[i - 1]!.day)
      const started = new Set(input.started)
      for (const old of before) {
        const now = result.find(({ id }) => id === old.id)
        if (!now) {
          expect(input.insteadOf).toContain(old.id)
          continue
        }
        const { day: nowDay, ...nowRest } = now
        const { day: oldDay, ...oldRest } = old
        // Naming a new unit may fill in legacy unit labels, but old content/order must be intact.
        expect(nowRest).toEqual(oldRest)
        if (started.has(old.id) || input.fixed) expect(nowDay).toBe(oldDay)
      }
      for (const fresh of input.fresh) expect(result.filter(({ id }) => id === fresh.id)).toHaveLength(1)
      return true
    }), RUN)
  })
})
