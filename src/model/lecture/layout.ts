/** 流程图和函数图像的排版：全部由程序算坐标，模型只给格位和算式。 */
import { compileExpr } from './expr.js'
import { piecesOf, SMALL, UNBROKEN } from './labels.js'
import { thingsOf, type Thing } from './things.js'
import type { DiagramAction, DiagramEdge, PlotAction } from './types.js'

export interface Pt { readonly x: number; readonly y: number }
export interface NodeBox {
  readonly id: string; readonly label: string; readonly value: string | undefined
  readonly x: number; readonly y: number; readonly w: number; readonly h: number
  /** 名称折好的行；值最多会占几行（方框按最长的那个值留好位置，换值时不会忽大忽小）。 */
  readonly labelLines: readonly string[]; readonly valueLines: number
}
/** 某一点的斜率，两边各走一小步量出来。 */
export function slopeAt(fn: (x: number) => number, x: number, span: number): number {
  const h = span / 2000
  return (fn(x + h) - fn(x - h)) / (2 * h)
}

/** 所有连线都是二次曲线，直线就是控制点在中点的特例，方块沿线移动时只用一套算法。 */
export interface EdgeCurve { readonly edge: DiagramEdge; readonly a: Pt; readonly c: Pt; readonly b: Pt }
/** 箭头上的字：折好的行，和第一行的位置（居中对齐，写在基线上）。 */
export interface EdgeLabel { readonly lines: readonly string[]; readonly at: Pt }
export interface DiagramLayout { readonly things: ReadonlyMap<string, Thing>; readonly width: number; readonly height: number; readonly nodes: readonly NodeBox[]; readonly edges: readonly (EdgeCurve & { readonly label?: EdgeLabel })[] }

const NODE_H = 58
const ROW_GAP = 60
/** 方框里有小图时，字往下让这么多。 */
export const THING_H = 56
export const LINE_H = 17
const NODE_PAD = 28
const PAD = 14
const MIN_CELL = 118
const MAX_CELL = 200
/** 箭头上的字：字号、行高，一行最宽多少；离方框至少留这么多，箭头也露得出来。 */
const NOTE = 12
export const NOTE_H = 15
const NOTE_W = NOTE * 6.5
const NOTE_GAP = 12

export const textWidth = (text: string, size: number): number =>
  piecesOf(text).reduce((all, piece) => all + Array.from(piece.text).reduce((sum, ch) => sum + (/[\u2e80-\uffef]/.test(ch) ? size : /[\u0300-\u036f]/.test(ch) ? 0 : size * 0.6), 0) * (piece.shift === 0 ? 1 : SMALL), 0)

/** 按宽度折行：先在空格和标点后面断，一个词自己就放不下时才从中间断。 */
export function wrapText(text: string, width: number, size: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.match(/[\u2e80-\uffef][，。；：、！？）]*|[^\s\u2e80-\uffef]+[，。；：、！？）]*\s*|\s+/g) ?? []) {
    if (textWidth((line + word).trimEnd(), size) <= width) { line += word; continue }
    if (line.trim()) lines.push(line.trim())
    line = ''
    for (const ch of word.match(UNBROKEN) ?? []) {
      if (line && textWidth((line + ch).trimEnd(), size) > width) { lines.push(line); line = '' }
      line += ch
    }
  }
  if (line.trim()) lines.push(line.trim())
  return lines
}
export const wrapValue = (box: Pick<NodeBox, 'w'>, value: string): string[] => wrapText(value, box.w - NODE_PAD + 8, 13)

/** 箭头上的字折成差不多长的几行，不留一个尾巴。 */
function evenly(label: string): string[] {
  let lines = wrapText(label, NOTE_W, NOTE)
  for (let width = NOTE_W - NOTE; width >= NOTE * 2; width -= NOTE) {
    const tighter = wrapText(label, width, NOTE)
    if (tighter.length > lines.length) break
    lines = tighter
  }
  return lines
}

