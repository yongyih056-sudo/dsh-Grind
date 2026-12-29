/** 课程协议按阶段给：摸底/排课不背整份讲课协议，确认路线后才给；书/卷子/论文/网课仍按带了什么给。 */
import { describe, expect, it } from 'vitest'

import { BOOK_PROTOCOL, EXAM_PROTOCOL, PAPER_PROTOCOL, WEB_PROTOCOL } from '../src/host/book/protocol.js'
import { COURSE_PROTOCOL } from '../src/host/course/protocol.js'
import { COURSE_PROTOCOL_INTAKE, COURSE_PROTOCOL_PLANNING } from '../src/host/course/protocol-split.js'
import { courseProtocols, registerCoursePrompt } from '../src/host/course/prompt.js'
import { LECTURE_PROTOCOL, LESSON_KINDS_PROTOCOL } from '../src/host/lecture/protocol.js'
import type { Course } from '../src/model/course/types.js'

const base = {
  v: 1, sessionId: 'sess-0', kind: 'short', topic: 'Calculus', locale: 'en', createdAt: '2026-12-28T12:00:00.000Z',
  rounds: [], lastLesson: 0,
} as const

const asking = { ...base, rounds: [{ id: 'r1', askedAt: '', questions: [], answers: undefined }] } as unknown as Course
const planning = { ...base, basics: [{ question: 'Goal?', answer: 'Understand derivatives.' }], rounds: [{ id: 'r1', askedAt: '', questions: [], answers: ['yes'] }] } as unknown as Course
const draft = { ...planning, plan: { rev: 1, note: 'route', lessons: [], by: 'tutor' } } as unknown as Course
const learning = { ...draft, confirmedAt: '2026-12-28T12:00:00.000Z' } as unknown as Course

describe('课程协议按阶段取用', () => {
  it('摸底只给第 1 节和聊天规则，排课给第 1、2 节，上课才给完整版', () => {
    expect(COURSE_PROTOCOL_INTAKE).toContain('## 1. Find out')
    expect(COURSE_PROTOCOL_INTAKE).not.toContain('## 2. Plan')
    expect(COURSE_PROTOCOL_INTAKE).not.toContain('## 3. Teach')
    expect(COURSE_PROTOCOL_INTAKE).not.toContain('## 4. Check')
    expect(COURSE_PROTOCOL_INTAKE).toContain('## In chat')

    expect(COURSE_PROTOCOL_PLANNING).toContain('## 1. Find out')
    expect(COURSE_PROTOCOL_PLANNING).toContain('## 2. Plan')
    expect(COURSE_PROTOCOL_PLANNING).not.toContain('## 3. Teach')
    expect(COURSE_PROTOCOL_PLANNING).not.toContain('## 4. Check')
    expect(COURSE_PROTOCOL_PLANNING).toContain('## In chat')

    expect(COURSE_PROTOCOL).toContain('## 3. Teach')
    expect(COURSE_PROTOCOL).toContain('## 4. Check')
    expect(COURSE_PROTOCOL_INTAKE.length).toBeLessThan(COURSE_PROTOCOL_PLANNING.length)
    expect(COURSE_PROTOCOL_PLANNING.length).toBeLessThan(COURSE_PROTOCOL.length)
  })

  it('摸底/排课/草稿阶段不注入整份讲课协议；排课和草稿给课型说明', () => {
    for (const course of [asking, planning, draft]) {
      const text = courseProtocols(course).join('\n\n')
      expect(text).not.toContain(LECTURE_PROTOCOL)
      expect(text).not.toContain('# WHITEBOARD LECTURE PROTOCOL')
    }
    expect(courseProtocols(asking).join('\n\n')).not.toContain(LESSON_KINDS_PROTOCOL)
    expect(courseProtocols(planning).join('\n\n')).toContain(LESSON_KINDS_PROTOCOL)
    expect(courseProtocols(draft).join('\n\n')).toContain(LESSON_KINDS_PROTOCOL)
    expect(courseProtocols(asking).join('\n\n')).toContain(COURSE_PROTOCOL_INTAKE)
    expect(courseProtocols(planning).join('\n\n')).toContain(COURSE_PROTOCOL_PLANNING)
    expect(courseProtocols(draft).join('\n\n')).toContain(COURSE_PROTOCOL_PLANNING)
  })

  it('确认路线后给完整课程协议和整份讲课协议，不再重复课型节', () => {
    const text = courseProtocols(learning).join('\n\n')
    expect(text).toContain(COURSE_PROTOCOL)
    expect(text).toContain(LECTURE_PROTOCOL)
    expect(text).toContain('Never learned it: teach the first step like to anybody new')
    expect(text).not.toContain(COURSE_PROTOCOL_INTAKE)
    expect(text).not.toContain(COURSE_PROTOCOL_PLANNING)
    // 课型节只在整份讲课协议里出现一次，不再额外重复。
    expect(text.split('## What kind of lesson this is')).toHaveLength(2)
  })

  it('书、卷子、论文、网课的附加协议仍按带了什么给', () => {
    const books = [
      { id: 'b1', kind: 'pdf', picks: [[1, 2]], chapters: [] },
      { id: 'b2', kind: 'web', picks: [[1, 1]], chapters: [] },
      { id: 'b3', kind: 'pdf', picks: [[1, 1]], chapters: [], article: { parts: [] } },
    ]
    const text = courseProtocols({ ...learning, books, exam: { papers: [], files: [] } } as never).join('\n\n')
    expect(text).toContain(BOOK_PROTOCOL)
    expect(text).toContain(WEB_PROTOCOL)
    expect(text).toContain(PAPER_PROTOCOL)
    expect(text).toContain(EXAM_PROTOCOL)
  })

  it('注册到 systemPrompt 的 section 也按阶段取用', () => {
    const sections: { name: string; text: (assembly: unknown) => string }[] = []
    const stub = { section: (options: { name: string; text: (assembly: unknown) => string }) => { sections.push(options); return () => {} }, context: () => () => {} }
    const store = { has: () => true, record: () => asking } as never
    registerCoursePrompt(stub as never, store, undefined, () => true)
    const section = sections.find(({ name }) => name === 'learning-course:protocol')!
    const text = section.text({ agent: { id: 'sess-0' } })
    expect(text).toContain(COURSE_PROTOCOL_INTAKE)
    expect(text).not.toContain(LECTURE_PROTOCOL)
  })
})
