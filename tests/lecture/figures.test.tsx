// @vitest-environment jsdom
/** 坐标平面、表格、推导这些新画法：规则查得严不严，算得对不对，画出来有没有漏出 $。 */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { actionsOf, checkSteps, elementsOf, salvage } from '../../src/model/lecture/check.js'
import { plainMath, unitsOf, parseInk, weightOf } from '../../src/model/lecture/ink.js'
import { dropAt, layoutPlot, slopeAt } from '../../src/model/lecture/layout.js'
import { onCurve } from '../../src/client/lecture/views/plot-dot.js'
import { apply, compose, det, layoutPlane, num, partway, passedOver, resolve, startOf, step, tipOf } from '../../src/model/lecture/plane.js'
import { ActionSchema } from '../../src/model/lecture/schema.js'
import type { Action, PlaneAction, PlotAction, Segment, Step } from '../../src/model/lecture/types.js'
import { foldBoard } from '../../src/client/lecture/fold.js'
import { LecturePlayer } from '../../src/client/lecture/player.js'
import { Board } from '../../src/client/lecture/views/board.js'
import { setLocale } from '../../src/client/text.js'
import { checkTex } from '../../src/host/lecture/tools.js'

const plane: PlaneAction = { type: 'plane', id: 'p', vectors: [{ name: 'u', x: 2, y: 1 }, { name: 'v', x: -1, y: 2 }] }
const limit: PlotAction = { type: 'plot', id: 'g', fn: '20 - 0.8*x', xMin: 0, xMax: 25, xLabel: '小麦（斤）', yLabel: '机器（台）' }
const steps = (...actions: Action[]): Step[] => actions.map((action) => ({ say: '看这里。', do: action }))
const issues = (...actions: Action[]): string[] => checkSteps({ kind: 'answer', steps: steps(...actions), onBoard: new Map(), checkTex }).map(({ step: at, message }) => `${at}: ${message}`)

