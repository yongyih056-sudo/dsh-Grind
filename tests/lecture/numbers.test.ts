/** 表和图对账：同一样东西，表上算的和图上读的要一样；拿不准的都放过。 */
import { describe, expect, it } from 'vitest'

import { checkNumbers } from '../../src/model/lecture/check-numbers.js'
import { checkSteps } from '../../src/model/lecture/check.js'
import type { Action, Step } from '../../src/model/lecture/types.js'
import { checkTex } from '../../src/host/lecture/tools.js'

const steps = (...actions: Action[]): Step[] => actions.map((action) => ({ say: '看这里。', do: action }))
const check = (now: Action[], before: Action[] = []): string[] => checkNumbers(before, steps(...now)).map(({ step, message }) => `${step}: ${message}`)
const table = (rows: string[][], id = 't'): Action => ({ type: 'table', id, rows })
/** 小麦最多 `wheat` 斤、机器最多 `machines` 台的一条直线。 */
const ppc = (wheat: number, machines: number, id = 'ppc'): Action => ({ type: 'plot', id, fn: `${machines} - ${machines / wheat}*x`, xMin: 0, xMax: wheat, label: 'PPC：机器产量', xLabel: '小麦（斤）', yLabel: '机器（台）' })
const point = (x: number, y?: number, label?: string, target = 'ppc'): Action => ({ type: 'point', target, x, y, label, name: `p${x}${y ?? ''}` })
/** issue 3 里的那张表：同一小时，种 10 斤小麦或者造 2 台机器。 */
const hour = table([['同一小时用来做什么', '得到', '放弃'], ['种小麦', '10 斤小麦', '2 台机器'], ['造机器', '2 台机器', '10 斤小麦']])
const cakes: Action = { type: 'plot', id: 'cakes', fn: '16 - x^2', xMin: 0, xMax: 4, xLabel: '蛋糕（个/天）', yLabel: '吐司（条/天）' }
const plan = (last = '0'): Action => table([['方案', '蛋糕（个/天）', '吐司（条/天）'], ['A', '0', '16'], ['B', '1', '15'], ['C', '2', '12'], ['D', '3', '7'], ['E', '4', last]])

