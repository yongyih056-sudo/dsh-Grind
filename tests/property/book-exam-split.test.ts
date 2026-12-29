import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { splitExam } from '../../src/model/book/split.js'
import type { InkBox } from '../../src/model/book/split.js'
import type { BookPage, PageLine } from '../../src/model/book/types.js'

const RUN = { numRuns: runs(80), seed: 20261228 }
const lineAt = (y: number, text: string): PageLine => ({ y, h: 0.02, runs: [[0.05, 0.55, text]] })

describe('exam question cuts stop before the answer (historical bug 7649036)', () => {
  it('recognises every question in order and never lets a cut, ink or low bound include its answer', async () => {
    const flags = fc.array(
      fc.record({ answer: fc.boolean(), ink: fc.boolean() }),
      { minLength: 3, maxLength: 5 },
    )
    await fc.assert(fc.property(flags, (questions) => {
      const lines: PageLine[] = []
      const ink: InkBox[] = []
      const firstY = 0.08
      const pitch = 0.15
      questions.forEach((flagsForQuestion, i) => {
        const y = firstY + i * pitch
        lines.push(lineAt(y, `${i + 1}. 第${i + 1}题：求下面数量之间的关系。`))
        if (flagsForQuestion.ink) ink.push([0.12, y + 0.025, 0.68, y + 0.07])
        if (flagsForQuestion.answer) lines.push(lineAt(y + 0.085, `【答案】 第${i + 1}题的结果。`))
      })
      const page: BookPage = { w: 1000, h: 1000, lines }
      const [paper] = splitExam([page], '2025 年期末试卷.pdf', [], [ink]).papers
      expect(paper).toBeDefined()
      const found = paper!.questions
      expect(found.map(({ no }) => no)).toEqual(questions.map((_, i) => String(i + 1)))

      for (let i = 0; i < questions.length; i += 1) {
        const question = found[i]!
        const y = firstY + i * pitch
        const answerY = y + 0.085
        const nextY = y + pitch
        const limit = questions[i]!.answer ? answerY : i + 1 < questions.length ? nextY : undefined
        expect(question.cuts.length).toBeGreaterThan(0)
        for (const cut of question.cuts) {
          expect(cut.page).toBe(1)
          expect(cut.x).toBeGreaterThanOrEqual(0)
          expect(cut.y).toBeGreaterThanOrEqual(0)
          expect(cut.w).toBeGreaterThan(0)
          expect(cut.h).toBeGreaterThan(0)
          expect(cut.x + cut.w).toBeLessThanOrEqual(1 + 1e-6)
          expect(cut.y + cut.h).toBeLessThanOrEqual(1 + 1e-6)
          if (limit !== undefined) {
            // 'low' is the furthest a crop may grow if a later-rendered figure
            // reaches beyond the text; it must also stop before the answer/question.
            const reach = cut.low ?? cut.y + cut.h
            expect(reach, JSON.stringify({ i, cut, limit, flags: questions })).toBeLessThanOrEqual(limit + 0.001)
            expect(cut.y + cut.h).toBeLessThanOrEqual(limit + 0.001)
          }
          if (questions[i]!.ink) expect(cut.y + cut.h).toBeGreaterThanOrEqual(y + 0.07 - 0.001)
        }
      }
      return true
    }), RUN)
  })
})