describe('算得对', () => {
  it('组合出来的箭头由程序算，挪动其中一支，拼出来的也跟着变', () => {
    const start = startOf(plane)
    const mixed = step(start, { type: 'vector', target: 'p', name: 'w', combo: [{ of: 'u', by: 2 }, { of: 'v', by: 1 }] })
    expect(mixed.arrows.at(-1)).toMatchObject({ x: 3, y: 4 })
    expect(step(mixed, { type: 'vector', target: 'p', name: 'u', x: 1, y: 0 }).arrows.at(-1)).toMatchObject({ x: 1, y: 2 })
  })
  it('矩阵按行写，先做的先乘，面积就是行列式', () => {
    const shear = [1, 1, 0, 1] as const
    expect(apply(shear, { x: 0, y: 1 })).toEqual({ x: 1, y: 1 })
    expect(compose([0, -1, 1, 0], shear)).toEqual([0, -1, 1, 1])
    expect(det([2, 1, 0, 1.5])).toBe(3)
    expect(partway([3, 2, 0, 1], 0.5)).toEqual([2, 1, 0, 1])
    const turned = step(startOf(plane), { type: 'transform', target: 'p', matrix: [2, 0, 0, 3] })
    expect(turned.arrows[0]).toMatchObject({ x: 4, y: 3 })
  })
  it('只是另一支的几倍：从那支上拉长，乘负数半路掉头；拼起来的照旧从起点长出来', () => {
    const half = (combo: { of: string; by: number }[]) => step(startOf(plane), { type: 'vector', target: 'p', name: 'w', combo }, 0.5).arrows.at(-1)
    const [u] = startOf(plane).arrows
    expect(half([{ of: 'u', by: 2 }])).toMatchObject({ x: u!.x * 1.5, y: u!.y * 1.5 })
    expect(half([{ of: 'u', by: -1 }])).toMatchObject({ x: 0, y: 0 })
    expect(half([{ of: 'u', by: 1 }, { of: 'v', by: 1 }])).toMatchObject({ x: 0.5, y: 1.5 })
  })
  it('更长的一支从它身上穿过去，它的名字要让开；反方向的不用', () => {
    const arrows = resolve([{ name: 'u', x: 2, y: 1 }, { name: 'a', combo: [{ of: 'u', by: 2 }] }, { name: 'b', combo: [{ of: 'u', by: -3 }] }, { name: 'c', x: 0, y: 1 }, { name: 'd', x: 0, y: 4, as: 'point' }, { name: 'e', x: 3, y: 1.5, as: 'point' }])
    expect(arrows.map((arrow) => passedOver(arrows, arrow))).toEqual([true, false, false, false, false, true])
  })
  it('首尾相接时，尖在两支箭头加起来的地方', () => {
    const arrows = resolve([{ name: 'a', x: 2, y: 0 }, { name: 'b', x: 1, y: 3, from: 'a' }])
    expect(tipOf(arrows, arrows[1]!)).toEqual({ x: 3, y: 3 })
  })
  it('以后会到的地方一开始就框进去', () => {
    const box = layoutPlane(plane, [{ type: 'transform', target: 'p', matrix: [3, 0, 0, 3] }], 480)
    expect(box.right).toBeGreaterThan(6)
    expect(box.top).toBeGreaterThan(6)
    expect(box.toX(1) - box.toX(0)).toBeCloseTo(box.toY(0) - box.toY(1))
  })
  it('切线的斜率', () => { expect(slopeAt((x) => x * x, 2, 4)).toBeCloseTo(4) })
  it('多一条曲线，高低一起留够', () => {
    const plot = { type: 'plot' as const, id: 'g', fn: 'x', xMin: 0, xMax: 2 }
    expect(layoutPlot(plot, 500, ['10*x']).toY(2)).toBeGreaterThan(layoutPlot(plot, 500).toY(2))
  })
  it('离开线的点：高低一开始就留够，轴名另外占地方，画线的那块不变小', () => {
    const [plain, high] = [layoutPlot(limit, 500), layoutPlot(limit, 500, [], false, [30])]
    expect(plain.yMax).toBeLessThan(30)
    expect(high.yMax).toBeGreaterThan(30)
    const bare = layoutPlot({ ...limit, xLabel: undefined, yLabel: undefined }, 500)
    expect(plain.frame.bottom - plain.frame.top).toBe(bare.frame.bottom - bare.frame.top)
    expect(plain.height).toBeGreaterThan(bare.height)
  })
  it('往上拖：手抖一点横着不动，到了线上就贴住；拖得动别处，也不会拖到负数', () => {
    const plot = layoutPlot(limit, 500, [], false, [8])
    const drop = (x: number, y: number, shake = 0) => dropAt(limit, plot, { x: plot.toX(x) + shake, y: plot.toY(y) + shake / 2 }, { x: 10, y: 8 })
    expect(drop(10, 12, 6)).toEqual({ x: 10, y: 12 })
    expect(drop(10, 10, -6).x).toBe(10)
    expect(drop(18, 3)).toEqual({ x: 18, y: 3 })
    expect(drop(18, -9).y).toBe(0)
    expect(drop(99, 99)).toEqual({ x: 25, y: plot.yMax })
  })
  it('写了 y 的点和曲线分不开时算线上点', () => {
    const plot = layoutPlot({ type: 'plot', id: 'g', fn: 'x^2', xMin: -2, xMax: 2 }, 500)
    expect(onCurve(plot, { x: 1, y: 1 })).toBe(true)
    expect(onCurve(plot, { x: 1.5, y: 2.25 })).toBe(true)
    expect(onCurve(plot, { x: 1, y: 1.02 })).toBe(true)
    expect(onCurve(plot, { x: 1, y: 1.5 })).toBe(false)
    expect(onCurve(plot, { x: 1 })).toBe(true)
    expect(onCurve(plot, { x: 1, y: NaN })).toBe(false)
  })
  it('起点算不出来时（sqrt(x) 从 -1 开始），先猜的留白不会把上下限变成 NaN', () => {
    const plot = layoutPlot({ type: 'plot', id: 'g', fn: 'sqrt(x)', xMin: -1, xMax: 1 }, 600, [], true)
    expect(Number.isFinite(plot.yMin) && Number.isFinite(plot.yMax)).toBe(true)
    expect(plot.points.some((point) => point !== null)).toBe(true)
  })
  it('坐标不写成 -0', () => { expect([num(-0), num(1 / 3), num(-2)]).toEqual(['0', '0.33', '-2']) })
})

