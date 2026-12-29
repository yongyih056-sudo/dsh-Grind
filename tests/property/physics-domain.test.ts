import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { subjects } from '../../src/model/lecture/labs/catalog.js'
import { rulerFor } from '../../src/model/lecture/physics/controls.js'
import { MODELS, checkModel, settings } from '../../src/model/lecture/physics/registry.js'
import type { PhysicsSpec } from '../../src/model/lecture/physics/types.js'

const RUN = { numRuns: runs(160), seed: 20261227 }
const models = Object.entries(MODELS)

type ControlCase = { readonly model: string; readonly spec: PhysicsSpec; readonly control: PhysicsSpec['controls'][number] }
const allControls: ControlCase[] = models.flatMap(([model, spec]) =>
  spec.controls.map((control) => ({ model, spec, control })))

const outsideCases = allControls.flatMap(({ model, spec, control }) => {
  // These models have no cross-field gate in checkModel, so a single valid
  // control value must be accepted exactly as supplied (aca919e/dca1b29).
  if (model === 'heat' || subjects[model]?.constraints !== undefined) return []
  const rail = control.slider ?? { min: control.min, max: control.max }
  const low: number[] = []
  const high: number[] = []
  if (control.count) {
    const lo = Math.ceil(control.min)
    const hi = Math.floor(control.max)
    const lowHi = Math.min(hi, Math.ceil(rail.min) - 1)
    const highLo = Math.max(lo, Math.floor(rail.max) + 1)
    if (lo <= lowHi) low.push(lo, lowHi)
    if (highLo <= hi) high.push(highLo, hi)
  } else {
    if (control.min < rail.min) low.push(control.min, rail.min)
    if (control.max > rail.max) high.push(rail.max, control.max)
  }
  const choices: { min: number; max: number }[] = []
  if (low.length === 2) choices.push({ min: low[0]!, max: low[1]! })
  if (high.length === 2) choices.push({ min: high[0]!, max: high[1]! })
  return choices.map((choice) => ({ model, spec, control, ...choice }))
})

describe('physics control domain vs display slider (historical bug aca919e)', () => {
  it('rulerFor always brackets any finite value inside the computation domain', async () => {
    await fc.assert(fc.property(
      fc.integer({ min: 0, max: allControls.length - 1 }),
      fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
      (i, fraction) => {
        const { control } = allControls[i]!
        const given = control.min + (control.max - control.min) * fraction
        const ruler = rulerFor(control, given)
        expect(ruler.min).toBeLessThanOrEqual(given)
        expect(ruler.max).toBeGreaterThanOrEqual(given)
        expect(ruler.min).toBeGreaterThanOrEqual(control.min)
        expect(ruler.max).toBeLessThanOrEqual(control.max)
        expect(ruler.max).toBeGreaterThan(ruler.min)
        expect(Number.isFinite(ruler.step) && ruler.step > 0).toBe(true)
        return true
      },
    ), RUN)
  })

  it('a valid prompt value outside the slider is accepted and never rewritten', async () => {
    expect(outsideCases.length).toBeGreaterThan(0)
    await fc.assert(fc.property(
      fc.integer({ min: 0, max: 1_000_000 }),
      fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
      (raw, fraction) => {
        const one = outsideCases[raw % outsideCases.length]!
        const { model, spec, control } = one
        const value = control.count
          ? Math.min(one.max, Math.max(one.min, Math.floor(one.min + fraction * (one.max - one.min + 1))))
          : one.min + (one.max - one.min) * fraction
        if (!control.count) fc.pre(value < (control.slider ?? control).min || value > (control.slider ?? control).max)
        const action = { type: 'physics' as const, id: 'property', model, params: [{ key: control.key, value }] }
        expect(checkModel(action), `${model}.${control.key}=${value}`).toEqual([])
        expect(settings(spec, action)[control.key], `${model}.${control.key}=${value}`).toBe(value)
        // The adapted ruler must move with the prompt, not reject it.
        const ruler = rulerFor(control, value)
        expect(ruler.min).toBeLessThanOrEqual(value)
        expect(ruler.max).toBeGreaterThanOrEqual(value)
        return true
      },
), { ...RUN, numRuns: runs(200) })
  })
})
