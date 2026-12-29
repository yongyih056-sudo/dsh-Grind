/** 缓存只省重复计算：结果要和没缓存时逐项一样，不同输入不能串，条数有上限，调用方改不动缓存。 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { demosFor } from '../../src/host/lecture/demos.js'
import type { PlanLesson } from '../../src/model/course/types.js'
import { clearOfferCache, OFFER_CACHE_LIMIT, offerCacheStats, offersFor, type ShelfLesson } from '../../src/model/lecture/shelf.js'
import { lessons } from './shelf-lessons.js'

const planned = (title: string): [PlanLesson, string] => {
  const { topic, want: _, ...one } = lessons.find((each) => each.title === title)!
  return [{ id: 'l1', kind: 'lesson', goal: '', minutes: 20, day: 1, ...one, points: [...one.points ?? []] } as PlanLesson, topic!]
}
const standard = lessons.find((each) => each.title === '标准误')!

describe('实验匹配缓存', () => {
  beforeEach(() => { clearOfferCache() })

  it('命中缓存的结果与未缓存时逐项一致', async () => {
    // 另起一份模块实例，它的缓存是空的，用来当未缓存的参照。
    vi.resetModules()
    const fresh = await import('../../src/model/lecture/shelf.js')
    for (const lesson of lessons) {
      fresh.clearOfferCache()
      const expected = fresh.offersFor(lesson)
      clearOfferCache()
      const first = offersFor(lesson)
      const second = offersFor(lesson)
      expect(first).toStrictEqual(expected)
      expect(second).toStrictEqual(expected)
    }
  })

  it('undefined 与空串、空数组、0 分开记，显式 undefined 与省略算同一个输入', () => {
    const base: ShelfLesson = { title: '标准误' }
    const variants: ShelfLesson[] = [
      base,
      { ...base, en: '' },
      { ...base, ask: '' },
      { ...base, points: [] },
      { ...base, topic: '' },
      { ...base, unit: '' },
      { ...base, now: '' },
      { ...base, selected: 0 },
      { ...base, segment: '' },
    ]
    for (const variant of variants) offersFor(variant)
    expect(offerCacheStats()).toMatchObject({ size: variants.length, misses: variants.length, hits: 0 })
    offersFor({ ...base, en: undefined, ask: undefined, points: undefined, topic: undefined, unit: undefined, now: undefined, selected: undefined, segment: undefined })
    expect(offerCacheStats()).toMatchObject({ size: variants.length, misses: variants.length, hits: 1 })
  })

  it('每个字段都进键：改一个值就要重新算，值相同则命中', () => {
    const base: ShelfLesson = {
      title: '标准误', en: 'Standard error', ask: '为什么？', points: ['样本量', '标准差'],
      topic: '统计', unit: '抽样', now: '现在', selected: 1, segment: '引入',
    }
    const changed: ShelfLesson[] = [
      { ...base, title: '标准误（改）' },
      { ...base, en: 'Standard errors' },
      { ...base, ask: '为什么改？' },
      { ...base, points: ['样本量', '标准差', '再加一点'] },
      { ...base, points: ['样本量', '标准差'] },
      { ...base, points: ['标准差', '样本量'] },
      { ...base, topic: '统计（改）' },
      { ...base, unit: '抽样（改）' },
      { ...base, now: '现在（改）' },
      { ...base, selected: 2 },
      { ...base, segment: '引入（改）' },
    ]
    offersFor(base)
    for (const lesson of changed) offersFor(lesson)
    // base 和内容相同的那条 points 命中，其余 10 条各算一次。
    expect(offerCacheStats()).toMatchObject({ size: 11, misses: 11, hits: 1 })
  })

  it('调用后改输入数组不会污染已缓存的结果', () => {
    const points = ['样本量', '标准差']
    const lesson: ShelfLesson = { title: '标准误', points }
    const first = offersFor(lesson)
    points.push('样本量越多，均值越稳')
    const second = offersFor(lesson)
    expect(offerCacheStats()).toMatchObject({ misses: 2, hits: 0 })
    expect(first).toStrictEqual(offersFor({ title: '标准误', points: ['样本量', '标准差'] }))
    expect(second).toStrictEqual(offersFor({ title: '标准误', points: ['样本量', '标准差', '样本量越多，均值越稳'] }))
  })

  it('重复调用命中，返回的数组和条目都可以被调用方修改而不污染缓存', () => {
    const lesson: ShelfLesson = {
      title: standard.title, en: standard.en, ask: standard.ask, points: [...standard.points],
      topic: standard.topic, unit: standard.unit,
    }
    const first = offersFor(lesson)
    expect(first.length).toBeGreaterThan(0)
    const expected = first.map((offer) => ({ ...offer }))
    const second = offersFor(lesson)
    expect(second).toStrictEqual(expected)
    expect(second).not.toBe(first)
    expect(second[0]).not.toBe(first[0])
    expect(offerCacheStats()).toMatchObject({ size: 1, hits: 1, misses: 1 })

    first.push({ model: 'not-a-model', sure: true })
    const mutable = first as { model: string; sure: boolean; point?: number | undefined }[]
    mutable[0]!.model = 'not-a-model'
    mutable[0]!.sure = !mutable[0]!.sure
    const third = offersFor(lesson)
    expect(third).toStrictEqual(expected)
    expect(offerCacheStats()).toMatchObject({ size: 1, hits: 2, misses: 1 })
  })

  it('缓存有上限，淘汰最久没用的，淘汰后仍算得对', () => {
    const total = OFFER_CACHE_LIMIT + 5
    const inputs: ShelfLesson[] = Array.from({ length: total }, (_, i) => ({ title: `缓存上限测试 ${i}` }))
    for (const input of inputs) offersFor(input)
    expect(offerCacheStats()).toMatchObject({ size: OFFER_CACHE_LIMIT, misses: total, hits: 0, evictions: 5 })

    // 最早的五条已被淘汰，再问要重新算。
    const before = offerCacheStats()
    offersFor(inputs[0]!)
    expect(offerCacheStats()).toMatchObject({
      size: OFFER_CACHE_LIMIT, misses: before.misses + 1, hits: before.hits, evictions: before.evictions + 1,
    })

    // 最近用过的还在，直接命中。
    const after = offerCacheStats()
    offersFor(inputs[total - 1]!)
    expect(offerCacheStats()).toMatchObject({ hits: after.hits + 1, misses: after.misses })
  })

  it('demosFor 重复构建提示词时复用缓存，输出不变', () => {
    const [lesson, topic] = planned('标准误')
    const first = demosFor(undefined, lesson, topic)
    const afterFirst = offerCacheStats()
    expect(afterFirst.misses).toBeGreaterThan(0)
    const second = demosFor(undefined, lesson, topic)
    expect(second).toBe(first)
    expect(offerCacheStats().hits).toBeGreaterThan(afterFirst.hits)
  })
})