describe('公式写成普通的字', () => {
  it.each([['$\\vec{u} = 2u+v$', 'u = 2u+v'], ['$x^2$', 'x²'], ['$\\lambda_1$', 'λ₁'], ['$x^{10}+1$', 'x¹⁰+1'], ['$\\frac{1}{2}x$', '1/2x'], ['$A^{-1}$', 'A⁻¹'], ['$a \\not= b$', 'a ≠ b'], ['$x \\not\\in A$', 'x ∉ A'], ['$x \\notin A$', 'x ∉ A'], ['没有公式', '没有公式'], ['速度 $2t$', '速度 2t']])('%s', (from, to) => { expect(plainMath(from)).toBe(to) })
  it('长公式占的工夫比一个字多', () => {
    const [short, long] = unitsOf(parseInk('$x$ $\\frac{(t+h)^2-t^2}{h}$')).filter(({ kind }) => kind === 'math')
    expect(weightOf(long!)).toBeGreaterThan(weightOf(short!) * 3)
  })
})

describe('检查', () => {
  it('写对了就放行', () => {
    expect(issues(plane, { type: 'vector', target: 'p', name: 'w', combo: [{ of: 'u', by: 1 }, { of: 'v', by: -1 }] }, { type: 'transform', target: 'p', matrix: [0, -1, 1, 0] })).toEqual([])
    expect(issues({ type: 'table', id: 't', style: 'augmented', rows: [['1', '2', '5'], ['0', '\\frac12', '1']] }, { type: 'light', target: 't', row: 2 }, { type: 'fill', target: 't', row: 2, col: 2, values: ['1', '2'] })).toEqual([])
    expect(issues({ type: 'derive', id: 'd', lines: [{ tex: '$$a+b$$', why: '两边加 $b$' }, { tex: '=c' }] })).toEqual([])
  })
  it('每一处写错都说清楚', () => {
    expect(issues({ ...plane, vectors: [{ name: 'u', x: 1 }, { name: 'w', combo: [{ of: 'z', by: 1 }] }, { name: 'u', x: 1, y: 1 }] })).toEqual([
      expect.stringContaining('vector "u": give both x and y'), expect.stringContaining('"z" is not a vector drawn before this one; available: "u"'), expect.stringContaining('used twice'),
    ])
    expect(issues(plane, { type: 'vector', target: 'p', name: 'u', combo: [{ of: 'v', by: 1 }] })[0]).toContain('"v" is not a vector drawn before')
    expect(issues({ type: 'table', id: 't', rows: [['a', 'b'], ['1']] }, { type: 'light', target: 't', row: 2 }, { type: 'light', target: 't' })).toEqual([
      expect.stringContaining('row 2 has 1 cells'), expect.stringContaining('row must be 1 to 1'), expect.stringContaining('say which row or col'),
    ])
    expect(issues({ type: 'derive', id: 'd', lines: [{ tex: '\\frac{1' }, { tex: 'x' }] })[0]).toContain('does not typeset')
    expect(issues({ type: 'plot', id: 'g', fn: 'x', xMin: 0, xMax: 2 }, { type: 'area', target: 'g', from: 1, to: 9 }, { type: 'curve', target: 'g', fn: 'x+' })).toHaveLength(2)
    expect(issues({ type: 'bars', id: 'b', items: [{ label: 'a', value: -1 }, { label: 'b', value: 2 }] })[0]).toContain('negative')
    expect(checkSteps({ kind: 'lesson', steps: steps({ type: 'ask', question: '$\\frac{1$ 是多少' }), onBoard: new Map(), checkTex })[0]!.message).toContain('does not typeset')
  })
  it('点可以离开曲线，但离得太远、又要切线，都说清楚', () => {
    expect(issues(limit, { type: 'point', target: 'g', name: 'a', x: 10, y: 8 }, { type: 'point', target: 'g', name: 'b', x: 10, y: 16 }, { type: 'point', target: 'g', x: 10 })).toEqual([])
    // 平平的一条线，上下也有地方放点
    expect(issues({ ...limit, fn: '12' }, { type: 'point', target: 'g', x: 10, y: 8 })).toEqual([])
    expect(issues(limit, { type: 'point', target: 'g', x: 10, y: 900 }, { type: 'point', target: 'g', x: 10, y: 8, tangent: true }, { type: 'point', target: 'g', x: 99, y: 8 })).toEqual([
      expect.stringContaining('too far from the curve'), expect.stringContaining('a tangent needs a point on the curve'), expect.stringContaining('x must stay between 0 and 25'),
    ])
  })
  it('前几段加到平面上的箭头，后面还能用', () => {
    const before = [{ steps: steps(plane, { type: 'vector', target: 'p', name: 'w', x: 1, y: 1 }) }] as unknown as Segment[]
    const next = steps({ type: 'vector', target: 'p', name: 'q', combo: [{ of: 'w', by: 2 }] })
    expect(checkSteps({ kind: 'answer', steps: next, onBoard: elementsOf(before), drawn: actionsOf(before), checkTex })).toEqual([])
    expect(salvage({ kind: 'answer', steps: next, onBoard: elementsOf(before), checkTex }).dropped).toEqual([1])
  })
  it('一段课只说不画，退回去重写', () => {
    const talk = Array.from({ length: 5 }, (): Step => ({ say: '说一句。' }))
    expect(checkSteps({ kind: 'lesson', steps: talk, onBoard: new Map(), checkTex })[0]!.message).toContain('stays empty for 5 steps')
    expect(checkSteps({ kind: 'answer', steps: talk, onBoard: new Map(), checkTex })).toEqual([])
    // 板上有旧图，可是整整一段什么都没动
    const old = elementsOf([{ steps: steps({ type: 'plot', id: 'g', fn: 'x', xMin: 0, xMax: 2 }) }])
    expect(checkSteps({ kind: 'lesson', steps: talk, onBoard: old, checkTex })[0]!.message).toContain('nothing on the board changes')
  })
  it('一张图讲透就行：点移四次、对着图多说几句，都不逼着再添东西；画错的照样拦', () => {
    const ppc: Action = { type: 'plot', id: 'ppc', fn: '20-0.8*x', xMin: 0, xMax: 25, label: 'PPC：机器产量' }
    const lesson = (list: Step[]): string[] => checkSteps({ kind: 'lesson', steps: list, onBoard: new Map(), checkTex }).map(({ step: at, message }) => `${at}: ${message}`)
    const moves = (target: string, ...xs: number[]): Step[] => steps(ppc, ...xs.map((x): Action => ({ type: 'point', target, x })))
    expect(lesson(moves('ppc', 0, 5, 10, 15))).toEqual([])
    expect(lesson([...steps(ppc), ...Array.from({ length: 4 }, (): Step => ({ say: '接着说这张图。' }))])).toEqual([])
    expect(lesson(moves('nope', 0, 5, 10, 15))[0]).toMatch(/^2: target "nope" is not a plot/)
    expect(lesson(moves('ppc', 0, 5, 10, 90))).toEqual(['5: x must stay between 0 and 25'])
  })
  it('旧的课里存着的动作照样读得出来', () => {
    expect(ActionSchema.safeParse({ type: 'write', id: 'n', text: 'x' }).success).toBe(true)
    expect(ActionSchema.safeParse({ type: 'point', target: 'g', x: 1 }).success).toBe(true)
  })
})

