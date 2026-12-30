/**
 * 表和图对账：同一样东西，表上算出来的和图上读出来的要一样。
 *
 * 靠轴的名字和单位认表里哪一列（哪一格）说的是哪根轴。一行里的两个数，只要是下面一种就算对得上：
 * 在哪条线上；是图上单独摆的点；沿着线走一步的账（少种 10 斤，换 2 台）。
 * 拿不准的都放过：认不出是同一样东西、写的是约数、差得肉眼看不出来。错误信息写给模型看，也说清不是同一回事时该怎么写。
 */
import { compileExpr } from './expr.js'
import { opticalIssue } from './check-optics-table.js'
import type { Fn } from './expr.js'
import { bareTex } from './ink.js'
import { plotKnots, plotNumber, plotRange } from './layout.js'
import type { Action, Step } from './types.js'

type Of<T extends Action['type']> = Extract<Action, { type: T }>
/** 一根轴，或者表里的一列。`gap`：写的是多了多少、少了多少，不是一共多少。 */
interface Named { readonly name: string; readonly unit: string; readonly gap: boolean }
interface Amount { readonly value: number; readonly decimals: number; readonly rest: string }
/** `run`：第一列就是数（时间、年份），一行接一行是同一条线上的点，不是两个国家、两个人。 */
interface Pair { readonly x: Amount; readonly y: Amount; readonly gap: boolean; readonly run: boolean; readonly row: number }
interface Sheet { readonly id: string; readonly label?: string | undefined; readonly rows: string[][]; readonly step: number }
interface Curve { readonly fn: Fn; readonly knots: readonly number[] }
const curveOf = (plot: Of<'plot'>): Curve => ({ fn: compileExpr(plot.fn), knots: plotKnots(plot) })
interface Graph { readonly plot: Of<'plot'>; readonly curves: Curve[]; readonly points: { readonly x: number; readonly y: number }[]; readonly step: number; readonly x: Named; readonly y: readonly Named[]; readonly bare: boolean; readonly span: number }

const POWERS: Readonly<Record<string, string>> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' }
/** 3×10^4、3×10⁴、10⁴、3·10^{4} 这几种写法先换成 3e4、1e4，后面按科学计数法读。 */
function sci(text: string): string {
  const powered = text.replace(/(?<=10)[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (run) => `^${[...run].map((ch) => POWERS[ch]).join('')}`)
    .replace(/(\d(?:\.\d+)?)\s*[×·*]\s*10\s*\^\s*\{?\s*([+\-−]?\d+)\s*\}?/g, (_, m: string, e: string) => `${m}e${e.replace('−', '-')}`)
  return powered.replace(/(^|[^\d.e])10\s*\^\s*\{?\s*([+\-−]?\d+)\s*\}?/g, (_, pre: string, e: string) => `${pre}1e${e.replace('−', '-')}`)
}
const flat = (text: string): string => sci(bareTex(text).replace(/\\text\{([^}]*)\}/g, '$1').replace(/\\times|\\cdot/g, '×')).replace(/\\[,;: ]|[\s*{}$]/g, '').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/−/g, '-').toLowerCase()
const singular = (text: string): string => text.replace(/(?<=[a-z]{2})s$/, '')

function namedOf(text: string): Named {
  const plain = flat(text)
  const [, before = plain, unit = ''] = /^[a-z]\([a-z]\)$/.test(plain) ? [] : /^(.+?)\(([^()]*)\)$/.exec(plain) ?? []
  const gap = /^(?:得到|换来|放弃|失去|多|少)[^的]{0,3}的(?=.)/.exec(before)?.[0] ?? ''
  const name = before.slice(gap.length)
  return { name: singular(name.replace(/(?<=.)(?:的?(?:产量|数量|总量|产出)|output|quantity|amount)$/, '')), unit: singular(unit), gap: gap !== '' }
}
const base = (unit: string): string => unit.split('/')[0]!
/** 同一样东西。单位只差「每天」「每小时」的，只能拿来比一换一的账，不能比一共多少。 */
function same(cell: Named, axis: Named): 'level' | 'gap' | undefined {
  if (cell.name === '' || cell.name !== axis.name) return undefined
  if (cell.unit === axis.unit || cell.unit === '' || axis.unit === '') return cell.gap ? 'gap' : 'level'
  return base(cell.unit) === base(axis.unit) ? 'gap' : undefined
}

