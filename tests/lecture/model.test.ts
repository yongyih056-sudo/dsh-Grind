import { describe, expect, it } from 'vitest'

import { LESSON, ANSWER } from './lesson.js'
import { checkSteps, elementsOf, salvage } from '../../src/model/lecture/check.js'
import { LOST_SAY, pointsAt } from '../../src/model/lecture/pointing.js'
import { compileExpr } from '../../src/model/lecture/expr.js'
import { findSnippet, parseInk, unitsOf } from '../../src/model/lecture/ink.js'
import { curveAt, findRoute, layoutDiagram, layoutPlot, tokenSpan, wrapText, wrapValue } from '../../src/model/lecture/layout.js'
import { StepSchema } from '../../src/model/lecture/schema.js'
import { sentencesOf, speechMs } from '../../src/model/lecture/timing.js'
import type { DiagramAction, Step } from '../../src/model/lecture/types.js'
import { checkTex } from '../../src/host/lecture/tools.js'

const plain = (text: string): string => unitsOf(parseInk(text)).map((u) => (u.kind === 'char' ? u.ch : `<${u.tex}>`)).join('')
const check = (steps: Step[], kind: 'lesson' | 'answer' = 'lesson'): string[] => checkSteps({ kind, steps, onBoard: new Map(), checkTex }).map((i) => `${i.step}: ${i.message}`)
const bus: DiagramAction = { type: 'diagram', id: 'bus', nodes: [{ id: 'cpu', label: 'CPU', row: 0, col: 0 }, { id: 'mid', label: '缓存', row: 0, col: 1 }, { id: 'ram', label: '内存', row: 0, col: 2 }], edges: [{ from: 'cpu', to: 'ram' }, { from: 'cpu', to: 'mid' }] }

describe('板书文字', () => {
  it('去掉 Markdown 记号，公式算一个整体', () => {
    expect(plain('**地址**是 $x^2$ 和 `mov`')).toBe('地址是 <x^2> 和 mov')
    expect(parseInk('# 标题\n- 一\n2. 二\n$$a+b$$\n```\nlet a\n```').map((b) => b.kind)).toEqual(['heading', 'bullet', 'number', 'math', 'code'])
  })
  it('还原多转义的换行，但不碰公式里的 \\nabla 和 \\neq', () => {
    expect(parseInk('第一行\\n第二行')).toHaveLength(2)
    expect(plain('$\\nabla f \\neq 0$')).toBe('<\\nabla f \\neq 0>')
  })
  it('没配对的 $ 当普通字，不吞掉后面的内容', () => {
    expect(plain('这本书 $5')).toBe('这本书 $5')
  })
  it('找要圈的字时忽略空格、大小写和记号，跨粗体也找得到', () => {
    const units = unitsOf(parseInk('内存 → CPU：回**数据**，$t = t_1$'))
    expect(findSnippet(units, 'cpu：回数据')).toEqual({ from: 5, to: 11 })
    expect(findSnippet(units, '$t=t_1$')).toEqual({ from: 13, to: 13 })
    expect(findSnippet(units, '硬盘')).toBeNull()
    expect(findSnippet(units, '  ')).toBeNull()
  })
})

describe('算式', () => {
  it.each([['x^2 - 2*x + 2', 3, 5], ['-x^2', 3, -9], ['2^3^2', 0, 512], ['sin(pi/2)*e^0', 0, 1], ['sigmoid(0)', 0, 0.5], ['1/(1+x)', 1, 0.5], ['1e3*x', 2, 2000], ['2.5e-4*x^2', 2, 0.001], ['3E2 + 1', 0, 301]])('%s', (source, x, y) => {
    expect(compileExpr(source)(x)).toBeCloseTo(y, 9)
  })
  it.each(['2x', 'x +', 'alert(1)', 'constructor(x)', 'x.y', '(x', 'x;x', '__proto__', '', '2e', '2e+', '2e-x'])('拒绝 %j', (source) => {
    expect(() => compileExpr(source)).toThrow(/cannot read/)
  })
})

