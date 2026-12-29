/** 讲课协议的字符预算与关键内容回归：协议是每轮最大的固定成本，压缩时不能丢课型、章节或示例。 */
import { describe, expect, it } from 'vitest'

import { LECTURE_PROTOCOL, LESSON_KINDS_PROTOCOL, TOOL_DESCRIPTION } from '../../src/host/lecture/protocol.js'
import { PHYSICS } from '../../src/host/lecture/physics.js'
import { LESSON_KINDS } from '../../src/model/lecture/types.js'

/**
 * 原定冲刺目标 39,000；压到 41.9k 时再往下就要删 Board actions 的字段语义或教学规则，
 * 经 lead 同意停在 41–42k。硬上限仍是 42,000。
 */
const BUDGET = 42_000

const SECTIONS = [
  '## Teach it for real',
  '## Who is listening',
  "## The learner's road",
  '## What kind of lesson this is',
  '## How they want to be taught',
  '## How they want to learn',
  '## The card',
  '## How much to help',
  '## Writing a part',
  '## How a lesson begins and ends',
  '## What goes on the board',
  '## Board actions',
  '## Example call',
  '## Interruptions and chat',
  '## When the learner teaches you',
  '## After each call',
]

describe('讲课协议预算', () => {
  it('整份协议不超过 42,000 字符的硬上限', () => {
    expect(LECTURE_PROTOCOL.length).toBeLessThanOrEqual(BUDGET)
  })

  it('保留五个课型，且每个课型都以列表项开头', () => {
    for (const kind of LESSON_KINDS) expect(LECTURE_PROTOCOL, kind).toContain(`\n- ${kind}: `)
  })

  it('保留全部章节标题', () => {
    for (const heading of SECTIONS) expect(LECTURE_PROTOCOL, heading).toContain(`\n${heading}\n`)
  })

  it('Example call 的 JSON 示例仍可解析，并带 steps/card/wonder', () => {
    const text = /## Example call\n.*\n([\s\S]*?)\n\n## /.exec(LECTURE_PROTOCOL)?.[1]
    expect(text).toBeTruthy()
    const example = JSON.parse(text!) as { kind?: string; steps?: unknown[]; card?: unknown; wonder?: unknown[] }
    expect(example.kind).toBe('lesson')
    expect(Array.isArray(example.steps)).toBe(true)
    expect(example.steps!.length).toBeGreaterThan(0)
    expect(example.card).toBeTruthy()
    expect(Array.isArray(example.wonder)).toBe(true)
  })

  it('PHYSICS 插值仍在协议里', () => {
    expect(LECTURE_PROTOCOL).toContain(PHYSICS)
  })

  it('LESSON_KINDS_PROTOCOL 只含课型一节，并原样出现在整份协议里', () => {
    expect(LESSON_KINDS_PROTOCOL.startsWith('## What kind of lesson this is\n')).toBe(true)
    expect(LESSON_KINDS_PROTOCOL).not.toContain('## How they want to be taught')
    expect(LECTURE_PROTOCOL).toContain(LESSON_KINDS_PROTOCOL)
    for (const kind of LESSON_KINDS) expect(LESSON_KINDS_PROTOCOL, kind).toContain(`\n- ${kind}: `)
    expect(LESSON_KINDS_PROTOCOL.length).toBeLessThan(LECTURE_PROTOCOL.length)
  })

  it('工具描述仍然导出且非空', () => {
    expect(TOOL_DESCRIPTION.length).toBeGreaterThan(0)
    expect(TOOL_DESCRIPTION).toContain('Whiteboard Lecture Protocol')
  })
})