describe('表和图对不上', () => {
  it('issue 里的例子：表上 1 台换 5 斤，图上 1 台换 1.25 斤，退回去改', () => {
    const [only, ...more] = check([hour, ppc(25, 20), point(10)])
    expect(more).toEqual([])
    expect(only).toMatch(/^2: the table "t" and the graph "ppc" disagree: row 1 .*小麦（斤） 10 with 机器（台） 2, but at 10 the graph reads 12, and moving 10 along it changes 机器（台） by 8/)
  })
  it('原样照搬 issue：图没写轴名，先要求写上，写上了才好对账', () => {
    const old: Action = { type: 'plot', id: 'ppc', fn: '20-0.8*x', xMin: 0, xMax: 25, label: 'PPC：机器产量' }
    expect(checkSteps({ kind: 'lesson', steps: steps(hour, old, point(10)), onBoard: new Map(), checkTex }).map(({ message }) => message)).toEqual([expect.stringContaining('needs xLabel and yLabel')])
  })
  it('issue 里说的改法：10 个工时，全种粮 100 斤、全造机器 20 台，对得上', () => {
    expect(check([hour, ppc(100, 20), point(10), point(10, 18, '(10, 18)')])).toEqual([])
    expect(check([table([['', '小麦（斤）', '机器（台）'], ['全种粮', '100', '0'], ['全造机器', '0', '20']]), ppc(100, 20)])).toEqual([])
  })
  it('表先讲、图在后面一段才画，也查', () => {
    expect(check([ppc(25, 20)], [hour])).toHaveLength(1)
    expect(check([ppc(100, 20)], [hour])).toEqual([])
  })
  it('五行里写错一行，指出是哪一行；四舍五入的不算错', () => {
    expect(check([plan(), cakes])).toEqual([])
    expect(check([plan('5'), cakes]).join()).toMatch(/row 5 .*蛋糕（个\/天） 4 with 吐司（条\/天） 5, but at 4 the graph reads 0/)
    expect(check([plan('5')], [cakes])).toHaveLength(1)
    const cool: Action = { type: 'plot', id: 'cool', fn: '20 + 70*exp(-0.12*x)', xMin: 0, xMax: 30, xLabel: '时间（分钟）', yLabel: '温度（度）' }
    expect(check([cool, table([['时间（分钟）', '温度（度）'], ['0', '90'], ['5', '58'], ['10', '41'], ['20', '26']])])).toEqual([])
    expect(check([cool, table([['时间（分钟）', '0', '5', '10'], ['温度（度）', '90 度', '58 度', '60 度']])])).toHaveLength(1)
  })
  it('科学计数法也是数：3.0e1 和 30 一样要对账，不能悄悄跳过', () => {
    const line: Action = { type: 'plot', id: 'g', fn: '3*x', xMin: 0, xMax: 10, xLabel: 'time (s)', yLabel: 'dist (m)' }
    const rows = (last: string): Action => table([['time (s)', 'dist (m)'], ['1', '3'], ['2', '6'], ['3', last]])
    expect(check([line, rows('30')])).toHaveLength(1)
    expect(check([line, rows('3.0e1')])).toHaveLength(1)
    expect(check([line, rows('3e1')])).toHaveLength(1)
    expect(check([line, rows('9.0e0')])).toEqual([])
  })
  it('先画表再一格一格填，按填好的算', () => {
    const blank = table([['方案', '蛋糕（个/天）', '吐司（条/天）'], ['A', '0', '16'], ['B', '1', '15'], ['C', '2', '……?']])
    expect(check([cakes, blank, { type: 'fill', target: 't', row: 3, col: 3, values: ['12'] }])).toEqual([])
    expect(check([{ type: 'fill', target: 't', row: 3, col: 3, values: ['14'] }], [cakes, blank])).toHaveLength(1)
  })
  it('数学里没写轴名的 x、y 和那条式子，在同一段里也对', () => {
    const curve: Action = { type: 'plot', id: 'c', fn: 'x^2 - 2*x', xMin: -1, xMax: 4 }
    expect(check([curve, table([['$x$', '$y$'], ['0', '0'], ['1', '-1'], ['3', '3']])])).toEqual([])
    expect(check([curve, table([['$x$', '$x^2 - 2x$'], ['0', '0'], ['1', '−1'], ['3', '4']])])).toHaveLength(1)
    expect(check([table([['x', 'y'], ['0', '5'], ['1', '7']])], [curve])).toEqual([])
  })
  it('点的标签写着坐标，要和点真的在的地方一样；柱子和表里同名的那几行也一样', () => {
    expect(check([ppc(25, 20), point(10, 8, 'C (10, 12)')])).toEqual(['2: the label says (10, 12) but the point is at (10, 8)'])
    expect(check([ppc(25, 20), point(10, undefined, 'C (10, 12)')])).toEqual([])
    const bars = (b: number): Action => ({ type: 'bars', id: 'b', items: [{ label: '甲国', value: 10 }, { label: '乙国', value: b }], unit: '斤', label: '小麦' })
    const rows = table([['', '小麦（斤）', '机器（台）'], ['甲国', '10', '5'], ['乙国', '6', '6']])
    expect(check([rows, bars(6)])).toEqual([])
    expect(check([rows, bars(8)])).toEqual(['2: the bar "乙国" is 8 but the table says 6; use one set of numbers in both'])
  })
})

