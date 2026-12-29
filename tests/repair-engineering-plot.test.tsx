// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { LecturePlayer } from '../src/client/lecture/player.js'
import { PlotCard } from '../src/client/lecture/views/plot.js'
import { areaOf } from '../src/client/lecture/views/plot-names.js'
import type { Anchor } from '../src/client/lecture/views/plot-names.js'
import { setLocale } from '../src/client/text.js'
import { checkNumbers } from '../src/model/lecture/check-numbers.js'
import { layoutPlot } from '../src/model/lecture/layout.js'
import type { Action, PlotAction } from '../src/model/lecture/types.js'

const graph = (fn: string, xMin: number, xMax: number): PlotAction =>
  ({ type: 'plot', fn, id: 'g', xMin, xMax, xLabel: 'x', yLabel: 'y' })
const freq = (slope: string): PlotAction => ({ ...graph(`50${slope}*x`, 0, 0.1), xLabel: 't / s', yLabel: '初始切线 / Hz' })
const angle = (min = -180, max = 180): PlotAction => ({ ...graph('2*sin(pi*x/180)', min, max), xLabel: 'δ / °', yLabel: 'P / pu' })
const beam = graph('5.7*x-12*relu(x-3.15)', 0, 6)
const widths = [280, 390, 700]
const turn = { waiting: false, live: false, guess: undefined, now: false, decide: () => {} }

