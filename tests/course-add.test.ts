/** 想多学就接着加：只交新的几节，别的课原样不动，后面的日子自动往后挪。 */
import { describe, expect, it } from 'vitest'

import { addLessons } from '../src/model/course/add.js'
import type { PlanLesson } from '../src/model/course/types.js'
import { unitsOf } from '../src/model/course/units.js'
import { BASICS, lesson, QUESTIONS, start } from './course-flow.js'

const one = (id: string, day: number, unit?: string, kind: PlanLesson['kind'] = 'lesson'): PlanLesson => ({ id, kind, title: id, goal: '', points: [], minutes: 10, day, ...(unit ? { unit } : {}) })
/** 向量三节（第三节是测试），隔一天，矩阵两节。 */
const ROUTE = [one('l1', 1, '向量'), one('l2', 2, '向量'), one('l3', 3, '向量', 'test'), one('l4', 5, '矩阵'), one('l5', 5, '矩阵')]
const look = (route: PlanLesson[] | string) => (typeof route === 'string' ? route : route.map(({ id, day, unit }) => `${id}@${day}${unit ? ` ${unit}` : ''}`))

describe('加在哪', () => {
  it('在一个单元中间加：跟着那一节，后面的日子往后挪，休息的那天还在', () => {
    expect(look(addLessons(ROUTE, new Set(['l1']), [one('n1', 3), one('n2', 4, '向量')], { after: 'l2' }))).toEqual(['l1@1 向量', 'l2@2 向量', 'n1@3 向量', 'n2@4 向量', 'l3@5 向量', 'l4@7 矩阵', 'l5@7 矩阵'])
  })
  it('把一节拆成几节：换掉它，别的不动；上过的换不掉', () => {
    expect(look(addLessons(ROUTE, new Set(['l1']), [one('n1', 2), one('n2', 2)], { insteadOf: ['l2'] }))).toEqual(['l1@1 向量', 'n1@2 向量', 'n2@2 向量', 'l3@3 向量', 'l4@5 矩阵', 'l5@5 矩阵'])
    expect(addLessons(ROUTE, new Set(['l1', 'l2']), [one('n1', 2)], { insteadOf: ['l2'] })).toContain('l2 has started')
  })
  it('加新单元：放到那个单元的后面，不把它切成两半；日子写早了也不会跑到前面', () => {
    expect(look(addLessons(ROUTE, new Set(), [one('n1', 1, '行列式'), one('n2', 1, '行列式')], { after: 'l1' }))).toEqual(['l1@1 向量', 'l2@2 向量', 'l3@3 向量', 'n1@3 行列式', 'n2@3 行列式', 'l4@5 矩阵', 'l5@5 矩阵'])
    expect(look(addLessons(ROUTE, new Set(), [one('n1', 6, '特征值')], { after: 'l5' }))).toEqual([...look(ROUTE), 'n1@6 特征值'])
  })
  it('写了路线上别处的单元，说清该怎么交；没有这一节，也说清', () => {
    expect(addLessons([...ROUTE, one('l6', 6, '特征值')], new Set(), [one('n1', 6, '特征值')], { after: 'l1' })).toContain('"特征值" is already on the route')
    expect(addLessons(ROUTE, new Set(), [one('n1', 6)], { after: 'l99' })).toBe('there is no lesson l99 on the route')
  })
  it('考试的日子推不得，上过的课日子也不改：新课挤在中间的日子里', () => {
    expect(look(addLessons(ROUTE, new Set(), [one('n1', 9)], { after: 'l2' }, true))).toEqual(['l1@1 向量', 'l2@2 向量', 'n1@3 向量', 'l3@3 向量', 'l4@5 矩阵', 'l5@5 矩阵'])
    expect(look(addLessons(ROUTE, new Set(['l1', 'l2', 'l3']), [one('n1', 9)], { after: 'l1' }))).toEqual(['l1@1 向量', 'n1@2 向量', 'l2@2 向量', 'l3@3 向量', 'l4@5 矩阵', 'l5@5 矩阵'])
  })
  it('以前排的课没写单元名：加了新单元，原来的几个单元还是原来的样子', () => {
    const old = [one('a', 1), one('b', 2), { ...one('t', 3, undefined, 'test'), title: '阶段测验一：向量' }, one('c', 4), one('d', 5), { ...one('u', 6, undefined, 'test'), title: '综合测验：矩阵' }]
    const more = addLessons(old, new Set(), [one('n', 7, '特征值')], { after: 'u' })
    expect(unitsOf(more as PlanLesson[]).map(({ name, lessons }) => [name, lessons.length])).toEqual([['向量', 3], ['矩阵', 3], ['特征值', 1]])
  })
})