/** 一格里的数。约数、范围、算式都不当数。 */
function amountOf(cell: string): Amount | undefined {
  const text = flat(cell).replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
  // 科学计数法（3.0e1）也是数；认不出来的话这一格会被悄悄跳过，写错的数就漏过去了
  const [, digits, rest = ''] = /^([-+]?\d+(?:\.\d+)?(?:e[+-]?\d+)?)(.*)$/.exec(text) ?? []
  if (digits === undefined || /^[-+~–—〜～到至/×÷·^=.:：,，]|^(?:万|亿|千|百|k\b|m\b|million|多|来|左右|以上|以下|%)/.test(rest)) return undefined
  const [mantissa, exp] = digits.split('e')
  return { value: Number(digits), decimals: (mantissa!.split('.')[1]?.length ?? 0) - Number(exp ?? 0), rest }
}
/** 这一格写的是不是这根轴上的一个数：「10 斤小麦」「小麦 10 斤」「2 台机器」。 */
function inlineOf(cell: string, axis: Named): Amount | undefined {
  if (axis.name === '' || /^[a-z]$/.test(axis.name)) return undefined
  const text = flat(cell)
  const ahead = text.startsWith(axis.name)
  const found = amountOf(ahead ? text.slice(axis.name.length).replace(/^[:：是=]/, '') : text)
  if (!found) return undefined
  const rest = singular(found.rest)
  if (!ahead && !rest.endsWith(axis.name)) return undefined
  const unit = singular(ahead ? rest : rest.slice(0, -axis.name.length).replace(/(?:的|of)$/, ''))
  return unit === axis.unit || unit === base(axis.unit) || unit === '' || (axis.unit === '' && unit.length <= 2) ? found : undefined
}

/** 合计、平均这样的行不是图上的一个点，不比。 */
const SUMMARY = /^(?:合计|总计|总共|一共|平均|相差|差|total|sum|average|mean|difference)/
/** 「A→B」「从 1 到 2」写的是变了多少。 */
const MOVE = /→|->|^从.+到/
/** 从表里找出成对的数。先看表头，再看第一列，都不是就一格一格认。 */
function pairsOf(rows: readonly (readonly string[])[], { x, y, bare }: Graph): Pair[] {
  const across = rows[0]!.map((_, col) => rows.map((row) => row[col] ?? ''))
  for (const [grid, turned] of [[rows, false], [across, true]] as const) {
    const heads = grid[0]!.map(namedOf)
    const at = (axes: readonly Named[]): readonly [number, 'level' | 'gap', Named] | undefined => {
      const hits = heads.flatMap((head, col) => axes.flatMap((axis) => { const how = same(head, axis); return how ? [[col, how, head] as const] : [] }))
      return hits.length === 1 ? hits[0] : undefined
    }
    const [left, right] = [at([x]), at(y)]
    if (!left || !right || left[0] === right[0]) continue
    const read = (cell: string | undefined, head: Named, axis: Named): Amount | undefined => {
      const found = amountOf(cell ?? '')
      return found && ['', head.unit, axis.unit, base(axis.unit)].includes(singular(found.rest)) ? found : inlineOf(cell ?? '', axis)
    }
    return grid.slice(1).flatMap((row, i) => {
      const run = left[0] === 0 || right[0] === 0
      const title = run ? '' : flat(row[0] ?? '')
      if (SUMMARY.test(title)) return []
      const [a, b] = [read(row[left[0]], left[2], x), read(row[right[0]], right[2], y[0]!)]
      return a && b ? [{ x: a, y: b, gap: left[1] === 'gap' || right[1] === 'gap' || MOVE.test(title), run, row: turned ? 0 : i + 1 }] : []
    })
  }
  if (bare) return []
  return rows.slice(1).flatMap((row, i) => {
    const pick = (axis: Named): { col: number; amount: Amount }[] => row.flatMap((cell, col) => { const amount = inlineOf(cell, axis); return amount ? [{ col, amount }] : [] })
    const [[a, ...moreA], [b, ...moreB]] = [pick(x), pick(y[0]!)]
    return a && b && moreA.length + moreB.length === 0 && a.col !== b.col ? [{ x: a.amount, y: b.amount, gap: false, run: false, row: i + 1 }] : []
  })
}