describe('U05–06, U21 · 数值、轴、折线和可操作的点', () => {
  let root: ReturnType<typeof createRoot>
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    setLocale('zh')
    root = createRoot(document.body.appendChild(document.createElement('div')))
  })
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = '' })
  let serial = 0
  function show(action: PlotAction, width: number, ...xs: number[]) {
    const points = xs.map((x, n) => ({ beat: -1, action: { type: 'point' as const, name: 'p' + n, target: action.id, x } }))
    const item = { kind: 'plot' as const, at: 's1:0', action, points, beat: -1, curves: [], areas: [], planned: points.map(p => p.action) }
    act(() => root.render(<PlotCard key={++serial} player={new LecturePlayer()} item={item} width={width} turn={turn} />))
    const svg = document.querySelector('svg.dt2-wb-paper')!
    const w = Number(svg.getAttribute('width')), h = Number(svg.getAttribute('height'))
    // 不用浏览器物理像素。模拟缩小、滚动后的指针坐标。
    Object.assign(svg, { getBoundingClientRect: () => ({ width: w / 2, height: h / 2, left: 40, top: 30 }) })
    return svg
  }
  it.each(widths)('PS-3-A/B/C · 方向和细刻度可从 SVG、标签和键盘读回，宽 %i', width => {
    for (const [slope, end] of [['-0.1', 49.99], ['+0.1', 50.01], ['-0.2', 49.98]] as const) {
      const svg = show(freq(slope), width, 0, 0.1)
      const ticks = [...svg.querySelectorAll('.dt2-wb-tick[text-anchor="end"]')].map(el => el.textContent)
      expect(ticks.length).toBeGreaterThanOrEqual(3)
      expect(new Set(ticks).size).toBe(ticks.length)
      expect(ticks).toContain(String(end))
      expect(svg.querySelector('[data-dot="p1"]')!.getAttribute('data-at')).toBe('0.1,' + end)
      const handle = svg.querySelector('[data-dot="p1"] [role=slider]')!
      expect(handle.getAttribute('aria-valuetext')).toBe(`(0.1, ${end})`)
      act(() => { handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })) })
      expect(handle.getAttribute('aria-valuetext')).toBe(`(0.098, ${Number((50 + 0.098 * Number(slope)).toFixed(4))})`)
    }
  })
  it.each(widths)('MEC-3-A/B/C · 峰、载荷折点、平台和点标签在同一位置，宽 %i', width => {
    for (const [action, xs, value] of [
      [beam, [3.15], 17.955],
      [graph('8*x-12*relu(x-2)', 0, 6), [2], 16],
      [graph('6*x-6*relu(x-2)-6*relu(x-4)', 0, 6), [2, 3, 4], 12],
    ] as const) {
      const svg = show(action, width, ...xs)
      const path = svg.querySelector('.dt2-wb-curve')!.getAttribute('d')!
      const pairs = [...path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const)
      for (const dot of svg.querySelectorAll('.dt2-wb-dot')) {
        const x = Number(dot.getAttribute('cx')), y = Number(dot.getAttribute('cy'))
        expect(pairs.some(([px, py]) => Math.hypot(px - x, py - y) < 0.0001)).toBe(true)
        expect(dot.parentElement!.getAttribute('data-at')!.split(',')[1]).toBe(String(value))
      }
    }
  })
  it('改变基准和量级不重复刻度，原始值保持可辨', () => {
    for (const [fn, end] of [['1000000+x/100', 1000000.01], ['x/10000000000', 1e-10], ['0.5-x/2000', 0.4995]] as const) {
      const action = graph(fn, 0, 1)
      const svg = show(action, 390, 1)
      const ticks = [...svg.querySelectorAll('.dt2-wb-tick[text-anchor="end"]')].map(el => Number(el.textContent))
      expect(ticks.length).toBeGreaterThanOrEqual(2)
      expect(new Set(ticks).size).toBe(ticks.length)
      expect(ticks.at(-1)! - ticks[0]!).toBeLessThanOrEqual(Math.abs(end - layoutPlot(action, 390).fn(0)) * 1.3)
      expect(svg.querySelector('[data-dot="p0"]')!.getAttribute('data-at')).toBe('1,' + end)
    }
  })
  it.each(widths)('MEC-3-C · 相邻载荷点的引线不能穿过平台读数，宽 %i', width => {
    const svg = show(graph('6*x-6*relu(x-2)-6*relu(x-4)', 0, 6), width, 2, 3, 4)
    const points = [...svg.querySelectorAll('[data-dot]')]
    for (const group of points) {
      const label = group.querySelector('text')!
      const box = areaOf(Number(label.getAttribute('x')), Number(label.getAttribute('y')), label.getAttribute('text-anchor') as Anchor, label.textContent!)
      for (const other of points.filter(p => p !== group)) {
        const dot = other.querySelector('circle')!
        const x = Number(dot.getAttribute('cx')), y = Number(dot.getAttribute('cy'))
        expect(y >= box.bottom || x <= box.left || x >= box.right).toBe(true)
      }
    }
  })
  it.each(widths)('PS-2-A/B/C · 原位移动、键盘往返和移域边界，宽 %i', width => {
    for (const [action, xs] of [[angle(), [0, 30]], [angle(), [0, -30]], [angle(0, 180), [30, 90, 150]], [angle(30, 151), [30, 151]]] as const) {
      const svg = show(action, width, ...xs)
      for (const [i, x] of xs.entries()) {
        const dot = svg.querySelector(`[data-dot="p${i}"] [role=slider]`)!
        const at = () => Number(dot.getAttribute('aria-valuenow'))
        const gesture = (px: number) => act(() => {
          Object.assign(dot, { setPointerCapture: () => {} })
          for (const type of ['pointerdown', 'pointermove', 'pointerup']) dot.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 40 + px / 2, clientY: 53 }))
        })
        gesture(Number(dot.getAttribute('cx')))
        expect(at()).toBe(x)
        for (const dir of ['Left', 'Right']) {
          if (dir === 'Left' ? x === action.xMin : x === action.xMax) continue
          for (const arrow of [dir, dir === 'Left' ? 'Right' : 'Left']) {
            act(() => { dot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Arrow' + arrow, bubbles: true })) })
          }
          expect(at()).toBe(x)
        }
        gesture(-40)
        expect(at()).toBe(action.xMin)
        gesture(1000)
        expect(at()).toBe(action.xMax)
      }
    }
  })
  it.each(widths)('U21 · 抓住圆内偏离中心的位置往返，横坐标仍回到题给值，宽 %i', width => {
    for (const [action, xs] of [[angle(), [0, 30]], [angle(), [0, -30]], [angle(0, 180), [30, 90, 150]], [beam, [3.15]], [freq('+0.1'), [0, 0.1]]] as const) {
      const svg = show(action, width, ...xs)
      for (const [i, x] of xs.entries()) {
        const dot = svg.querySelector(`[data-dot="p${i}"] [role=slider]`)!
        Object.assign(dot, { setPointerCapture: () => {} })
        const start = 40 + Number(dot.getAttribute('cx')) / 2 + (x > 0 ? -3 : 3)
        const move = (type: string, clientX: number) => act(() => {
          dot.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY: 80 }))
        })
        move('pointerdown', start)
        move('pointermove', start + (x > 0 ? -20 : 20))
        expect(Number(dot.getAttribute('aria-valuenow'))).not.toBe(x)
        move('pointermove', start)
        move('pointerup', start)
        expect(Number(dot.getAttribute('aria-valuenow'))).toBe(x)
      }
    }
  })
  it('U21 · 键盘从非整格进出零点，经过已标的另一解，再沿原路返回', () => {
    for (const [action, from, target, count] of [[angle(), 30, 0, 5], [angle(), -30, 0, 5], [angle(0, 180), 30, 150, 34]] as const) {
      const svg = show(action, 390, from, target)
      const dot = svg.querySelector('[data-dot="p0"] [role=slider]')!
      const go = (right: boolean) => {
        for (let n = 0; n < count; n++) act(() => {
          dot.dispatchEvent(new KeyboardEvent('keydown', { key: right ? 'ArrowRight' : 'ArrowLeft', bubbles: true }))
        })
        return Number(dot.getAttribute('aria-valuenow'))
      }
      expect(go(target > from)).toBe(target)
      expect(go(from > target)).toBe(from)
    }
  })
})

