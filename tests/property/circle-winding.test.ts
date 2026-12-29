import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { regionOf } from '../../src/client/lecture/circle/shape.js'
import type { Dot } from '../../src/client/lecture/circle/shape.js'

const RUN = { numRuns: runs(120), seed: 20261228 }

function regular(n: number, radius: number, rotation: number): Dot[] {
  return Array.from({ length: n }, (_, i) => {
    const angle = rotation + (Math.PI * 2 * i) / n
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  })
}

describe('circle winding is not parity (historical bug 6f249ac)', () => {
  it('retracing or reversing a loop never reverses what is inside it', async () => {
    await fc.assert(fc.property(
      fc.integer({ min: 3, max: 12 }),
      fc.double({ min: 20, max: 80, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: 0, max: Math.PI * 2, noNaN: true, noDefaultInfinity: true }),
      fc.integer({ min: 1, max: 5 }),
      fc.array(fc.double({ min: 0, max: 0.7, noNaN: true, noDefaultInfinity: true }), { minLength: 1, maxLength: 4 }),
      (n, radius, rotation, copies, scales) => {
        const loop = regular(n, radius, rotation)
        const traced = Array.from({ length: copies }, () => loop).flat()
        const original = regionOf(loop)
        const repeated = regionOf(traced)
        const reversed = regionOf([...loop].reverse())
        expect(original.kind).toBe('loop')
        for (const scale of scales) {
          const point = { x: loop[0]!.x * scale, y: loop[0]!.y * scale }
          // Any point between the centre and a vertex is strictly inside this convex loop.
          expect(original.has(point)).toBe(true)
          expect(repeated.has(point)).toBe(true)
          expect(reversed.has(point)).toBe(true)
        }
        return true
      },
    ), RUN)
  })
})