describe('走真的接口和工具', () => {
  const big = (count: number) => Array.from({ length: count }, (_, i) => ({ ...lesson(`第${i + 1}节`, i + 1), goal: `会做第${i + 1}题`, points: [`名字${i + 1}（Name）：一句大白话`], unit: `第${Math.floor(i / 5) + 1}块` }))
  const learning = async (count: number) => {
    const it = await start('long')
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
    await it.use(it.a, 'course_plan', { note: '一整门课', lessons: big(count) })
    await it.post('/plan/confirm', { rev: 1, today: '2026-12-24' })
    return it
  }

  it('加了一次又一次，早就过了 60 节也行；别的课一个字不变，只报新加的', async () => {
    const it = await learning(58)
    const before = (await it.post('/way', { way: 'direct' })).view.lessons
    const said = await it.use(it.a, 'course_plan', { note: '第 1 块拆细了', after: 'l2', lessons: [lesson('多练几道', 3), lesson('成立的条件', 3)] })
    expect(said).toMatchObject({ ok: true, lessonCount: 60, added: [{ id: 'l59' }, { id: 'l60' }] })
    expect(said.lessons).toBeUndefined()
    await it.use(it.a, 'course_plan', { note: '又加了一块', after: 'l58', lessons: Array.from({ length: 9 }, (_, i) => ({ ...lesson(`新${i + 1}`, 70 + i), unit: '新的一块' })) })
    const { lessons } = (await it.post('/way', { way: 'story' })).view
    expect(lessons).toHaveLength(69)
    for (const old of before) expect(lessons.find(({ id }) => id === old.id)).toMatchObject({ title: old.title, goal: old.goal, points: old.points, unit: old.unit })
    expect(lessons.slice(0, 5).map(({ id }) => id)).toEqual(['l1', 'l2', 'l59', 'l60', 'l3'])
  })
  it('还没有路线就说要加，退回去；一开始就很长的课，远处的单元只给导师看名字', async () => {
    const it = await start('long')
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
    await expect(it.use(it.a, 'course_plan', { note: '加', after: 'l1', lessons: [lesson('甲')] })).rejects.toThrow('there is no route yet')
    const long = await learning(45)
    const { text } = await long.sees(long.a)
    expect(text).toContain('会做第10题')
    expect(text).toContain('"第11节 (Limit)"')
    expect(text).toContain('points: "名字11（Name）"')
    expect(text).not.toContain('会做第11题')
  })
})

describe('加在已上过的课前面', () => {
  it('前面没上的课往后挪，但不会挤到后面已上过的那节后面去', () => {
    const plan = [one('l1', 1), one('l2', 3), one('l3', 4), one('l4', 5)]
    const out = look(addLessons(plan, new Set(['l4']), [one('n1', 4)], { after: 'l1' }))
    expect(out).toEqual(['l1@1', 'n1@4', 'l2@5', 'l3@5', 'l4@5'])
    const days = (addLessons(plan, new Set(['l4']), [one('n1', 4)], { after: 'l1' }) as PlanLesson[]).map(({ day }) => day)
    expect(days.every((day, i) => i === 0 || day >= days[i - 1]!)).toBe(true)
  })
})
