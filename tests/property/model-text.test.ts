import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { normalizeModelText } from '../../src/model/text.js'

const RUN = { numRuns: runs(150), seed: 20261214 }

describe('model text normalization (historical bug caa818f)', () => {
  it('never touches text with a real newline or without a code fence', async () => {
    await fc.assert(fc.property(fc.string({ maxLength: 240 }), (text) => {
      if (text.includes('```') && !/[\r\n]/.test(text)) return true
      // The guard exists because literal \n can be the subject of the question.
      expect(normalizeModelText(text)).toBe(text)
      return true
    }), RUN)
  })

  it('is idempotent for every input', async () => {
    await fc.assert(fc.property(fc.string({ maxLength: 240 }), (text) => {
      const once = normalizeModelText(text)
      expect(normalizeModelText(once)).toBe(once)
      return true
    }), RUN)
  })

  it('leaves no just-decoded literal escape behind in an escaped fenced block', async () => {
    const token = fc.constantFrom('```', '\\n', '\\r\\n', '\\t', '\\\\', 'print', 'a = 1', '中文')
    await fc.assert(fc.property(fc.array(token, { minLength: 1, maxLength: 8 }), (tokens) => {
      const text = `问题${tokens.join('')}\`\`\`py\nprint(a)\n\`\`\``.replaceAll('\n', '\\n')
      // Real newlines are deliberately absent: this is the only shape the repair may touch.
      expect(/[\r\n]/.test(text)).toBe(false)
      const fixed = normalizeModelText(text)
      expect(fixed).not.toContain('\\r\\n')
      expect(fixed).not.toContain('\\n')
      expect(fixed).not.toContain('\\t')
      expect(normalizeModelText(fixed)).toBe(fixed)
      return true
    }), RUN)
  })
})