describe('检查', () => {
  it('示范课和示范回答全部合格', () => {
    const lesson = LESSON.flatMap((part) => part.steps)
    for (const step of [...lesson, ...ANSWER.steps]) expect(StepSchema.safeParse(step).success).toBe(true)
    let onBoard = new Map() as ReturnType<typeof elementsOf>
    for (const part of [...LESSON, ANSWER]) {
      expect(checkSteps({ kind: part.kind, steps: part.steps, onBoard, checkTex })).toEqual([])
      onBoard = new Map([...onBoard, ...elementsOf([{ steps: part.steps }])])
    }
  })
  it('圈的字不存在时，把原文给模型看', () => {
    expect(check([{ say: '写', do: { type: 'write', id: 'a', text: '发地址' } }, { say: '圈', do: { type: 'mark', target: 'a', snippet: '发数据', style: 'circle' } }]))
      .toEqual(['2: snippet "发数据" is not in "a"; copy it exactly from: "发地址"'])
  })
  it('找出引用、格子、公式、算式和提问位置的错误', () => {
    const issues = check([
      { say: '圈', do: { type: 'mark', target: 'nope', snippet: 'x', style: 'circle' } },
      { say: '图', do: { ...bus, nodes: bus.nodes.map((n) => ({ ...n, col: 0 })) } },
      { say: '走', do: { type: 'send', target: 'bus', from: 'mid', to: 'ram', label: '1' } },
      { say: '公式', do: { type: 'write', id: 'f', text: '$\\frac{1$' } },
      { say: '曲线', do: { type: 'plot', id: 'p', fn: '2x', xMin: 0, xMax: 1 } },
      { say: '点', do: { type: 'point', target: 'p', x: 0.5 } },
      { say: '问', do: { type: 'ask', question: '？' } },
      { say: '读 `x`', do: { type: 'write', id: 'f', text: '重复' } },
    ]).join('\n')
    for (const part of ['1: target "nope" is not a write', '2: nodes "cpu" and "mid" share', '3: no edge joins "mid" and "ram"', '4: formula "\\frac{1" does not typeset', '5: cannot read "2x"', '7: ask must be the final step', '8: say is a caption that is also read aloud', '8: id "f" is already used']) expect(issues).toContain(part)
    expect(issues).not.toContain('6:')
  })
  it('改不对时去掉画不出来的动作，话还在', () => {
    const { steps, dropped } = salvage({ kind: 'lesson', onBoard: new Map(), checkTex, steps: [
      { say: '好的', do: { type: 'write', id: 'a', text: '好' } }, { say: '圈 $这里$', do: { type: 'mark', target: 'a', snippet: '坏', style: 'circle' } },
    ] })
    expect(dropped).toEqual([2])
    expect(steps[1]).toEqual({ say: LOST_SAY.zh })
    expect(steps[0]?.do?.type).toBe('write')
  })
  it('画不出来时，指着它说的话一起换掉，后面接着指的也是；不靠画面的话留着', () => {
    const save = (steps: Step[], locale?: 'en') => salvage({ kind: 'lesson', onBoard: new Map(), checkTex, steps, locale })
    const point = { type: 'point', target: 'missing', x: 10 } as const
    expect(save([{ say: '看曲线内部这个点。', do: point }])).toEqual({ steps: [{ say: LOST_SAY.zh }], dropped: [1], lost: [0] })
    // 下一句还要在那个点上做标记，再下一句光说不画也指着它：只说一遍没画出来
    const { steps, dropped, lost } = save([
      { say: '看这个点。', do: point }, { say: '把这个点涂红。', do: { type: 'area', target: 'missing', from: 1, to: 2 } }, { say: '这个点在图上偏左。' },
      { say: '最多能造 12 台，现在只造了 8 台，还有 4 台的余量。' }, { say: '这一点很重要。' },
      { say: '写下来。', do: { type: 'write', id: 'n', text: '12 - 8 = 4' } }, { say: '看这个框里的数。' }, { say: '图上这个点说明什么？', do: { type: 'ask', question: '还剩几台？' } },
    ])
    expect(steps.map(({ say }) => say)).toEqual([LOST_SAY.zh, '最多能造 12 台，现在只造了 8 台，还有 4 台的余量。', '这一点很重要。', '写下来。', '看这个框里的数。', '图上这个点说明什么？'])
    expect([dropped, lost]).toEqual([[1, 2], [0]])
    // 话不靠画面，留着；可画面确实少了，界面上照样说一声
    expect(save([{ say: '还剩 4 台的余量。', do: point }])).toEqual({ steps: [{ say: '还剩 4 台的余量。' }], dropped: [1], lost: [0] })
    // 题问的就是看不见的那个点，答不了，不问
    expect(save([{ say: '看这个点。', do: point }, { say: '想一想。', do: { type: 'ask', question: '图上这个点说明什么？' } }])).toEqual({ steps: [{ say: LOST_SAY.zh }], dropped: [1, 2], lost: [0] })
    expect(save([{ say: 'Look at this point.', do: point }], 'en').steps).toEqual([{ say: LOST_SAY.en }])
  })
  it('认得出哪句话指着板上的东西，也不冤枉普通的话', () => {
    for (const say of ['看曲线内部这个点。', '这条红线往上走。', '你看左边。', '横轴是粮食。', '图里有三个箭头。', '那几个格子是空的。', 'Look at the graph.', 'This red dot moves.', 'Follow the arrow on the curve, right here.']) expect(pointsAt(say), say).toBe(true)
    for (const say of ['这一点很重要。', '这个表示每天的量。', '讲到这里，先停一下。', '你看，还剩 4 台。', '这个线索够了。', '看得远一点。', '最多能造 12 台。', 'It costs 3 kg each.', 'At this rate, you lose 5 kg.']) expect(pointsAt(say), say).toBe(false)
  })
})