describe('这些不算对不上', () => {
  it.each<[string, Action[], Action[]]>([
    ['两个国家放一张表，图先画了一个', [table([['', '小麦（斤）', '机器（台）'], ['甲国', '10', '12'], ['乙国', '20', '9']]), ppc(25, 20)], []],
    ['表头写明是另一个国家', [table([['', '乙国的小麦（斤）', '乙国的机器（台）'], ['只种小麦', '60', '0'], ['只造机器', '0', '30']]), ppc(25, 20)], []],
    ['线里面和线外面的方案，和同一行上的对照', [table([['方案', '蛋糕（个/天）', '吐司（条/天）'], ['B', '1', '15'], ['C', '2', '12'], ['D', '3', '7'], ['F', '2', '8'], ['G', '3', '10']]), cakes], []],
    ['不在线上，但图上单独摆了这个点', [ppc(25, 20), table([['', '小麦（斤）', '机器（台）'], ['现在', '10', '8']]), point(10, 8)], []],
    ['条件变了，换一张新表，图还没画', [table([['', '小麦（斤）', '机器（台）'], ['全种粮', '25', '0'], ['全造机器', '0', '40']])], [ppc(25, 20)]],
    ['条件变了，图上添了新的线', [{ type: 'curve', target: 'ppc', fn: '40 - 1.6*x' }, table([['', '小麦（斤）', '机器（台）'], ['全种粮', '25', '0'], ['全造机器', '0', '40'], ['一半一半', '12.5', '20']])], [ppc(25, 20)]],
    ['另一张图对得上这张旧表', [ppc(60, 30, 'other')], [hour, ppc(100, 20)]],
    ['弯的线上一步一步的账', [cakes, table([['多做的蛋糕（个）', '少做的吐司（条）'], ['1', '1'], ['1', '3'], ['1', '5']])], []],
    ['约数、范围和空着的格子', [cakes, table([['蛋糕（个/天）', '吐司（条/天）'], ['约 2', '10'], ['3', '5–9'], ['4', '……?']])], []],
    ['单位不一样', [ppc(25, 20), table([['小麦（公斤）', '机器（台）'], ['5', '12'], ['1', '3']])], []],
    ['说的不是同一样东西', [ppc(25, 20), table([['工人（个）', '工资（元）'], ['1', '100'], ['2', '180']])], []],
    ['数学课的表，图不用写轴名', [{ type: 'plot', id: 's', fn: 'sin(x)', xMin: 0, xMax: 6 }, table([['x', 'sin(x)', 'cos(x)'], ['0', '0', '1']]), table([['式子', '展开'], ['2(x+1)', '2x+2']], 'u')], []],
    ['合计那一行，和写着「A→B」的变化', [cakes, table([['方案', '蛋糕（个/天）', '吐司（条/天）'], ['A', '0', '16'], ['B', '1', '15'], ['A→B', '1', '1'], ['合计', '10', '50']])], []],
  ])('%s', (_, now, before) => { expect(check(now, before)).toEqual([]) })
})

