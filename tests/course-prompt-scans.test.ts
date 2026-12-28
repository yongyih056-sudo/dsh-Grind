/** 课程上下文一次构建只扫一遍 segments 表，不随课节数增加。 */
import { describe, expect, it } from 'vitest'

import { CourseStore } from '../src/host/course/store.js'
import { registerCoursePrompt } from '../src/host/course/prompt.js'
import { LectureStore } from '../src/host/lecture/store.js'
import type { Lecture, Segment } from '../src/model/lecture/types.js'

const NOW = '2026-12-28T12:00:00.000Z'
const SESSION = 'sess-0'

function makeLecture(key: string, parts: number): { lecture: Lecture; segments: Segment[] } {
  const segments = Array.from({ length: parts }, (_, p): Segment => ({
    v: 1, id: `s${p + 1}`, sessionId: key, seq: p + 1, kind: 'lesson', title: `Part ${p + 1}`,
    steps: [{ say: `Part ${p + 1} explains one idea.` }], createdAt: NOW, covers: [1], ...(p === parts - 1 ? { last: true } : {}),
  }))
  const lecture = { v: 1, sessionId: key, topic: `Topic ${key}`, locale: 'en', rules: 1, createdAt: NOW, finishedAt: NOW, heardTo: parts, from: 1, cursor: { segmentId: `s${parts}`, step: 0 } } as Lecture
  return { lecture, segments }
}

describe('course prompt scan budget', () => {
  it('scans the segments table at most once per context build, regardless of lesson count', () => {
    const lectureRecords = new Map<string, Lecture>()
    const segmentRecords = new Map<string, Segment>()
    const add = (key: string, parts: number): void => {
      const made = makeLecture(key, parts)
      lectureRecords.set(key, made.lecture)
      for (const segment of made.segments) segmentRecords.set(`${key}--${segment.id}`, segment)
    }
    const lessons = Array.from({ length: 12 }, (_, i) => ({
      id: `l${i + 1}`, kind: 'lesson' as const, title: `Lesson ${i + 1}`, goal: `Goal ${i + 1}`,
      points: [`point ${i + 1}`], minutes: 20, day: i + 1, unit: `Unit ${Math.floor(i / 4) + 1}`,
    }))
    for (let i = 1; i <= 11; i += 1) add(`${SESSION}--l${i}`, 3)
    for (let j = 1; j <= 30; j += 1) add(`noise-${j}`, 5)
    const course = {
      v: 1, sessionId: SESSION, kind: 'short', topic: 'Calculus', locale: 'en', createdAt: NOW,
      basics: [{ question: 'Goal?', answer: 'Understand derivatives.' }], rounds: [],
      plan: { rev: 1, note: 'route', lessons, by: 'tutor' }, lastLesson: 12, open: 'l12', confirmedAt: NOW, startOn: '2026-12-01',
    }
    let scans = 0
    const lectureDomain = {
      table(name: string) {
        if (name === 'lectures') return { get: (id: string) => lectureRecords.get(id), entries: () => lectureRecords.entries() }
        if (name === 'segments') return { entries: () => { scans += 1; return segmentRecords.entries() } }
        throw new Error(`unexpected table ${name}`)
      },
    }
    const lectureStore = new LectureStore(lectureDomain as never)
    const courseDomain = {
      table(name: string) {
        if (name === 'courses') return { get: (id: string) => (id === SESSION ? course : undefined), entries: () => new Map([[SESSION, course]]).entries() }
        if (name === 'quizzes') return { entries: () => new Map().entries() }
        throw new Error(`unexpected table ${name}`)
      },
    }
    const courseStore = new CourseStore(courseDomain as never, lectureStore)
    const contexts: { name: string; text: (assembly: unknown) => string }[] = []
    const stubPrompt = { section: () => () => {}, context: (options: { name: string; text: (assembly: unknown) => string }) => { contexts.push(options); return () => {} } }
    registerCoursePrompt(stubPrompt as never, courseStore, lectureStore, () => true, () => false)
    const context = contexts.find(({ name }) => name === 'learning-course:state')!
    const text = context.text({ agent: { id: SESSION } })
    expect(text.length).toBeGreaterThan(0)
    expect(scans).toBeLessThanOrEqual(1)
  })
})