describe('排版和时长', () => {
  it('方框不重叠，被挡住的线绕开中间的方框', () => {
    const layout = layoutDiagram(bus, 500)
    const [cpu, mid, ram] = layout.nodes
    expect(cpu!.x + cpu!.w).toBeLessThan(mid!.x)
    expect(mid!.x + mid!.w).toBeLessThan(ram!.x)
    const peak = curveAt(layout.edges[0]!, 0.5)
    expect(peak.y < mid!.y || peak.y > mid!.y + mid!.h).toBe(true)
    for (const { a, b } of layout.edges) for (const p of [a, b]) expect(p.y).toBeGreaterThanOrEqual(0)
    expect(peak.y).toBeGreaterThan(0)
    expect(peak.y).toBeLessThan(layout.height)
  })
  it('箭头上的字不压着方框，也不出边；宽窄都一样', () => {
    const chain = (labels: readonly string[], value: string): DiagramAction => ({
      type: 'diagram', id: 'd', edges: labels.map((label, i) => ({ from: `n${i}`, to: `n${i + 1}`, label })),
      nodes: [...labels, ''].map((_, i) => ({ id: `n${i}`, label: ['太阳', '地球', '月亮', '普通弯月'][i]!, row: 0, col: i, value })),
    })
    const cases: DiagramAction[] = [
      // 真模型试讲时写出来的两张图，字都压在方框上
      chain(['光送到这里', '地球的影子'], '发出阳光'),
      { type: 'diagram', id: 'd', nodes: [{ id: 'a', label: '地球', row: 0, col: 0, value: '挡住阳光' }, { id: 'b', label: '地球影子', row: 0, col: 1, value: '月食：月亮才碰到' }, { id: 'c', label: '普通弯月', row: 1, col: 1, value: '月亮：影子碰不到' }], edges: [{ from: 'a', to: 'b', label: '影子伸向背着太阳的那边' }, { from: 'a', to: 'c', label: '碰不到' }] },
      chain(['request over the bus', 'copy 64 bytes', 'hit'], 'address 5'),
      // 斜着的箭头：字曾经把箭头尖盖住，看不出指向谁
      { type: 'diagram', id: 'd', nodes: [{ id: 'a', label: '太阳', row: 0, col: 0, value: '发出阳光' }, { id: 'b', label: '月球', row: 0, col: 2, value: '朝太阳的左半边亮' }, { id: 'c', label: '宇航员', row: 1, col: 1, value: '在靠太阳的一边看' }], edges: [{ from: 'a', to: 'b', label: '照亮左半边' }, { from: 'c', to: 'b', label: '正对亮面，看见整个亮圆面' }] },
      { type: 'diagram', id: 'd', nodes: [{ id: 'a', label: '月亮', row: 0, col: 0, value: '反射阳光' }, { id: 'b', label: '地球', row: 1, col: 0, value: '我们在这里' }], edges: [{ from: 'a', to: 'b', label: '反射光照到我们的眼睛里' }, { from: 'b', to: 'a', label: '抬头看' }] },
      { ...bus, edges: [{ from: 'cpu', to: 'ram', label: '绕过缓存直接读' }, { from: 'cpu', to: 'mid', label: '先问' }, { from: 'mid', to: 'cpu', label: '没有' }] },
    ]
    const wide = (line: string): number => Array.from(line).reduce((n, ch) => n + (/[\u2e80-\uffef]/.test(ch) ? 12 : 7.2), 0)
    for (const action of cases) for (const width of [280, 370, 480, 560, 760]) {
      const { nodes, edges, height, ...layout } = layoutDiagram(action, width)
      const spots = edges.map(({ label }) => { const w = Math.max(...label!.lines.map(wide)); return { x: label!.at.x - w / 2, y: label!.at.y - 12, w, h: 16 + (label!.lines.length - 1) * 15 } })
      spots.forEach((p, i) => {
        const [tip, edge] = [edges[i]!.b, edges[i]!.edge]
        expect(tip.x > p.x && tip.x < p.x + p.w && tip.y > p.y && tip.y < p.y + p.h, `${width}: ${edge.label} 盖住了箭头尖`).toBe(false)
        spots.slice(i + 1).forEach((q, j) => expect(p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y, `${width}: ${edge.label} 和 ${edges[i + 1 + j]!.edge.label} 叠在一起`).toBe(false))
      })
      for (const { edge, label } of edges) {
        expect(label!.lines.join('').replace(/ /g, '')).toBe(edge.label!.replace(/ /g, ''))
        label!.lines.forEach((line, i) => {
          const [x, y, w] = [label!.at.x, label!.at.y + i * 15, wide(line)]
          for (const box of nodes) expect(x + w / 2 <= box.x || x - w / 2 >= box.x + box.w || y + 3 <= box.y || y - 11 >= box.y + box.h, `${width}: ${edge.label} 压着 ${box.label}`).toBe(true)
          expect(x - w / 2).toBeGreaterThanOrEqual(0)
          expect(x + w / 2).toBeLessThanOrEqual(layout.width)
          expect(y - 11).toBeGreaterThanOrEqual(0)
          expect(y + 3).toBeLessThanOrEqual(height)
        })
      }
      // 地方够的时候不必缩小
      if (width >= 560 && nodes.length <= 3) expect(layout.width).toBeLessThanOrEqual(width)
    }
  })
  it('后面换上的长值也装得进方框，换值前后方框不变', () => {
    // 真模型试讲时写出来的图：值从「5 号格 = 42」换成长一倍的字
    const action: DiagramAction = { type: 'diagram', id: 'bus', nodes: [
      { id: 'cpu', label: 'CPU', row: 0, col: 0, value: 'x = a[5]' }, { id: 'ram', label: '内存', row: 0, col: 3, value: '5 号格 = 42' },
    ], edges: [{ from: 'cpu', to: 'ram', label: '总线' }] }
    const long = '读出 42；格子仍保留 42'
    for (const width of [300, 420, 560, 760]) {
      const layout = layoutDiagram(action, width, [{ node: 'ram', value: long }])
      const ram = layout.nodes[1]!
      const lines = wrapValue(ram, long)
      expect(lines.join('').replace(/ /g, '')).toBe(long.replace(/ /g, ''))
      expect(lines.length).toBeLessThanOrEqual(ram.valueLines)
      expect(ram.h).toBeGreaterThanOrEqual(58 + (lines.length - 1) * 17)
      for (const line of lines) expect(Array.from(line).reduce((n, ch) => n + (/[\u2e80-\uffef]/.test(ch) ? 13 : 7.8), 0)).toBeLessThanOrEqual(ram.w)
      expect(ram.x + ram.w).toBeLessThanOrEqual(layout.width)
      const route = findRoute(layout, 'cpu', 'ram')!
      const [start, end] = tokenSpan(layout, route, 'cpu', 'ram', 80)
      if (end - start < 1) {
        expect(curveAt(route, end).x + 40).toBeLessThanOrEqual(ram.x)
        expect(curveAt(route, start).x - 40).toBeGreaterThanOrEqual(layout.nodes[0]!.x + layout.nodes[0]!.w)
      }
    }
  })
  it('折行先在空格和标点处断，长词才从中间断', () => {
    expect(wrapText('hello big world', 60, 10)).toEqual(['hello big', 'world'])
    for (const line of wrapText('读出 42；格子仍保留 42', 60, 13)) expect(line).not.toMatch(/^[，。；：、]/)
    expect(wrapText('abcdefghijkl', 36, 10)).toEqual(['abcdef', 'ghijkl'])
    expect(wrapText('', 50, 10)).toEqual([])
  })
  it('状态图允许自环：无上方同列节点时朝上，上方已有节点时朝下，重复自环仍拒绝', () => {
    const dfa: DiagramAction = {
      type: 'diagram', id: 'dfa',
      nodes: [
        { id: 'q1', label: 'q1', row: 0, col: 0 },
        { id: 'q2', label: 'q2', row: 0, col: 1 },
      ],
      edges: [
        { from: 'q1', to: 'q2', label: '1' },
        { from: 'q2', to: 'q1', label: '0' },
        { from: 'q1', to: 'q1', label: '0' },
        { from: 'q2', to: 'q2', label: '1' },
      ],
    }
    expect(checkSteps({ kind: 'lesson', steps: [{ say: '看状态图。', do: dfa }, { say: '读 0 留在 q1。', do: { type: 'send', target: 'dfa', from: 'q1', to: 'q1', label: '0' } }], onBoard: new Map(), checkTex: () => null })).toEqual([])
    const dup: DiagramAction = { ...dfa, edges: [...dfa.edges, { from: 'q1', to: 'q1', label: 'dup' }] }
    expect(checkSteps({ kind: 'lesson', steps: [{ say: '重复自环。', do: dup }], onBoard: new Map(), checkTex: () => null })).toEqual([{ step: 1, message: 'edge q1 → q1 is listed twice' }])
    const lay1 = layoutDiagram(dfa, 500)
    for (const id of ['q1', 'q2']) {
      const box = lay1.nodes.find((n) => n.id === id)!
      const self = lay1.edges.find(({ edge }) => edge.from === id && edge.to === id)!
      const peak = curveAt(self, 0.5)
      expect(peak.y).toBeGreaterThan(0)
      expect(peak.y).toBeLessThan(box.y)
      expect(self.label!.at.y - 12).toBeGreaterThanOrEqual(0)
      const [start, end] = tokenSpan(lay1, findRoute(lay1, id, id)!, id, id, 30)
      expect(Number.isFinite(start) && Number.isFinite(end) && end > start).toBe(true)
    }
    const twoRow: DiagramAction = {
      type: 'diagram', id: 'tr',
      nodes: [
        { id: 'top', label: 'q1', row: 0, col: 0 },
        { id: 'bot', label: 'q2', row: 1, col: 0 },
      ],
      edges: [
        { from: 'top', to: 'bot', label: '1' },
        { from: 'top', to: 'top', label: '0' },
        { from: 'bot', to: 'bot', label: '1' },
      ],
    }
    const lay2 = layoutDiagram(twoRow, 500)
    const topBox = lay2.nodes.find((n) => n.id === 'top')!
    const botBox = lay2.nodes.find((n) => n.id === 'bot')!
    expect(curveAt(lay2.edges.find(({ edge }) => edge.from === 'top' && edge.to === 'top')!, 0.5).y).toBeLessThan(topBox.y)
    expect(curveAt(lay2.edges.find(({ edge }) => edge.from === 'bot' && edge.to === 'bot')!, 0.5).y).toBeGreaterThan(botBox.y + botBox.h)
  })
  it('反方向发送走同一条线', () => {
    const layout = layoutDiagram(bus, 500)
    const go = findRoute(layout, 'cpu', 'ram')!
    const back = findRoute(layout, 'ram', 'cpu')!
    expect(curveAt(go, 0)).toEqual(curveAt(back, 1))
  })
  it('冲到无穷大的曲线仍然画得出主体', () => {
    const plot = layoutPlot({ type: 'plot', id: 'p', fn: '1/x', xMin: -4, xMax: 4 }, 500)
    expect(plot.points.filter(Boolean).length).toBeGreaterThan(120)
    expect(plot.points.every((p) => p === null || (p.y >= 0 && p.y <= plot.height))).toBe(true)
  })
  it('按句子切开，小数点不算句号', () => {
    expect(sentencesOf('先看这里。圆周率是 3.14 左右！对吗？')).toEqual(['先看这里。', '圆周率是 3.14 左右！', '对吗？'])
    expect(sentencesOf('The value is 3.5 here. Then it moves.')).toEqual(['The value is 3.5 here.', 'Then it moves.'])
    expect(sentencesOf('没有句号')).toEqual(['没有句号'])
  })
  it('语速加倍，时间减半', () => { expect(speechMs('一二三四五六七八九十', 2)).toBeCloseTo(speechMs('一二三四五六七八九十') / 2) })
})