it('U06 · 无标点时 119 个移位载荷也保留峰值', () => {
  for (let i = 1; i < 120; i++) {
    const a = i / 20, r = 12 * (6 - a) / 6
    const plot = layoutPlot(graph(`${r}*x-12*relu(x-${a})`, 0, 6), 390)
    const peak = Math.min(...plot.points.map(p => p?.y ?? Infinity))
    expect(plot.points.some(p => p && Math.abs(p.x - plot.toX(a)) < 1e-8 && Math.abs(p.y - peak) < 1e-8)).toBe(true)
    const read = plot.yMax - (peak - plot.frame.top) / (plot.frame.bottom - plot.frame.top) * (plot.yMax - plot.yMin)
    expect(read, 'a=' + a).toBeCloseTo(r * a, 3)
  }
})

describe('U05 · 手写坐标、程序折线和表格用同一把尺', () => {
  const check = (plot: PlotAction, action: Action) => checkNumbers([], [plot, action].map(doIt => ({ do: doIt, say: 'Read the values.' })))
  it.each([
    [freq('-0.1'), 0.1, 49.99, 50.01], [freq('+0.1'), 0.1, 50.01, 49.99], [freq('-0.2'), 0.1, 49.98, 50.02],
    [angle(), 30, 1, 1.02], [beam, 3.15, 17.955, 18.01],
  ] as const)('误标和真实值分开 %j', (plot, x, right, wrong) => {
    const fn = layoutPlot(plot, 400).fn
    const point = (y: number): Action => ({ type: 'point', target: 'g', x, label: `(${x}, ${y})` })
    const table = (y: number): Action => ({ type: 'table', id: 'v', rows: [[plot.xLabel!, plot.yLabel!], ['0', String(fn(0))], [String(x / 2), String(+fn(x / 2).toFixed(6))], [String(x), String(y)]] })
    for (const action of [point, table]) {
      expect(check(plot, action(right))).toEqual([])
      for (const y of [wrong, right + 5]) expect(check(plot, action(y))[0]?.message).toContain(String(right))
    }
  })
  it('换基准、变号和舍入', () => {
    const label = (fn: string, x: number, given: string) => check(graph(fn, 0, 1), { type: 'point', target: 'g', x, label: given })
    expect(label('999.999+x/1000', 1, '(1, 999.998)')).toHaveLength(1)
    expect(label('x-0.0001', 0, '(0, +0.0001)')).toHaveLength(1)
    expect(label('x/3', 1, '(1, 0.33)')).toEqual([])
    expect(label('sin(pi*x)', 1, '(1, 0)')).toEqual([])
  })
})

describe('曲线上写了 y 的点也顺着线滑', () => {
  let root: ReturnType<typeof createRoot>
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    setLocale('zh')
    root = createRoot(document.body.appendChild(document.createElement('div')))
  })
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = '' })
  it('y 和曲线重合的算线上点：只沿横方向走；真离开曲线的仍能上下拖', () => {
    const action = graph('x^2', -2, 2)
    const points = [
      { beat: -1, action: { type: 'point' as const, name: 'a', target: 'g', x: 1, y: 1 } },
      { beat: -1, action: { type: 'point' as const, name: 'b', target: 'g', x: -1, y: 2 } },
    ]
    const item = { kind: 'plot' as const, at: 's1:0', action, points, beat: -1, curves: [], areas: [], planned: points.map(p => p.action) }
    act(() => root.render(<PlotCard player={new LecturePlayer()} item={item} width={390} turn={turn} />))
    const svg = document.querySelector('svg.dt2-wb-paper')!
    const at = (name: string): string => svg.querySelector(`[data-dot="${name}"]`)!.getAttribute('data-at')!
    const on = svg.querySelector('[data-dot="a"] [role=slider]')!
    const off = svg.querySelector('[data-dot="b"] [role=slider]')!
    expect(at('a')).toBe('1,1')
    expect(on.getAttribute('aria-label')).toBe('自己拖拖看')
    expect(off.getAttribute('aria-label')).toBe('自己拖拖看，上下左右都行')
    act(() => { on.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) })
    expect(at('a')).toBe('1.08,1.1664')
    act(() => { on.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })) })
    expect(at('a')).toBe('1.08,1.1664')
    act(() => { off.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })) })
    const [bx, by] = at('b').split(',')
    expect(bx).toBe('-1')
    expect(Number(by)).toBeGreaterThan(2)
  })
})