export function curveAt({ a, c, b }: Pick<EdgeCurve, 'a' | 'b' | 'c'>, t: number): Pt {
  const u = 1 - t
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }
}

/** 从方框中心朝目标走，走到边框外 `gap` 像素处。 */
function leave(box: NodeBox, toward: Pt, gap: number): Pt {
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const dx = toward.x - cx
  const dy = toward.y - cy
  const length = Math.hypot(dx, dy) || 1
  const scale = Math.min(box.w / 2 / Math.max(Math.abs(dx), 1e-6), box.h / 2 / Math.max(Math.abs(dy), 1e-6))
  return { x: cx + dx * scale + (dx / length) * gap, y: cy + dy * scale + (dy / length) * gap }
}

/** 箭头上的一句话：折好的行，最宽的一行多宽。 */
interface Note { readonly lines: readonly string[]; readonly w: number }
interface Area { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }
const inside = (p: Pt, area: Area): boolean => p.x > area.left && p.x < area.right && p.y > area.top && p.y < area.bottom
const overlap = (p: Area, q: Area): boolean => p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top

/** 字贴着线写：先试线的上面（竖线是右边），再试另一边，最后才压在线上。不碰方框、箭头尖和别的字，能不压别的线就不压。 */
function placeNote(curve: EdgeCurve, note: Note, width: number, boxes: readonly NodeBox[], placed: readonly Area[], others: readonly EdgeCurve[]): Area {
  const [hw, hh] = [note.w / 2, (NOTE + 4 + (note.lines.length - 1) * NOTE_H) / 2]
  const around = (x: number, y: number): Area => ({ left: x - hw, right: x + hw, top: y - hh, bottom: y + hh })
  const spots = [1, -1, 0].flatMap((side) => [0.5, 0.42, 0.58, 0.34, 0.66].map((t) => {
    const [on, before, after] = [curveAt(curve, t), curveAt(curve, t - 0.05), curveAt(curve, t + 0.05)]
    const length = Math.hypot(after.x - before.x, after.y - before.y) || 1
    let [nx, ny] = [(after.y - before.y) / length, -(after.x - before.x) / length]
    if (Math.abs(ny) > 0.05 ? ny > 0 : nx < 0) [nx, ny] = [-nx, -ny]
    // 顺着垂直的方向挪开，刚好让出这条线
    const off = side * (hw * Math.abs(nx) + hh * Math.abs(ny) + 4)
    return around(on.x + nx * off, on.y + ny * off)
  }))
  const own = [curve.b, curveAt(curve, 0.9), curve.a]
  const clear = (area: Area): boolean => area.left >= 0 && area.right <= width && !own.some((p) => inside(p, area))
    && !boxes.some((box) => overlap(area, { left: box.x, right: box.x + box.w, top: box.y, bottom: box.y + box.h }))
  const apart = (area: Area): boolean => clear(area) && !placed.some((one) => overlap(area, one))
  const lonely = (area: Area): boolean => apart(area) && !others.some((other) => Array.from({ length: 21 }, (_, i) => curveAt(other, i / 20)).some((p) => inside(p, area)))
  return spots.find(lonely) ?? spots.find(apart) ?? spots.find(clear) ?? spots[0]!
}

const center = (box: NodeBox): Pt => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })

function crosses(a: Pt, b: Pt, box: NodeBox): boolean {
  for (let i = 1; i < 24; i += 1) {
    const x = a.x + ((b.x - a.x) * i) / 24
    const y = a.y + ((b.y - a.y) * i) / 24
    if (x > box.x - 4 && x < box.x + box.w + 4 && y > box.y - 4 && y < box.y + box.h + 4) return true
  }
  return false
}

