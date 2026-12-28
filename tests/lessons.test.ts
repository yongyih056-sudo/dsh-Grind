/**
 * 示范课要用导师真能用的东西写：每一段都过一遍上课时的真检查，学生怎么答都要过。
 * 再看一遍内容：是不是先卡住、先用过，才说出名字，对不对得上 `skills/teach.md` 里的规矩。
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { foldBoard } from '../src/client/lecture/fold.js'
import type { Beat } from '../src/client/lecture/order.js'
import { earlierOf } from '../src/client/lecture/views/earlier.js'
import { actionsOf, checkSteps, elementsOf } from '../src/model/lecture/check.js'
import { StepSchema } from '../src/model/lecture/schema.js'
import type { Segment, Step } from '../src/model/lecture/types.js'
import { cost } from '../tools/lessons/cost.js'
import { heed } from '../tools/lessons/heed.js'
import { place } from '../tools/lessons/place.js'
import { reach } from '../tools/lessons/reach.js'
import { snow } from '../tools/lessons/snow.js'
import { talk } from '../tools/lessons/talk.js'
import type { Lesson, Said } from '../tools/lessons/types.js'

const segment = (steps: Step[]): Pick<Segment, 'steps'> => ({ steps })
/** 每一段都把每个选项、自己写的话和跳过各走一遍。前面几段照第一个不同的选项走。 */
function* routes(lesson: Lesson): Generator<Said[]> {
  const options = lesson.parts.map((part, i) => { const ask = part.steps(null, Array.from({ length: i }, () => null)).at(-1)?.do; return ask?.type === 'ask' ? [...(ask.options ?? []), null, '我觉得是因为它跟别的不一样，所以就这样了吧'] : [null] })
  const most = Math.max(...options.map(({ length }) => length))
  for (let n = 0; n < most; n += 1) for (const first of options[0]!) yield options.map((list, i) => (i === 0 ? first : list[n % list.length]!))
}

describe.each([['雪花', snow], ['机会成本', cost], ['大模型 1', talk], ['大模型 2', place], ['大模型 3', heed], ['两个按钮', reach]] as const)('示范课：%s', (_, lesson) => {
  it('学生怎么答，每一段都过得了上课时的检查', () => {
    for (const said of routes(lesson)) {
      const before: Pick<Segment, 'steps'>[] = []
      lesson.parts.forEach((part, i) => {
        const steps = part.steps(said[i - 1] ?? null, said)
        steps.forEach((step) => { const { error } = StepSchema.safeParse(step); expect(error?.issues, `${part.title}：${step.say}`).toBeUndefined() })
        expect(steps.length, part.title).toBeLessThanOrEqual(9)
        const input = { onBoard: elementsOf(before), drawn: actionsOf(before), checkTex: () => null }
        expect(checkSteps({ kind: 'lesson', steps, ...input }), `${part.title}（${said.join(' / ')}）`).toEqual([])
        before.push(segment(steps))
        for (const { q, steps: answer } of part.wonder ?? []) expect(checkSteps({ kind: 'answer', steps: answer, onBoard: elementsOf(before), drawn: actionsOf(before), checkTex: () => null }), q).toEqual([])
      })
    }
  })
  it('守得住上课的规矩', () => {
    const parts = lesson.parts.map((part, i) => part.steps(null, Array.from({ length: i }, () => null)))
    const cards = parts.map((steps) => steps.filter(({ do: one }) => one?.type === 'write' && one.style === 'key').length)
    expect(cards.reduce((a, b) => a + b)).toBeLessThanOrEqual(2)
    expect(cards.slice(0, Math.floor(parts.length / 2)).every((n) => n === 0)).toBe(true)
    // 除了收尾那段，每一段都停在轮到学生的地方
    expect(parts.slice(0, -1).every((steps) => steps.at(-1)?.do?.type === 'ask')).toBe(true)
  })
})

it('两个按钮：先用过，才说名字；板子上的花样也够多', () => {
  const parts = reach.parts.map((part, i) => part.steps(null, Array.from({ length: i }, () => null)))
  const text = parts.map((steps) => JSON.stringify(steps))
  const first = (word: string): number => text.findIndex((one) => one.includes(word))
  expect([first('向量'), first('线性组合')]).toEqual([4, 4])
  expect(['张成', '数乘', '系数', '坐标', '定义'].filter((word) => first(word) >= 0)).toEqual([])
  expect(['显然', '规定', '可以证明', '众所周知'].filter((word) => first(word) >= 0)).toEqual([])
  // 卡住（第 4 段）在前，新办法（第 5 段）在后
  expect(first('倒着按')).toBe(4)
  expect(new Set(parts.flat().flatMap(({ do: one }) => (one ? [one.type] : []))).size).toBeGreaterThanOrEqual(7)
})

it('讲法里的示范，就是这节课真的那三段', () => {
  const source = readFileSync(new URL('../skills/teach-idea.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n')
  const shown = [...source.matchAll(/```json\n([\s\S]*?)\n```/g)].map(([, text]) => JSON.parse(text!) as unknown)
  const real = ([[0, null], [3, '3 个：第一下、第二下、第三下各按什么'], [4, '多按几下，总能碰上']] as const).map(([i, said]) => { const { title, steps, wonder = [] } = reach.parts[i]!; return { kind: 'lesson', title, steps: steps(said, []), wonder: wonder.map(({ q }) => q) } })
  expect(shown).toEqual(real)
})

it('前面写过的板书留在旁边：账补齐了只留补齐的那份，正在补的时候不重复摆', () => {
  const beats = cost.parts.flatMap((part, i) => {
    const steps = part.steps(null, Array.from({ length: i }, () => null))
    const one = { id: `s${i + 1}`, kind: 'lesson', title: part.title, steps } as unknown as Segment
    return steps.map((step, index): Beat => ({ segment: one, step, index, key: `${one.id}:${index}`, part: one.id }) as Beat)
  })
  const groups = foldBoard(beats)
  const written = groups.map((_, i) => earlierOf(groups, i).map(({ text }) => text))
  expect(written[0]).toEqual([])
  expect(written[1]).toHaveLength(1)
  expect(written[2]!.join()).not.toContain('还有吗')
  expect(written[3]!.filter((text) => text.includes('演唱会的账'))).toEqual(['**演唱会的账** · 掏的钱：0 元 · 放掉的：**200 元** · 一共：0 + 200 = **200 元**'])
  expect(written[5]).toHaveLength(4)
})
