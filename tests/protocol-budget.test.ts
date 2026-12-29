/** 课程/书/导师协议的字符预算与关键规则回归：协议是每轮固定成本，压缩不能丢规则。 */
import { describe, expect, it } from 'vitest'

import { BOOK_PROTOCOL, EXAM_PROTOCOL, PAPER_PROTOCOL, WEB_PROTOCOL } from '../src/host/book/protocol.js'
import { COURSE_PROTOCOL } from '../src/host/course/protocol.js'
import { TUTOR_PROTOCOL, TUTOR_PROTOCOL_MARKER } from '../src/host/tutor/protocol.js'

const BUDGETS = {
  COURSE_PROTOCOL: 15_000,
  BOOK_PROTOCOL: 3_000,
  EXAM_PROTOCOL: 2_000,
  PAPER_PROTOCOL: 8_500,
  WEB_PROTOCOL: 2_000,
  TUTOR_PROTOCOL: 6_500,
} as const

describe('协议字符预算', () => {
  it('课程、书、卷子、论文、网课和导师协议都在预算内', () => {
    expect(COURSE_PROTOCOL.length, 'COURSE_PROTOCOL').toBeLessThanOrEqual(BUDGETS.COURSE_PROTOCOL)
    expect(BOOK_PROTOCOL.length, 'BOOK_PROTOCOL').toBeLessThanOrEqual(BUDGETS.BOOK_PROTOCOL)
    expect(EXAM_PROTOCOL.length, 'EXAM_PROTOCOL').toBeLessThanOrEqual(BUDGETS.EXAM_PROTOCOL)
    expect(PAPER_PROTOCOL.length, 'PAPER_PROTOCOL').toBeLessThanOrEqual(BUDGETS.PAPER_PROTOCOL)
    expect(WEB_PROTOCOL.length, 'WEB_PROTOCOL').toBeLessThanOrEqual(BUDGETS.WEB_PROTOCOL)
    expect(TUTOR_PROTOCOL.length, 'TUTOR_PROTOCOL').toBeLessThanOrEqual(BUDGETS.TUTOR_PROTOCOL)
  })

  it('课程协议保留四节、聊天规则和课型引用', () => {
    for (const heading of ['## 1. Find out', '## 2. Plan', '## 3. Teach', '## 4. Check', '## In chat']) expect(COURSE_PROTOCOL).toContain(heading)
    expect(COURSE_PROTOCOL).toContain('What kind of lesson this is')
    expect(COURSE_PROTOCOL).toContain('course_ask')
    expect(COURSE_PROTOCOL).toContain('course_plan')
    expect(COURSE_PROTOCOL).toContain('course_quiz')
    expect(COURSE_PROTOCOL).toContain('whiteboard_teach')
    expect(COURSE_PROTOCOL).toContain('Never put quiz answers in chat')
  })

  it('书、卷子、论文、网课协议保留各自的标题和关键规则', () => {
    expect(EXAM_PROTOCOL).toContain('# PAST EXAM PAPERS')
    expect(EXAM_PROTOCOL).toContain('course_topics')
    expect(BOOK_PROTOCOL).toContain("# THE LEARNER'S OWN MATERIAL")
    expect(BOOK_PROTOCOL).toContain('book_read')
    expect(WEB_PROTOCOL).toContain('# AN ONLINE COURSE')
    expect(WEB_PROTOCOL).toContain('course_plan')
    expect(PAPER_PROTOCOL).toContain('# READING A PAPER')
    expect(PAPER_PROTOCOL).toContain('book_read')
    expect(PAPER_PROTOCOL).toContain('Honest about what comes from where')
  })

  it('导师协议保留标记、五种判定、一次一问和蓝图规则', () => {
    expect(TUTOR_PROTOCOL).toContain(TUTOR_PROTOCOL_MARKER)
    expect(TUTOR_PROTOCOL).toMatch(/one question at a time/i)
    for (const verdict of ['`solid`', '`partial`', '`gap`', '`misconception`', '`skipped`']) expect(TUTOR_PROTOCOL).toContain(verdict)
    expect(TUTOR_PROTOCOL).toContain('ready-for-blueprint')
    expect(TUTOR_PROTOCOL).toMatch(/after the summary.*tutor_blueprint.*expectedRev: 0.*same turn/)
    expect(TUTOR_PROTOCOL).toMatch(/reuse existing concept and lesson IDs.*Preserve learner edits/)
    expect(TUTOR_PROTOCOL).toMatch(/nextFocus.*follow-up-misconception.*re-test.*Otherwise do not test it again/)
    expect(TUTOR_PROTOCOL).toMatch(/protocol is complete.*not load or follow any other skill/)
    expect(TUTOR_PROTOCOL).toMatch(/lesson `goal` to one or two short sentences.*80 Chinese characters.*50 English words/)
    expect(TUTOR_PROTOCOL).toMatch(/do not teach lessons in this mode.*teaching mode switch.*Never say that lessons will start/)
    expect(TUTOR_PROTOCOL.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(1200)
  })
})