/** `values` 是这张图以后还会换上的值，排版时一起算进去。 */
export function layoutDiagram(action: DiagramAction, available: number, values: readonly { readonly node: string; readonly value: string }[] = []): DiagramLayout {
  const minCol = Math.min(...action.nodes.map((n) => n.col))
  const minRow = Math.min(...action.nodes.map((n) => n.row))
  const cols = Math.max(...action.nodes.map((n) => n.col)) - minCol + 1
  const rows = Math.max(...action.nodes.map((n) => n.row)) - minRow + 1
  const things = thingsOf(action, values)
  // 空着的列只占半格，省下的宽度让给有字的方框
  const shares = Array.from({ length: cols }, (_, i) => (action.nodes.some((n) => n.col === minCol + i) ? 1 : 0.5))
  const total = shares.reduce((sum, share) => sum + share, 0)
  const notes = action.edges.map(({ label }): Note => {
    const lines = label ? evenly(label) : []
    return { lines, w: Math.max(0, ...lines.map((line) => textWidth(line, NOTE))) }
  })
  const span = (from: number, to: number, cell: number): number => shares.slice(from, to).reduce((sum, share) => sum + share, 0) * cell
  const pushed = (push: readonly number[], from: number, to: number): number => push.slice(from, to).reduce((sum, more) => sum + more, 0)
  /** 一格这么宽时，方框各多大，后面的列要往右推多少。 */
  const fit = (cell: number) => {
    const sized = action.nodes.map((node) => {
      const all = [node.value ?? '', ...values.filter((v) => v.node === node.id).map((v) => v.value)]
      const want = Math.max(textWidth(node.label, 14), ...all.map((value) => textWidth(value, 13))) + NODE_PAD
      const w = Math.min(cell - 30, Math.max(things.has(node.id) ? 92 : 76, want))
      const labelLines = wrapText(node.label, w - NODE_PAD + 8, 14)
      const valueLines = Math.max(...all.map((value) => wrapValue({ w }, value).length))
      return { node, w, labelLines, valueLines, h: NODE_H + (things.has(node.id) ? THING_H : 0) + (labelLines.length - 1 + Math.max(0, valueLines - 1)) * LINE_H }
    })
    // 横着的箭头写了字，两个方框之间就要放得下它，不够就把后面的列往右推
    const push = shares.map(() => 0)
    action.edges.forEach((edge, i) => {
      const [near, far] = [edge.from, edge.to].map((id) => sized.find(({ node }) => node.id === id)).sort((p, q) => (p?.node.col ?? 0) - (q?.node.col ?? 0))
      if (!near || !far || notes[i]!.w === 0 || near.node.row !== far.node.row || near.node.col === far.node.col) return
      // 中间隔着别的方框的，线会绕过去，字也跟着走
      if (sized.some(({ node }) => node.row === near.node.row && node.col > near.node.col && node.col < far.node.col)) return
      const [from, to] = [near.node.col - minCol, far.node.col - minCol]
      push[to - 1] = push[to - 1]! + Math.max(0, notes[i]!.w + NOTE_GAP * 2 - (span(from, to, cell) + pushed(push, from, to) - (near.w + far.w) / 2))
    })
    return { cell, sized, push, width: PAD * 2 + total * cell + pushed(push, 0, cols) }
  }
  // 推宽了放不下，就让方框窄一点，字多折一行，比整张图缩小好认
  const roomy = fit(Math.min(MAX_CELL, Math.max(MIN_CELL, Math.floor((available - PAD * 2) / total))))
  const { cell, sized, push, width } = roomy.width > available ? fit(Math.max(MIN_CELL, Math.floor(roomy.cell - (roomy.width - available) / total))) : roomy
  const left = (col: number): number => PAD + span(0, col, cell) + pushed(push, 0, col)
  const rowH = Array.from({ length: rows }, (_, i) => Math.max(NODE_H, ...sized.filter(({ node }) => node.row === minRow + i).map(({ h }) => h)))
  // 两排之间的箭头写了好几行字，这两排就离远一点
  const gaps = rowH.map((_, r) => Math.max(ROW_GAP, ...action.edges.map((edge, i) => {
    const [up, down] = [edge.from, edge.to].map((id) => (action.nodes.find((node) => node.id === id)?.row ?? 0) - minRow).sort((p, q) => p - q)
    return up === r && down === r + 1 && notes[i]!.w > 0 ? 34 + notes[i]!.lines.length * NOTE_H : 0
  })))
  const topOf = (row: number): number => PAD + rowH.slice(0, row).reduce((sum, h, r) => sum + h + gaps[r]!, 0)
  const nodes = sized.map(({ node, w, h, labelLines, valueLines }): NodeBox => ({
    id: node.id, label: node.label, value: node.value, w, h, labelLines, valueLines,
    x: left(node.col - minCol) + (cell - w) / 2,
    y: topOf(node.row - minRow) + ((rowH[node.row - minRow] ?? h) - h) / 2,
  }))
  const byId = new Map(nodes.map((node) => [node.id, node]))
  // 绕开中间方框的弧线会鼓到最外排之外，上下留出空间
  let top = 0
  let bottom = topOf(rows) - gaps.at(-1)! + PAD
  const curves = action.edges.flatMap((edge, i): (EdgeCurve & { readonly note: Note })[] => {
    const from = byId.get(edge.from)
    const to = byId.get(edge.to)
    if (!from || !to) return []
    // 回到自己的箭头：上面有方框就从下边绕，没有就从上边绕
    const turn = (side: number, dx: number, far: number): Pt => ({ x: center(from).x + side * dx, y: center(from).y + side * (from.h / 2 + far) })
    if (from === to) { const [side, off] = [nodes.some((box) => Math.abs(center(box).x - center(from).x) < 1 && box.y < from.y) ? 1 : -1, Math.min(20, from.w * 0.24)]; return [{ edge, a: turn(side, off, 3), c: turn(side, 0, 76), b: turn(side, -off, 9), note: notes[i]! }] }
    const [p, q] = [center(from), center(to)]
    const length = Math.hypot(q.x - p.x, q.y - p.y) || 1
    const normal = { x: (q.y - p.y) / length, y: -(q.x - p.x) / length }
    const blocked = nodes.some((box) => box !== from && box !== to && crosses(p, q, box))
    const twoWay = action.edges.some((other) => other.from === edge.to && other.to === edge.from)
    const bend = blocked ? 104 : twoWay ? 34 : 0
    const c = { x: (p.x + q.x) / 2 + normal.x * bend, y: (p.y + q.y) / 2 + normal.y * bend }
    return [{ edge, a: leave(from, c, 3), c, b: leave(to, c, 9), note: notes[i]! }]
  })
  const placed: Area[] = []
  const edges = curves.map(({ note, ...curve }): DiagramLayout['edges'][number] => {
    const peak = curveAt(curve, 0.5).y
    top = Math.min(top, peak - 24)
    bottom = Math.max(bottom, peak + 24)
    if (note.w === 0) return curve
    const others = curves.filter(({ edge }) => edge !== curve.edge)
    const area = placeNote(curve, note, width, nodes, placed, others)
    placed.push(area)
    top = Math.min(top, area.top - 4)
    bottom = Math.max(bottom, area.bottom + 4)
    return { ...curve, label: { lines: note.lines, at: { x: (area.left + area.right) / 2, y: area.top + NOTE } } }
  })
  const shift = <T extends Pt>(p: T): T => ({ ...p, y: p.y - top })
  return {
    things,
    width,
    height: bottom - top,
    nodes: nodes.map(shift),
    edges: edges.map(({ edge, a, b, c, label }) => ({ edge, a: shift(a), b: shift(b), c: shift(c), ...(label ? { label: { ...label, at: shift(label.at) } } : {}) })),
  }
}

