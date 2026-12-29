import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { coveredOnly } from '../../src/model/course/carry.js'
import { courseSummary } from '../../src/model/course/guide.js'
import type { Course, CourseView, LessonView, PointView, QuizItem, QuizView } from '../../src/model/course/types.js'
import type { Left } from '../../src/model/course/carry.js'

const RUN = { numRuns: runs(100), seed: 20261227 }

const mark = (unfound = false): PointView => ({
  heard: false, asked: 0, right: 0, missed: false, ...(unfound ? { unfound: true } : {}),
})

const baseLesson = (id: string, title: string, points: string[], marks: PointView[], quiz?: QuizView): LessonView => ({
  id, kind: 'lesson', title, goal: '', points, minutes: 10, day: 1,
  marks, started: true, taught: false, pauses: [], done: false, ...(quiz ? { quiz } : {}),
})

describe('unfinished points are not carried as learned (historical bug cc54239)', () => {
  it('keeps only covered terms, even when an unfound term is a substring of a covered one', async () => {
    const terms = ['向量', '向量空间', '极限', '极限值', '矩阵', '矩阵乘法', '能量', '能量守恒'] as const
    const arbitrary = fc.record({
      count: fc.integer({ min: 2, max: terms.length }),
      unfound: fc.array(fc.boolean(), { minLength: terms.length, maxLength: terms.length }),
    }).map(({ count, unfound }) => {
      const missing = unfound.slice(0, count)
      // Keep both branches represented while still testing every mark subset shape.
      if (!missing.some(Boolean)) missing[0] = true
      if (missing.every(Boolean)) missing[missing.length - 1] = false
      return { count, missing }
    })
    await fc.assert(fc.property(arbitrary, ({ count, missing }) => {
      const chosen = terms.slice(0, count)
      const points = chosen.map((term) => `${term}：自己的说法`)
      const left: Left = {
        sheet: {
          words: chosen.map((word) => ({ word, def: '定义' })),
          learned: ['课前写下的结论'],
        },
      }
      const lesson = baseLesson('l1', '线性代数', points, missing.map((flag) => mark(flag)))
      const result = coveredOnly(lesson, left)
      expect(result.sheet.words.map(({ word }) => word)).toEqual(chosen.filter((_, i) => !missing[i]))
      expect(result.sheet.learned).toEqual(points.filter((_, i) => !missing[i]))
      // Properties of the result, not just of this fixture.
      expect(result.sheet.words.length).toBeLessThanOrEqual(left.sheet.words.length)
      expect(result.sheet.learned.every((line) => points.filter((_, i) => !missing[i]).includes(line))).toBe(true)
      return true
    }), RUN)
  })
})

type Kind = 'wrong' | 'right' | 'unsure' | 'unanswered'
const itemKind = fc.constantFrom<Kind>('wrong', 'right', 'unsure', 'unanswered')

const stamp = (minute: number): string => {
  const hours = Math.floor(minute / 60)
  const mins = minute % 60
  return `2026-12-20T${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00.000Z`
}

describe('course summary quiz lists (historical bug cc54239)', () => {
  it('lists each unresolved quiz item once, newest-capped, in completion-or-creation order', async () => {
    const caseArb = fc.record({
      kinds: fc.array(fc.array(itemKind, { minLength: 1, maxLength: 9 }), { minLength: 4, maxLength: 4 }),
      order: fc.uniqueArray(fc.integer({ min: 0, max: 3 }), { minLength: 4, maxLength: 4 }),
      timed: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
    })
    await fc.assert(fc.property(caseArb, ({ kinds, order, timed }) => {
      const lessons: LessonView[] = []
      const itemByQuestion = new Map<string, QuizItem>()
      for (let i = 0; i < 4; i += 1) {
        const items: QuizItem[] = kinds[i]!.map((kind, j): QuizItem => {
          const question = `q-l${i + 1}-${j}`
          const options = ['A', 'B']
          const right = j % 2
          if (kind === 'unanswered') return { question, options }
          const chosen = kind === 'right' ? right : kind === 'wrong' ? 1 - right : null
          return { question, options, chosen, right, why: 'why' }
        })
        for (const item of items) itemByQuestion.set(item.question, item)
        const answered = items.filter(({ chosen }) => chosen !== undefined).length
        const correct = items.filter(({ chosen, right }) => right !== undefined && chosen === right).length
        const position = order[i]!
        const quiz: QuizView = {
          no: 1,
          createdAt: stamp(position),
          ...(timed[i] ? { answeredAt: stamp(30 + position) } : {}),
          items, answered, correct, done: answered === items.length,
        }
        lessons.push(baseLesson(`l${i + 1}`, `Lesson ${i + 1}`, [], [], quiz))
      }
      const course: Course = {
        v: 1, sessionId: 'property', kind: 'long', topic: 'property', locale: 'en',
        createdAt: '2026-12-20T00:00:00.000Z', confirmedAt: '2026-12-20T00:00:00.000Z',
        rounds: [], lastLesson: 4,
        plan: {
          rev: 1, note: '', by: 'tutor',
          lessons: lessons.map(({ id, kind, title, goal, points, minutes, day }) => ({ id, kind, title, goal, points, minutes, day })),
        },
      }
      const view: CourseView = { course, phase: 'learning', asking: null, lessons, next: 'l1' }
      const text = courseSummary(view, undefined, '2026-12-24', 'l4')
      const section = (heading: string): string[] => {
        const lines = text.split('\n')
        const at = lines.findIndex((line) => line.startsWith(heading))
        if (at < 0) return []
        const out: string[] = []
        for (let i = at + 1; i < lines.length && lines[i]!.startsWith('- '); i += 1) out.push(lines[i]!)
        return out
      }
      const questionOf = (line: string): string => {
        const found = /"([^"]+)"/.exec(line)
        expect(found, line).not.toBeNull()
        return found![1]!
      }
      const actualWrong = section('Still wrong in quizzes').map(questionOf)
      const actualUnsure = section('Uncertain in quizzes').map(questionOf)

      const when = (lesson: LessonView): string => lesson.quiz?.answeredAt ?? lesson.quiz?.createdAt ?? ''
      const outstanding = [...lessons]
        .sort((a, b) => when(a).localeCompare(when(b)))
        .flatMap((lesson) => lesson.quiz!.items.flatMap((item) =>
          (item.right !== undefined && item.chosen !== item.right) ? [item] : []))
      const recent = outstanding.slice(-12)
      const expectedWrong = recent.filter((item) => item.chosen !== null).map(({ question }) => question)
      const expectedUnsure = recent.filter((item) => item.chosen === null).map(({ question }) => question)
      expect(actualWrong).toEqual(expectedWrong)
      expect(actualUnsure).toEqual(expectedUnsure)
      expect(new Set([...actualWrong, ...actualUnsure]).size).toBe(actualWrong.length + actualUnsure.length)
      expect(actualWrong.length + actualUnsure.length).toBe(recent.length)
      return true
    }), RUN)
  })
})