describe('画出来', () => {
  let root: Root
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    Element.prototype.scrollTo = () => undefined
    window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia
    setLocale('zh')
    root = createRoot(document.body.appendChild(document.createElement('div')))
  })
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = '' })
  const segment = (list: Step[]): Segment => ({ v: 1, id: 's1', sessionId: 's', seq: 1, kind: 'lesson', title: '拼 $u$ 和 $v$', steps: list, createdAt: '2026-12-24T00:00:00.000Z' })
  const show = (list: Step[]): void => {
    const player = new LecturePlayer()
    player.load([segment(list)], { segmentId: 's1', step: list.length - 1 })
    act(() => { root.render(<Board player={player} view={player.getView()} onReply={async () => {}} />) })
  }
  it('提问、选项和标题里都看不到 $', () => {
    show(steps(plane, { type: 'ask', question: '已知 $u=(2,1)$，$-2u$ 是多少？', options: ['$(-4,-2)$', '`(4, 2)`'] }))
    expect(document.body.textContent).not.toContain('$')
    expect(document.querySelectorAll('.dt2-wb-question .katex')).toHaveLength(2)
  })
  it('讲完以后可以用键盘挪箭头，拼出来的跟着走，还能恢复', () => {
    show(steps(plane, { type: 'vector', target: 'p', name: 'w', combo: [{ of: 'u', by: 1 }, { of: 'v', by: 1 }] }))
    const u = document.querySelector('[role="slider"]')!
    expect(document.querySelector('[data-vector="w"]')!.textContent).toContain('(1, 3)')
    act(() => { u.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) })
    expect(document.querySelector('[data-vector="w"]')!.textContent).toContain('(1.5, 3)')
    act(() => { [...document.querySelectorAll('button')].find(({ textContent }) => textContent === '恢复原样')!.click() })
    expect(document.querySelector('[data-vector="w"]')!.textContent).toContain('(1, 3)')
  })
  it('一张图上摆三个点，轴名写在边上；离开线的点上下左右都挪得动，线上的还是顺着线', () => {
    const dots = (): string[] => [...document.querySelectorAll('[data-dot]')].map((el) => `${el.getAttribute('data-dot')}:${el.getAttribute('data-at')}`)
    show(steps(limit, { type: 'point', target: 'g', name: 'now', x: 10, y: 8, label: '有人闲着' }, { type: 'point', target: 'g', x: 10 }, { type: 'point', target: 'g', name: 'far', x: 10, y: 16 }))
    expect(dots()).toEqual(['now:10,8', ':10,12', 'far:10,16'])
    expect([...document.querySelectorAll('.dt2-wb-axis-name')].map(({ textContent }) => textContent)).toEqual(['机器（台）', '小麦（斤）'])
    const line = document.querySelector('.dt2-wb-curve')!.getAttribute('d')
    const press = (at: number, key: string): void => act(() => { document.querySelectorAll('[role="slider"]')[at]!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
    press(0, 'ArrowUp')
    press(1, 'ArrowUp')
    press(1, 'ArrowRight')
    const [now, on, far] = dots()
    expect(now).toMatch(/^now:10,(?!8$)/)
    expect(on).toBe(':10.5,11.6')
    expect(far).toBe('far:10,16')
    expect(document.querySelector('.dt2-wb-curve')!.getAttribute('d')).toBe(line)
    act(() => { [...document.querySelectorAll('button')].find(({ textContent }) => textContent === '恢复原样')!.click() })
    expect(dots()).toEqual(['now:10,8', ':10,12', 'far:10,16'])
  })
  it('改写过的格子显示新的数，照亮的是那一行', () => {
    show(steps({ type: 'table', id: 't', style: 'matrix', rows: [['1', '2'], ['3', '4']] }, { type: 'light', target: 't', row: 2 }, { type: 'fill', target: 't', row: 2, values: ['0', '-2'] }))
    const cells = [...document.querySelectorAll('.dt2-wb-table td')]
    expect(cells.map((cell) => cell.hasAttribute('data-lit'))).toEqual([false, false, true, true])
    expect(cells[2]!.textContent).toContain('0')
  })
  it('后面要做的事提前看到，图一开始就留够地方', () => {
    const player = new LecturePlayer()
    player.load([segment(steps(plane, { type: 'transform', target: 'p', matrix: [3, 0, 0, 3] }))], { segmentId: 's1', step: 0 })
    const [item] = foldBoard(player.getView().beats)[0]!.items
    expect(item).toMatchObject({ kind: 'plane', moves: [], planned: [{ type: 'transform' }] })
  })
})