/** 找两点之间的线，反着走也行。 */
export function findRoute(layout: DiagramLayout, from: string, to: string): Pick<EdgeCurve, 'a' | 'b' | 'c'> | undefined {
  const forward = layout.edges.find(({ edge }) => edge.from === from && edge.to === to)
  if (forward) return forward
  const back = layout.edges.find(({ edge }) => edge.from === to && edge.to === from)
  return back && { a: back.b, c: back.c, b: back.a }
}

/** 方块沿线走的起止位置：停在方框外面，不盖住框里的字。两框离得太近时只好全程走。 */
export function tokenSpan(layout: DiagramLayout, route: Pick<EdgeCurve, 'a' | 'b' | 'c'>, from: string, to: string, width: number): readonly [number, number] {
  const clear = (id: string, t: number): boolean => {
    const box = layout.nodes.find((node) => node.id === id)
    const p = curveAt(route, t)
    return !box || p.x + width / 2 < box.x || p.x - width / 2 > box.x + box.w || p.y + 13 < box.y || p.y - 13 > box.y + box.h
  }
  let start = 0
  let end = 1
  while (start < 1 && !clear(from, start)) start += 0.02
  while (end > 0 && !clear(to, end)) end -= 0.02
  return end - start < 0.2 ? [0, 1] : [start, end]
}

