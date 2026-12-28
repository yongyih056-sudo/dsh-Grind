/** skills/ 是给人看的讲法，导师真正看的是两份 protocol.ts。两边说的课型要一样，免得改了一边，另一边不知道。 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { COURSE_PROTOCOL } from '../src/host/course/protocol.js'
import { LECTURE_PROTOCOL } from '../src/host/lecture/protocol.js'
import { checkPlan } from '../src/model/course/check-plan.js'
import type { PlanArgs } from '../src/model/course/schema.js'
import { CardSchema } from '../src/model/lecture/schema.js'
import { checkTalk } from '../src/model/lecture/talk.js'
import { LESSON_KINDS } from '../src/model/lecture/types.js'
import type { LessonCard, Segment, Step } from '../src/model/lecture/types.js'

/** Checkouts on Windows may use CRLF; markdown fences must match on every platform. */
const skill = (name: string): string => readFileSync(new URL(`../skills/${name}.md`, import.meta.url), 'utf8').replaceAll('\r\n', '\n')

describe('五种课型', () => {
  it('skill 里写的、导师看到的、程序认的是同样五种', () => {
    for (const kind of LESSON_KINDS) {
      expect(LECTURE_PROTOCOL, kind).toContain(`\n- ${kind}: `)
      expect(skill('lesson-kinds'), kind).toMatch(new RegExp(`^## \`${kind}\` `, 'm'))
      expect(skill('plan-course'), kind).toContain(`| \`${kind}\` `)
    }
    expect(COURSE_PROTOCOL).toContain('What kind of lesson this is')
    const card = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(skill('plan-course'))![1]!) as unknown
    expect(CardSchema.parse(card).kind).toBe('idea')
  })

  const notes = { words: [{ word: 'book', def: '预订' }], learned: ['会订位子'] }
  const card: LessonCard = { kind: 'keep', want: '打电话订一张两个人的桌子', stuck: '只会说 table，说不成一句', because: '整句一起记，开口就能用', words: [{ word: 'book', plain: '订' }, { word: 'under the name of', plain: '用谁的名字订的' }], try: '订你自己要去的那家' }
  const say = (...lines: string[]): Step[] => lines.map((line) => ({ say: line }))
  const before = (steps: Step[], more: Partial<Segment> = {}): Segment => ({ v: 1, id: 's1', sessionId: 'a', seq: 1, kind: 'lesson', title: '订位子', steps, createdAt: '', card, ...more })
  const check = (now: Step[], more: Partial<Parameters<typeof checkTalk>[0]> = {}): string[] => checkTalk({ kind: 'lesson', title: '订位子', steps: now, wonder: ['在哪用得上？'], learn: 'listen', before: [], ...more }).map(({ message }) => message)

  it('要背的词一开口就能说；只见过一回的，下课前得再练', () => {
    expect(check(say('订桌子说 book a table。', '再听一遍。'), { card })).toEqual([])
    expect(check(say('订桌子说 book a table。'), { card: { ...card, kind: 'idea' } })[0]).toContain('is a new word')
    const first = [before(say('book a table。', '报名字说 under the name of Li。'))]
    expect(check(say('订房间呢？I would like to book a room。'), { before: first, last: true, notes }).join()).toMatch(/met "under the name of" in one part only/)
    expect(check(say('book a room, under the name of Li。'), { before: first, last: true, notes })).toEqual([])
  })

  it('历史课的人名国名，一开口就能说', () => {
    const names = { ...card, words: [{ word: '东德', plain: '战后德国东边那个国家' }] }
    expect(check(say('1989 年，东德的人想去西边。', '墙还在。'), { card: { ...names, kind: 'past' } })).toEqual([])
    expect(check(say('1989 年，东德的人想去西边。', '墙还在。'), { card: { ...names, kind: 'idea' } })[0]).toContain('is a new word')
  })

  it('讲做题的课，下课前得有一道是他自己做的；选了听老师讲也一样', () => {
    const solve = before(say('先看左边。'), { card: { ...card, kind: 'solve' } })
    const tell = (learn?: string): string => check(say('再看右边。'), { before: [solve], last: true, notes, learn }).join()
    expect(tell()).toContain('has not had one to solve')
    expect(tell('listen')).toContain('has not had one to solve')
    const asked = before([...say('先看左边。'), { say: '你来。', do: { type: 'ask', question: 'x 是几？' } }], { card: { ...card, kind: 'solve' } })
    expect(check(say('再看右边。'), { before: [asked], last: true, notes, learn: undefined })).toEqual([])
  })
})

describe('没学过的人，第 1 节不排满', () => {
  const lesson = (points: number, kind: 'lesson' | 'test' = 'lesson'): PlanArgs['lessons'][number] => ({ kind, title: '机会成本', en: 'Opportunity cost', goal: '算得出一个选择的机会成本', points: Array.from({ length: points }, (_, i) => `第 ${i + 1} 点`), minutes: 8, day: 1 })
  it('超过 3 点退回；学过的、后面几节、已经开课的不管', () => {
    expect(checkPlan([lesson(5), lesson(5)], true, true)).toEqual([expect.stringMatching(/^lesson 1: 5 points are too many/)])
    expect(checkPlan([lesson(3), lesson(5)], true, true)).toEqual([])
    expect(checkPlan([lesson(5)], true)).toEqual([])
  })
})
