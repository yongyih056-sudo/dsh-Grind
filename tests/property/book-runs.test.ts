import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { boxesFrom, charsOf, COLUMN_GAP, findChars, lineText } from '../../src/model/book/find.js'
import type { PageLine } from '../../src/model/book/types.js'

const RUN = { numRuns: runs(150), seed: 20261227 }
const line = (runs: PageLine['runs']): PageLine => ({ y: 0.2, h: 0.02, runs })

describe('PDF cell boundaries (historical bug 39c3cd6)', () => {
  it('lineText inserts the cell separator exactly when the horizontal gap exceeds COLUMN_GAP', async () => {
    const gap = fc.double({ min: 0, max: 0.06, noNaN: true, noDefaultInfinity: true })
    await fc.assert(fc.property(
      fc.string({ maxLength: 24 }),
      fc.string({ maxLength: 24 }),
      gap,
      (left, right, g) => {
        const expected = left + (g > COLUMN_GAP && !/\s$/.test(left) ? '   ' : '') + right
        expect(lineText(line([[0.05, 0.2, left], [0.25 + g, 0.2, right]]))).toBe(expected)
        return true
      },
    ), RUN)
  })

  it('boxesFrom keeps separate table cells separate across a column gap', async () => {
    const nonEmpty = fc.string({ minLength: 1, maxLength: 6 })
    const gap = fc.double({ min: 0, max: 0.05, noNaN: true, noDefaultInfinity: true })
    await fc.assert(fc.property(nonEmpty, nonEmpty, gap, (left, right, g) => {
      fc.pre(Math.abs(g - COLUMN_GAP) > 1e-6)
      const pageLine = line([[0.05, 0.2, left], [0.25 + g, 0.2, right]])
      const boxes = boxesFrom(charsOf(pageLine, 0))
      // A gap wider than the column threshold is a cell boundary, not a word space.
      expect(boxes).toHaveLength(g > COLUMN_GAP ? 2 : 1)
      return true
    }), RUN)
  })

  it('findChars does not splice adjacent digit columns into a number the page does not contain', async () => {
    const digits = fc.array(fc.integer({ min: 0, max: 9 }), { minLength: 1, maxLength: 4 }).map((parts) => parts.join(''))
    const gap = fc.double({ min: 0, max: 0.05, noNaN: true, noDefaultInfinity: true })
    await fc.assert(fc.property(digits, digits, gap, (left, right, g) => {
      fc.pre(Math.abs(g - COLUMN_GAP) > 1e-6)
      const page = { lines: [line([[0.05, 0.2, left], [0.25 + g, 0.2, right]])] }
      const collapsed = findChars(page, left + right)
      expect(collapsed === null).toBe(g > COLUMN_GAP)
      // The same digits with an explicit space in the snippet are allowed to span the gap.
      expect(findChars(page, `${left} ${right}`)).not.toBeNull()
      return true
    }), RUN)
  })
})