export interface PlotLayout {
  readonly width: number; readonly height: number
  readonly xSpan: number
  readonly points: readonly (Pt | null)[]
  readonly xTicks: readonly number[]; readonly yTicks: readonly number[]
  readonly toX: (x: number) => number; readonly toY: (y: number) => number
  readonly fn: (x: number) => number
  /** 同一张图上别的曲线，按给的顺序。 */
  readonly extra: readonly { readonly fn: (x: number) => number; readonly points: readonly (Pt | null)[] }[]
  readonly frame: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }
  readonly yMin: number; readonly yMax: number
}

/** 不小于 `raw` 的、最近的一个好读的步子：1、2、5、10…… */
export function tidyStep(raw: number): number {
  const base = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 5, 10].find((k) => k * base >= raw) ?? 10) * base
}

/** 数值很大而变化很小时增补有效位，刻度、点和校验提示保持一致。 */
export function plotNumber(value: number, span = 0): string {
  if (!Number.isFinite(value)) return String(value)
  if (!value || (Number.isFinite(span) && Math.abs(value) < span * Number.EPSILON)) return '0'
  const scale = span > 0 ? Math.ceil(Math.log10(Math.abs(value) / span)) : 0
  return String(Number(value.toPrecision(Math.min(17, Math.max(6, scale + 5)))))
}

function ticks(min: number, max: number, parts = 5): number[] {
  const step = tidyStep((max - min) / parts)
  const start = Math.ceil(min / step - 1e-9)
  // 大偏置下 start + 1 不一定大于 start。按段数迭代并去重。
  const out = new Set<number>()
  for (let i = 0; i <= parts; i++) {
    const value = (start + i) * step
    if (value <= max + step * 1e-9) out.add(Number(plotNumber(value, max - min)))
  }
  return [...out]
}

const SAMPLES = 180

/** abs、relu 内的仿射式在零处换边。折线、纵轴和手写的节点值用同一组位置。 */
export function plotKnots({ xMin, xMax, fn }: PlotAction): number[] {
  const source = fn.replace(/\s+/g, ''), xs = new Set<number>()
  for (const match of source.matchAll(/(?:abs|relu)\(/gi)) {
    const start = match.index + match[0].length
    let end = start
    for (let depth = 1; depth > 0 && end < source.length; end++) depth += source[end] === '(' ? 1 : source[end] === ')' ? -1 : 0
    const inner = compileExpr(source.slice(start, end - 1))
    const a = inner(xMin), b = inner(xMax)
    const x = xMin + (xMax - xMin) * (a / (a - b))
    if (xMin < x && x < xMax && Math.abs(inner(x)) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b))) xs.add(x)
  }
  return [...xs]
}
function samples(action: PlotAction, marked: readonly number[]): number[] {
  const { xMin, xMax } = action
  const xs = new Set(Array.from({ length: SAMPLES + 1 }, (_, i) => i === SAMPLES ? xMax : xMin + ((xMax - xMin) * i) / SAMPLES))
  for (const x of [0, ...marked, ...plotKnots(action)]) if (xMin < x && x < xMax) xs.add(x)
  return [...xs].sort((a, b) => a - b)
}