const rounding = ({ decimals }: Amount): number => 0.5 * 10 ** -decimals
/** 容许末位舍入，但不能抹掉整段变化、跨零或把相对起点的方向写反。 */
function agrees(actual: number, given: Amount, span: number, limit: number, start = 0): boolean {
  if (!Number.isFinite(actual) || !Number.isFinite(given.value)) return false
  const noise = 8 * Number.EPSILON * Math.max(Math.abs(actual), Math.abs(given.value), Math.min(span, 1))
  const error = Math.abs(actual - given.value)
  if (error > limit) return false
  if (error <= noise) return true
  for (const base of [0, start]) {
    if (Math.abs(actual - base) > noise && Math.abs(given.value - base) > noise && (actual - base) * (given.value - base) < 0) return false
  }
  return error <= Math.min(rounding(given), 0.05 * span) + noise
}
/** 折点是两段共同的节点。未注明约数时，不能把图上有小数的节点写成整数。 */
function atCurve({ fn, knots }: Curve, plot: Of<'plot'>, x: number, given: Amount, span: number, limit: number, approx = false): boolean {
  const actual = fn(x)
  if (!agrees(actual, given, span, limit, fn(plot.xMin))) return false
  if (approx || !Number.isInteger(given.value) || Number(plotNumber(actual, span)) === given.value) return true
  return !knots.some(k => Math.abs(x - k) <= Number.EPSILON * 8 * Math.max(Math.abs(k), plot.xMax - plot.xMin))
}
/** 在线上，或者就是图上单独摆的那个点。 */
function onGraph({ x, y }: Pair, { curves, points, span, plot }: Graph): boolean {
  const slack = Math.max(0.02 * span, Math.min(rounding(y), 0.05 * span)) + 1e-9
  return curves.some(curve => atCurve(curve, plot, x.value, y, span, slack))
    || points.some(point => agrees(point.x, x, plot.xMax - plot.xMin, Math.max(1e-9, Math.abs(point.x) * 0.02)) && agrees(point.y, y, span, slack))
}
/** 沿着线走 `dx`，高低最少差多少、最多差多少。`dx` 比整张图还宽时：直线照样能算，弯的说不准。 */
function stepOf(fn: Fn, { xMin, xMax }: Of<'plot'>, dx: number): readonly [number, number] | undefined {
  const width = xMax - xMin
  const reach = Math.min(dx, width)
  const diffs = Array.from({ length: 61 }, (_, i) => { const from = xMin + ((width - reach) * i) / 60; return Math.abs(fn(from + reach) - fn(from)) }).filter(Number.isFinite)
  const thirds = [0, 1, 2, 3].map((i) => fn(xMin + (width * i) / 3))
  const straight = [1, 2].every((i) => Math.abs(thirds[i + 1]! - 2 * thirds[i]! + thirds[i - 1]!) <= 1e-6 * (Math.abs(thirds[3]! - thirds[0]!) + 1e-9))
  if (diffs.length === 0 || (dx > width && !straight)) return undefined
  return [Math.min(...diffs) * (dx / reach), Math.max(...diffs) * (dx / reach)]
}
/** 一换一的账：少了这么多 x，正好多出这么多 y。 */
function onStep({ x, y }: Pair, { curves, plot }: Graph): boolean {
  const [dx, dy] = [Math.abs(x.value), Math.abs(y.value)]
  if (dx === 0 || dy === 0) return false
  const slack = Math.max(0.02 * dy, y.decimals > 0 ? rounding(y) : 0) + 1e-9
  return curves.some(({ fn }) => { const range = stepOf(fn, plot, dx); return range === undefined || (dy >= range[0] - slack && dy <= range[1] + slack) })
}

/**
 * 这张表里跟图对不上的行；空的是都对得上，`undefined` 是说不准。
 * `strict` 为假时只认「大多数都对、个别写错」的，免得把换了条件的新表当成错的。
 */
function wrongRows(pairs: readonly Pair[], graph: Graph, strict: boolean): Pair[] | undefined {
  const levels = pairs.filter(({ gap }) => !gap)
  const on = levels.filter((pair) => onGraph(pair, graph))
  if (on.length === pairs.length) return []
  const off = levels.filter((pair) => !on.includes(pair))
  // 大多数都在线上：剩下的是写错了。同一个 x 已经有一行对得上的，是另一种情形（有余力、做不到），不算
  const odd = off.filter(({ x }) => !on.some((pair) => pair.x.value === x.value))
  if (on.length >= 2 && odd.length < on.length) return odd
  if (!strict) return undefined
  if (levels.length >= 3 && levels.every(({ run }) => run)) return odd
  if (on.length >= 2) return undefined
  // 只对上一行时，多半是两样情形摆在一张表里。碰到轴的那一头例外：全种粮、全造机器，两头都该在线上
  if (on.length === 1) { const ends = off.filter(({ x, y }) => x.value === 0 || y.value === 0); return ends.length > 0 ? ends : undefined }
  return pairs.some((pair) => onStep(pair, graph)) ? [] : [...pairs]
}