/** 各科里表和图都有的课，照平常会写的样子编的。`wrong` 是故意写错的那一版。 */
describe('各科常见的课', () => {
  const plot = (fn: string, xMin: number, xMax: number, xLabel?: string, yLabel?: string, label?: string): Action => ({ type: 'plot', id: 'g', fn, xMin, xMax, xLabel, yLabel, label })
  it.each<[string, Action[], Action[] | undefined]>([
    ['物理：匀速直线运动', [table([['时间（秒）', '路程（米）'], ['0', '0'], ['2', '10'], ['4', '20']]), plot('5*x', 0, 6, '时间（秒）', '路程（米）')], [table([['时间（秒）', '路程（米）'], ['0', '0'], ['2', '12'], ['4', '24']]), plot('5*x', 0, 6, '时间（秒）', '路程（米）')]],
    ['物理：自由落体，表里四舍五入', [plot('4.9*x^2', 0, 4, '时间（s）', '下落距离（m）'), table([['时间（s）', '下落距离（m）'], ['1', '4.9'], ['2', '19.6'], ['3', '44']])], [plot('4.9*x^2', 0, 4, '时间（s）', '下落距离（m）'), table([['时间（s）', '下落距离（m）'], ['1', '4.9'], ['2', '9.8'], ['3', '44.1']])]],
    ['化学：半衰期', [plot('100*0.5^(x/8)', 0, 32, '时间（天）', '剩下的碘（克）'), table([['时间（天）', '剩下的碘（克）'], ['0', '100'], ['8', '50'], ['16', '25'], ['24', '12.5']])], [plot('100*0.5^(x/8)', 0, 32, '时间（天）', '剩下的碘（克）'), table([['时间（天）', '剩下的碘（克）'], ['0', '100'], ['8', '50'], ['16', '0'], ['24', '12.5']])]],
    ['经济：需求和供给，两条线', [plot('100-10*x', 0, 10, '价格（元）', '数量（个）', '需求'), { type: 'curve', target: 'g', fn: '20+10*x', label: '供给' }, table([['价格（元）', '需求量（个）', '供给量（个）'], ['2', '80', '40'], ['4', '60', '60']])], undefined],
    ['经济：比较优势，两个国家两张图', [table([['', '小麦（斤）', '布（匹）'], ['甲国一天', '10', '5'], ['乙国一天', '6', '6']]), { ...plot('5-0.5*x', 0, 10, '小麦（斤）', '布（匹）', '甲国'), id: 'g1' } as Action, { ...plot('6-x', 0, 6, '小麦（斤）', '布（匹）', '乙国'), id: 'g2' } as Action], undefined],
    ['金融：复利', [table([['年', '余额（元）'], ['0', '1,000'], ['10', '1,629'], ['20', '2,653']]), plot('1000*1.05^x', 0, 30, '年', '余额（元）')], [table([['年', '余额（元）'], ['0', '1,000'], ['10', '1,500'], ['20', '2,000']]), plot('1000*1.05^x', 0, 30, '年', '余额（元）')]],
    ['数学：梯度下降，表里每行是一步', [plot('x^2', -4, 4), table([['第几步', 'x', '坡度', '新的 x'], ['1', '3', '6', '2.4'], ['2', '2.4', '4.8', '1.92']])], undefined],
    ['数学：割线越来越短', [plot('x^2', 0, 3), table([['$\\Delta x$', '平均变化率'], ['1', '3'], ['0.1', '2.1'], ['0.01', '2.01']])], undefined],
    ['统计：一排数据和一条拟合的线，点都摆上去了', [plot('0.9*x-90', 150, 190, '身高（厘米）', '体重（公斤）'), table([['身高（厘米）', '体重（公斤）'], ['160', '50'], ['170', '68'], ['180', '70']]), point(160, 50, undefined, 'g'), point(170, 68, undefined, 'g'), point(180, 70, undefined, 'g')], undefined],
    ['英文课：wheat 和 machines', [table([['One hour of', 'You get', 'You give up'], ['farming', '10 kg of wheat', '2 machines'], ['building', '2 machines', '10 kg of wheat']]), plot('20-0.2*x', 0, 100, 'Wheat (kg)', 'Machines')], [table([['One hour of', 'You get', 'You give up'], ['farming', '10 kg of wheat', '2 machines'], ['building', '2 machines', '10 kg of wheat']]), plot('20-0.8*x', 0, 25, 'Wheat (kg)', 'Machines')]],
  ])('%s', (_, right, wrong) => {
    expect(check(right)).toEqual([])
    if (wrong) expect(check(wrong).join()).toContain('disagree')
  })
})

describe('科学计数法的其它写法', () => {
  it('3×10^4、3×10⁴、3·10^{4}、10⁴ 和 3e4 一样要对账', () => {
    const line: Action = { type: 'plot', id: 'g', fn: '3*x', xMin: 0, xMax: 10, xLabel: 'time (s)', yLabel: 'dist (m)' }
    const rows = (last: string): Action => table([['time (s)', 'dist (m)'], ['1', '3'], ['2', '6'], ['3', last]])
    for (const wrong of ['3×10^1', '3×10¹', '3·10^{1}', String.raw`$3\times10^{1}$`, '30']) expect(check([line, rows(wrong)]), wrong).toHaveLength(1)
    for (const right of ['9×10^0', '9×10⁰', '9·10^{0}', String.raw`$9\times10^{0}$`, '9']) expect(check([line, rows(right)]), right).toEqual([])
  })
})