/** 去掉算不出来的点；再去掉两头 2% 的极端值，像 1/x 这样冲到天上的曲线也能看清主体。 */
export function plotRange(action: PlotAction, marked: readonly number[] = []): { min: number; max: number; valid: number } {
  const fn = compileExpr(action.fn)
  const ys: number[] = []
  for (let i = 0; i <= SAMPLES; i += 1) {
    const y = fn(action.xMin + ((action.xMax - action.xMin) * i) / SAMPLES)
    if (Number.isFinite(y)) ys.push(y)
  }
  ys.sort((a, b) => a - b)
  let min = ys[0] ?? 0
  let max = ys.at(-1) ?? 1
  const low = ys[Math.floor(ys.length * 0.02)] ?? min
  const high = ys[Math.ceil(ys.length * 0.98) - 1] ?? max
  if (max - min > (high - low) * 4 && high > low) [min, max] = [low, high]
  // 明确给出的点与精确折点不能被分位裁剪丢掉。有效率仍只按原始等距格计算。
  const keep = [...plotKnots(action), ...marked].filter(x => x >= action.xMin && x <= action.xMax).map(fn).filter(Number.isFinite)
  min = Math.min(min, ...keep)
  max = Math.max(max, ...keep)
  // 只有常数才需要人为扩展高度。微量信号也有自己的上下限。
  if (min === max) {
    const pad = Math.max(1, Math.abs(min) * Number.EPSILON * 8)
    return { min: min - 1.2 * pad, max: max + 1.2 * pad, valid: ys.length / (SAMPLES + 1) }
  }
  const pad = (max - min) * 0.1
  return { min: min - pad, max: max + pad, valid: ys.length / (SAMPLES + 1) }
}

/**
 * `others` 是这张图上早晚会画的别的曲线，一开始就把高低留够，免得加一条线整张图跳一下。
 * `room`：要让学习者先猜，起点上下都留出能画的地方，不然往哪边画一看就知道。
 * `heights` 是离开曲线的点各有多高，也一开始就留够。
 */
