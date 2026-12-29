/** 大写小写听得出来：只在会听混的时候说「大 P」「小 p」。 */
import { expect, it } from 'vitest'

import { beatLines, saidIn } from '../../src/client/lecture/playing.js'
import type { Beat } from '../../src/client/lecture/order.js'
import { linesOf } from '../../src/model/lecture/said.js'

const heard = (say: string, around?: string): string => linesOf(say, around).map(({ aloud }) => aloud).join('')

it('基因型每个字母都说清，字幕照旧', () => {
  const say = '两个 $Pp$ 亲本随机结合：$PP$ 开紫花，$Pp$ 也开紫花，只有 $pp$ 开白花。'
  expect(heard(say)).toBe('两个大 P 小 p 亲本随机结合：大 P 大 P 开紫花，大 P 小 p 也开紫花，只有小 p 小 p 开白花。')
  expect(linesOf(say).map(({ text }) => text).join('')).toBe(say)
  expect(heard('比是 $1PP:2Pp:1pp$。')).toBe('比是一大 P 大 P 比二大 P 小 p 比一小 p 小 p。')
  expect(heard('AaBb 产生 AB、ab 两种。')).toBe('大 A 小 a 大 B 小 b 产生大 A 大 B、小 a 小 b 两种。')
})

it('后面单说一个 pp，看这一段前面讲过什么', () => {
  expect(heard('只有 $pp$ 开白花。')).toBe('只有 p p 开白花。')
  const segment = { steps: [{ say: '亲本是 $Pp$。' }, { say: '只有 $pp$ 开白花。' }] }
  const beat = { segment, step: segment.steps[1], index: 1 } as unknown as Beat
  expect(beatLines(beat, undefined, undefined).map(({ aloud }) => aloud)).toEqual(['只有小 p 小 p 开白花。'])
  // 提前备的和真的念的是同一句，不然 DeepSeek 的声音要合成两次
  expect(linesOf(beat.step.say, saidIn(beat))).toEqual(beatLines(beat, undefined, undefined))
})

it.each([
  ['概率是 $P(X = x)$。', '概率是 P，大 X 等于小 x。'],
  ['$\\sigma$ 和 $\\Sigma$。', '小 sigma 和大 sigma。'],
  ['We need $P(X = x)$.', 'We need P of capital X equals lowercase x.'],
])('同一步里大写小写都有：%s', (say, aloud) => { expect(heard(say)).toBe(aloud) })

it.each([
  ['合力 $F = ma$。', '合力 F 等于 m a。'],
  ['质量 $M$ 的车走了 5 m。', '质量 M 的车走了 5 m。'],
  ['算 $\\frac{dD}{dt} = 3$。', '算 d D 比 d t 等于 3。'],
  ['选 A，因为 $a > 0$。', '选 A，因为 a 大于 0。'],
  ['X 射线沿 $x$ 轴射入。', 'X 射线沿 x 轴射入。'],
  ['大写 P 是显性，小写 p 是隐性。', '大写 P 是显性，小写 p 是隐性。'],
  ['A body has a mass $m$.', 'A body has a mass m.'],
])('不会听混的，不多说：%s', (say, aloud) => { expect(heard(say)).toBe(aloud) })