function complain({ id, rows }: Sheet, pair: Pair, { plot, curves, x, span }: Graph): string {
  const short = (value: number) => plotNumber(value, span)
  const [name, other] = [plot.xLabel ?? 'x', plot.yLabel ?? 'y']
  const at = curves[0]!.fn(pair.x.value)
  const range = stepOf(curves[0]!.fn, plot, Math.abs(pair.x.value) || 1)
  const reads = Number.isFinite(at) && pair.x.value >= plot.xMin && pair.x.value <= plot.xMax ? `at ${pair.x.value} the graph reads ${short(at)}` : `the graph only runs from ${plot.xMin} to ${plot.xMax}`
  const costs = !range || pair.x.value === 0 || x.name === 'x' ? '' : `, and moving ${Math.abs(pair.x.value)} along it changes ${other} by ${range[1] - range[0] < 1e-6 * range[1] ? short(range[0]) : `${short(range[0])} to ${short(range[1])}`}`
  const where = pair.row > 0 ? `row ${pair.row} (${JSON.stringify(rows[pair.row]?.join(' | '))})` : 'one column'
  return `the table "${id}" and the graph "${plot.id}" disagree: ${where} pairs ${name} ${pair.x.value} with ${other} ${pair.y.value}, but ${reads}${costs}. A learner who works it out both ways gets two answers. Use one set of numbers in both. If that row is meant to be off the line, show it as a \`point\` with y; if the table is about another situation (another place, year or worker), say so in its headers`
}

/** 列名写着单位，或者格子里写着「10 斤小麦」这样的量，至少两样：说的是真东西。`sin(x)`、`2x+1` 不是。 */
function isReal(rows: readonly (readonly string[])[]): boolean {
  const heads = rows[0]!.filter((cell) => /(?:[^a-z]|[a-z]{2})\((?![xtnθ]\))[^()\d]+\)$/.test(flat(cell)))
  const things = (cell: string): boolean => { const rest = amountOf(cell)?.rest ?? ''; return !/^(?:的|倍|次|分之|位|行|列|维|阶)/.test(rest) && /^(?:[a-z/]*\p{Script=Han}{2,}|[a-z/]*\p{Script=Han}+[a-z]+|[a-z]{4,})/u.test(rest) }
  return heads.length >= 2 || rows.slice(1).some((row) => row.filter(things).length >= 2)
}

/** 柱子和表里同名的那几行，数要一样。单位能对上唯一一列才比。 */
function wrongBar(bars: Of<'bars'>, rows: readonly (readonly string[])[]): string | undefined {
  if (!bars.unit) return undefined
  const cols = rows[0]!.map(namedOf).flatMap((head, col) => (col > 0 && head.unit === singular(flat(bars.unit!)) ? [{ head, col }] : []))
  const only = cols[0]
  if (!only || cols.length > 1 || (bars.label !== undefined && !flat(bars.label).includes(only.head.name))) return undefined
  const twins = bars.items.flatMap(({ label, value }) => { const row = rows.slice(1).find((cells) => flat(cells[0] ?? '') === flat(label)); const cell = amountOf(row?.[only.col] ?? ''); return cell ? [{ label, value, cell: cell.value }] : [] })
  const odd = twins.length < 2 ? undefined : twins.find(({ value, cell }) => Math.abs(value - cell) > 0.02 * Math.max(Math.abs(value), Math.abs(cell)))
  return odd && `the bar "${odd.label}" is ${odd.value} but the table says ${odd.cell}; use one set of numbers in both`
}

