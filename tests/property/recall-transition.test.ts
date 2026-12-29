/**
 * 今日回顾的档位是一个有限的自动机：答对进一档，答错回到第一档，最后一档之后
 * 不再排日子。step=5 再答一次曾会产出 step=6，落在 RecallSchema.max(5) 之外。
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { dayDate } from '../../src/model/course/types.js'
import { GAPS, turnAfter } from '../../src/model/recall.js'

const TODAY = '2026-12-24'

describe('recall transition closure', () => {
  it('stays inside 0..GAPS.length and schedules exactly the documented next day', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: GAPS.length }),
      fc.boolean(),
      (step, right) => {
        const before = step
        const turn = turnAfter(step, right, TODAY)
        expect(Number.isInteger(turn.step)).toBe(true)
        expect(turn.step).toBeGreaterThanOrEqual(0)
        expect(turn.step).toBeLessThanOrEqual(GAPS.length)
        expect(turn.right).toBe(right)
        if (!right) {
          expect(turn).toEqual({ step: 0, right: false, due: dayDate(TODAY, GAPS[0] + 1) })
        } else {
          expect(turn.step).toBe(Math.min(before + 1, GAPS.length))
          const gap = GAPS[turn.step]
          expect(turn.due).toBe(gap === undefined ? null : dayDate(TODAY, gap + 1))
        }
        // 已经不再问的题被再次调用时保持终止状态，而不是越过上界。
        if (step === GAPS.length && right) expect(turn).toEqual({ step: GAPS.length, right: true, due: null })
        return true
      },
), { numRuns: runs(200), seed: 20261228 })
  })
})