export function layoutPlot(action: PlotAction, available: number, others: readonly string[] = [], room = false, heights: readonly number[] = [], marked: readonly number[] = []): PlotLayout {
  const width = Math.min(620, Math.max(280, available))
  // 轴的名字另外占地方，画线的那一块不变小
  const [above, below] = [action.yLabel ? 22 : 0, action.xLabel ? 20 : 0]
  const height = Math.max(250, Math.round(width * 0.52)) + above + below
  const ranges = [action.fn, ...others].map((fn, i) => plotRange({ ...action, fn }, i === 0 ? marked : []))
  const fn = compileExpr(action.fn)
  let min = Math.min(...ranges.map((range) => range.min))
  let max = Math.max(...ranges.map((range) => range.max))
  if (room) {
    const [start, spare] = [fn(action.xMin), (max - min) * 0.45]
    // 本来就不会是负的东西（温度、人数、比例）不往零下面留；起点算不出来（sqrt(x) 从 -1 开始）就不留白，NaN 不能进上下限
    const floor = Array.from({ length: SAMPLES + 1 }, (_, i) => fn(action.xMin + ((action.xMax - action.xMin) * i) / SAMPLES)).every((y) => !Number.isFinite(y) || y >= 0) ? 0 : -Infinity
    if (Number.isFinite(start)) { min = Math.min(min, Math.max(floor, start - spare)); max = Math.max(max, start + spare) }
  }
  if (heights.length > 0) {
    const spare = (Math.max(max, ...heights) - Math.min(min, ...heights)) * 0.08
    min = Math.min(min, ...heights.map((y) => (y >= 0 ? Math.max(Math.min(min, 0), y - spare) : y - spare)))
    max = Math.max(max, ...heights.map((y) => y + spare))
  }
  const yTicks = ticks(min, max)
  const span = action.xMax - action.xMin
  const space = (ns: readonly number[], size: number) => Math.max(0, ...ns.map(t => textWidth(plotNumber(t, size), 13)))
  const left = Math.max(46, Math.ceil(space(yTicks, max - min)) + 12)
  const label = space(ticks(action.xMin, action.xMax), span)
  const right = width - Math.max(18, Math.ceil(label / 2) + 4)
  const frame = { left, right, top: 16 + above, bottom: height - 30 - below }
  const parts = Math.max(2, Math.min(5, Math.floor((right - left) / (label + 10))))
  const xTicks = ticks(action.xMin, action.xMax, parts)
  const toX = (x: number): number => frame.left + ((x - action.xMin) / (action.xMax - action.xMin)) * (frame.right - frame.left)
  const toY = (y: number): number => frame.bottom - ((y - min) / (max - min)) * (frame.bottom - frame.top)
  const trace = (curve: (x: number) => number, source: string): (Pt | null)[] => samples({ ...action, fn: source }, marked).map((x) => {
    const y = curve(x)
    return Number.isFinite(y) && y >= min && y <= max ? { x: toX(x), y: toY(y) } : null
  })
  const extra = others.map((source) => { const curve = compileExpr(source); return { fn: curve, points: trace(curve, source) } })
  return { width, height, points: trace(fn, action.fn), extra, frame, toX, toY, fn, xSpan: span, xTicks, yTicks, yMin: min, yMax: max }
}

const clean = (value: number): number => Number(value.toPrecision(12)) + 0
/** 离开曲线的点最远能到哪。本来就不会是负的东西（人数、斤数），不让拖到零下面。 */
export function freeRange({ xMin, xMax }: PlotAction, plot: PlotLayout): { readonly x: readonly [number, number]; readonly y: readonly [number, number] } {
  const zero = plot.toY(0) + 0.01
  return { x: [xMin, xMax], y: [plot.points.every((point) => point === null || point.y <= zero) ? Math.max(0, plot.yMin) : plot.yMin, plot.yMax] }
}
/**
 * 手拖到了 `hand`（图里的像素），离开曲线的点落在哪。横竖都落在好读的数上；
 * 还在原来那一竖排附近，横着就不动；快碰到线了就贴上去。手抖一点，也能直直地往上拖到线上。
 */
export function dropAt(action: PlotAction, plot: PlotLayout, hand: Pt, home: Pt): Pt {
  const { frame } = plot
  const range = freeRange(action, plot)
  const within = (value: number, [low, high]: readonly [number, number]): number => Math.min(high, Math.max(low, value))
  const round = (value: number, size: number, limits: readonly [number, number]): number => { const step = tidyStep(size / 100); return within(clean(Math.round(value / step) * step), limits) }
  const x = Math.abs(plot.toX(home.x) - hand.x) < 10 ? home.x : round(action.xMin + ((hand.x - frame.left) / (frame.right - frame.left)) * (action.xMax - action.xMin), action.xMax - action.xMin, range.x)
  const line = plot.fn(x)
  if (Number.isFinite(line) && line >= range.y[0] && line <= range.y[1] && Math.abs(plot.toY(line) - hand.y) < 8) return { x, y: clean(line) }
  return { x, y: round(plot.yMin + ((frame.bottom - hand.y) / (frame.bottom - frame.top)) * (plot.yMax - plot.yMin), plot.yMax - plot.yMin, range.y) }
}