/** `before` 是前几段做过的动作。只报这一段新带来的对不上。 */
export function checkNumbers(before: readonly Action[], steps: readonly Step[]): { step: number; message: string }[] {
  const issues: { step: number; message: string }[] = []
  const sheets = new Map<string, Sheet>()
  const graphs = new Map<string, Graph>()
  const bars: { action: Of<'bars'>; step: number }[] = []
  const take = (action: Action, step: number): void => {
    switch (action.type) {
      case 'table': if ((action.style ?? 'table') === 'table' && action.rows.length > 1) sheets.set(action.id, { id: action.id, label: action.label, rows: action.rows.map((row) => [...row]), step }); break
      case 'fill': {
        const sheet = sheets.get(action.target)
        const row = sheet?.rows[action.row]
        if (!sheet || !row) break
        action.values.forEach((value, i) => { row[(action.col ?? 1) - 1 + i] = value })
        sheets.set(sheet.id, { ...sheet, step: Math.max(step, sheet.step) })
        break
      }
      case 'plot': {
        const bare = action.xLabel === undefined && action.yLabel === undefined
        // 没写轴名的，多半是数学里的 x 和 y：表头写着 x 和 y、f(x)，或者就是那条式子，也认得
        const y = action.yLabel !== undefined ? [namedOf(action.yLabel)] : ['y', 'f(x)', `y=${action.fn}`, action.fn].map((text) => ({ name: flat(text), unit: '', gap: false }))
        try {
          const { min, max } = plotRange(action)
          graphs.set(action.id, { plot: action, curves: [curveOf(action)], points: [], step, x: namedOf(action.xLabel ?? 'x'), y, bare, span: (max - min) / 1.2 })
        } catch { /* 算式读不懂，画曲线那一步已经报过 */ }
        break
      }
      case 'curve': {
        const graph = graphs.get(action.target)
        try { if (graph) graph.curves.push(curveOf({ ...graph.plot, fn: action.fn })) } catch { /* 同上 */ }
        break
      }
      case 'point': if (action.y !== undefined) graphs.get(action.target)?.points.push({ x: action.x, y: action.y }); break
      case 'bars': bars.push({ action, step }); break
      default:
    }
  }
  for (const action of before) take(action, 0)
  steps.forEach(({ do: action }, i) => { if (action) take(action, i + 1) })

  steps.forEach(({ do: action }, i) => {
    if (action?.type !== 'point' || action.label === undefined) return
    const [, a, b] = /\(([+-]?\d+(?:\.\d+)?)[,，]([+-]?\d+(?:\.\d+)?)\)/.exec(flat(action.label)) ?? []
    const graph = graphs.get(action.target)
    const y = action.y ?? graph?.curves[0]!.fn(action.x)
    if (a === undefined || b === undefined || y === undefined || !Number.isFinite(y)) return
    const width = graph ? graph.plot.xMax - graph.plot.xMin : Infinity
    const span = graph?.span ?? Infinity
    const given = amountOf(b)!, limit = Math.max(0.051, Math.abs(y) * 0.02)
    const right = action.y === undefined && graph
      ? atCurve(graph.curves[0]!, graph.plot, action.x, given, span, limit, /(?:约|≈|about|approximately|approx\.?)\(/.test(flat(action.label)))
      : agrees(y, given, span, limit)
    if (!agrees(action.x, amountOf(a)!, width, 0.051) || !right) {
      issues.push({ step: i + 1, message: `the label says (${a}, ${b}) but the point is at (${plotNumber(action.x, width)}, ${plotNumber(y, span)})` })
    }
  })

  const real = [...sheets.values()].find(({ rows }) => isReal(rows))
  for (const { plot, step } of graphs.values()) {
    if (step > 0 && real && (plot.xLabel === undefined || plot.yLabel === undefined)) issues.push({ step, message: `the table "${real.id}" has real amounts, so this graph needs xLabel and yLabel with the same names and units as the table; the numbers on both must agree` })
  }
  for (const sheet of sheets.values()) {
    const optical = sheet.step > 0 && opticalIssue(sheet.label, sheet.rows)
    if (optical) issues.push({ step: sheet.step, message: `table "${sheet.id}", ${optical}` })
    const rivals = [...graphs.values()].flatMap((graph) => {
      // 没写轴名的 x、y 到处都用，只在同一段里比
      const pairs = graph.bare && (sheet.step === 0 || graph.step === 0) ? [] : pairsOf(sheet.rows, graph)
      return pairs.length === 0 ? [] : [{ graph, wrong: wrongRows(pairs, graph, graph.step > 0 || sheet.step === 0) }]
    })
    // 板上有别的图跟这张表对得上，就是照那张图写的
    const last = rivals.some(({ wrong }) => wrong?.length === 0) ? undefined : rivals.filter(({ graph, wrong }) => wrong !== undefined && sheet.step + graph.step > 0).at(-1)
    if (last) issues.push({ step: Math.max(sheet.step, last.graph.step), message: complain(sheet, last.wrong![0]!, last.graph) })
    for (const { action, step } of bars) {
      const problem = step === 0 && sheet.step === 0 ? undefined : wrongBar(action, sheet.rows)
      if (problem !== undefined) issues.push({ step: Math.max(step, sheet.step), message: problem })
    }
  }
  return issues
}
