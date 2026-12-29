/** 往年卷子：照题号把题一道道认出来，按考点数次数。全是纯函数，不用起宿主。真的 PDF 在 `tools/e2e/exam-walk.mjs` 里。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { looseOf, paperName, pilesOf, questionName, questionNo } from '../../src/model/book/exam.js'
import type { CourseExam, FoundPaper } from '../../src/model/book/exam.js'
import { leftOver, moved, sorted, sortIssues } from '../../src/model/book/sort.js'
import { inkBoxesOfPng, inkPagesOf } from '../../src/host/book/ink-boxes.js'
import { pngFile } from '../../src/host/book/png.js'
import { headerBottoms, splitExam } from '../../src/model/book/split.js'
import type { BookPage } from '../../src/model/book/types.js'
import { P2022, P2023, TOPICS } from './papers.js'
import { line, PAGES, sheet } from './shelf.js'

const rows = (...list: string[]): BookPage => sheet(...list.map((text, i) => line(0.05 + i * 0.04, text)))
const nos = (pages: readonly BookPage[], name = '期末试卷.pdf'): string[][] => splitExam([...pages], name)!.papers.map(({ questions }) => questions.map(({ no }) => no))
const exam = (): CourseExam => {
  const papers = [splitExam(P2022, '热学 2022 期末.pdf')!, splitExam(P2023, '热学 2023 期末.pdf')!].map(({ papers: [paper] }) => paper as FoundPaper)
  return {
    files: [],
    papers: papers.map(({ from, to, questions }, i) => ({ key: 'ab'[i]!, book: `b000000000${i}`, name: `热学 202${i + 2} 期末`, from, to, questions: questions.map((one, n) => ({ id: `${'ab'[i]}${n + 1}`, ...one })) })),
  }
}

describe('认题', () => {
  it('一道题一块，记得在第几张、几分；大题的标题和选项不算题', () => {
    const [paper] = splitExam(P2022, '热学 2022 期末.pdf')!.papers
    expect(paper!.questions.map(({ no, marks }) => [no, marks])).toEqual([['1', 5], ['2', 5], ['3', 5], ['4', 12], ['5', 8]])
    expect(paper!.questions.map(({ at }) => at[0])).toEqual([1, 1, 1, 2, 2])
    expect(paper!.questions[0]!.start).toContain('一杯咖啡')
    expect(paper!.questions[0]!.start).not.toContain('铁勺')
  })

  it('剪的那一块：从自己的题号到下一题之前，不带上别的题', () => {
    const [first, second, third] = splitExam(P2022, '试卷.pdf')!.papers[0]!.questions
    const [own] = first!.cuts
    expect(own!.y).toBeLessThanOrEqual(0.2)
    expect(own!.y + own!.h).toBeLessThanOrEqual(second!.cuts[0]!.y + 0.001)
    // 一页最后一题下面可能有图，量到哪为止由画出来的图说了算
    expect(third!.cuts[0]!.low).toBeGreaterThan(0.5)
  })

  it('每个大题重新编号：题号前面带上是第几大题', () => {
    expect(nos([rows('期末考试试卷', '一、选择题（每题 5 分）', '1．第一问说的是什么？', '2．第二问说的是什么？', '二、简答题（每题 10 分）', '1．说说为什么会这样。', '2．说说后来怎么样了。')])[0]).toEqual(['一、1', '一、2', '二、1', '二、2'])
  })

  it('整个大题就是一道题的，也算一道', () => {
    const [list] = nos([rows('期末考试试卷', '一、（15 分）一杯水从 80 ℃ 凉到 50 ℃，说说它怎么变。', '房间是 20 ℃。', '二、（20 分）画出温度变化的曲线。', '横着是时间，竖着是温度。', '三、（15 分）说说半透膜两边的水往哪边走。')])
    expect(list).toEqual(['一', '二', '三'])
  })

  it('英文卷子', () => {
    expect(nos([rows('Final Examination', 'Time allowed: 2 hours', 'Question 1 (10 marks)', 'Why does coffee cool fast at first?', 'Question 2 (15 marks)', 'Explain what a membrane does.')], 'physics final exam.pdf')[0]).toEqual(['1', '2'])
  })

  it('后面附的参考答案不当成题', () => {
    expect(nos([P2023[0]!, rows('参考答案', '1．等五分钟再加更热。', '2．铁传热快。', '3．水往浓的那边走。')])[0]).toHaveLength(3)
  })

  it('课本不当成卷子；没认出题号就是一道都没有，不乱编', () => {
    expect(splitExam(PAGES, '热学小课本.pdf')!.likely).toBe(false)
    expect(splitExam(P2022, '热学 2022 期末.pdf')!.likely).toBe(true)
    expect(nos([rows('随便写的一页', '今天天气不错，我们去散步。', '路上看见一只猫。')]).flat()).toEqual([])
  })

  it('导师指出漏了一题：从那一行切开，别的题不动', () => {
    const own = splitExam(P2022, '试卷.pdf', [[2, 2]])!.papers[0]!.questions
    expect(own).toHaveLength(6)
    expect(own.find(({ at }) => at.join() === '2,2')!.start).toContain('写在下面')
  })

  it('顶部同行页眉整行消除，少行双栏页仍拆栏，断档后带分值小题不丢', () => {
    const header = (dept: string, pageNo: number): BookPage['lines'] => [
      { y: 0.091, h: 0.022, runs: [[0.06, 0.25, dept]] },
      { y: 0.091, h: 0.022, runs: [[0.51, 0.08, '学号']] },
      { y: 0.091, h: 0.022, runs: [[0.81, 0.12, `共 3 页 第 ${pageNo} 页`]] },
    ]
    const p1: BookPage = {
      w: 842, h: 595,
      lines: [
        ...header('示例学部', 1),
        { y: 0.15, h: 0.02, runs: [[0.06, 0.22, '一、Basic Problems（10 分）']] },
        { y: 0.20, h: 0.02, runs: [[0.08, 0.35, '1. (5 分) First question line']] },
        { y: 0.26, h: 0.02, runs: [[0.08, 0.35, 'More text in left column']] },
        { y: 0.32, h: 0.02, runs: [[0.08, 0.35, 'Third line in left column']] },
        { y: 0.38, h: 0.02, runs: [[0.08, 0.35, 'Fourth line in left column']] },
        { y: 0.15, h: 0.02, runs: [[0.53, 0.35, '2. (5 分) Second question in right column']] },
        { y: 0.22, h: 0.02, runs: [[0.54, 0.08, 'a -> b']] },
      ],
    }
    const p2: BookPage = {
      w: 842, h: 595,
      lines: [
        ...header('另一学院', 2),
        { y: 0.15, h: 0.02, runs: [[0.08, 0.30, '3. (10 分) Left diagram question']] },
        { y: 0.15, h: 0.02, runs: [[0.52, 0.30, '4. (10 分) Right diagram question']] },
      ],
    }
    const p3: BookPage = {
      w: 842, h: 595,
      lines: [
        ...header('另一学院', 3),
        { y: 0.15, h: 0.02, runs: [[0.06, 0.25, '二、证明（10 分）']] },
        { y: 0.20, h: 0.02, runs: [[0.08, 0.35, '6. (10 分) Marked question after gap']] },
      ],
    }
    const pages = [p1, p2, p3]
    expect(headerBottoms(pages)[0]).toBeGreaterThan(0.11)
    const [paper] = splitExam(pages, '2026 期末试卷.pdf').papers
    expect(paper!.questions.map(({ no, at }) => [no, at[0]])).toEqual([['1', 1], ['2', 1], ['3', 2], ['4', 2], ['6', 3]])
    expect(paper!.questions[1]!.cuts[0]!.x).toBeGreaterThan(0.5)
  })

  it('正文中的 example 与数字串不误拆新卷，后文小列表不切断主链', () => {
    const page1 = rows(
      '1. First problem statement',
      '2. Second problem statement',
      '3. Third problem statement',
      '4. Fourth problem statement',
      '5. Fifth problem statement',
      '6. Sixth problem statement',
    )
    const page2 = rows(
      'For example, on input 2212011, it outputs 10.',
      '1. first field of definition',
      '2. second field of definition',
      '3. third field of definition',
      '4. fourth field of definition',
      '5. fifth field of definition',
      '7. Seventh problem statement',
      '8. Eighth problem statement',
    )
    const res = splitExam([page1, page2], 'homework.pdf')
    expect(res.papers).toHaveLength(1)
    expect(res.papers[0]!.questions.map(({ no }) => no)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
  })

  it('inkBoxesOfPng 提取非白图块并忽略贯穿外框；inkPages 合并本栏配图与跨页顶部截图', () => {
    const w = 200
    const h = 200
    const data = new Uint8Array(w * h).fill(255)
    // 细外框（将被过滤）
    for (let x = 10; x < 190; x += 1) { data[10 * w + x] = 0; data[190 * w + x] = 0 }
    for (let y = 10; y < 190; y += 1) { data[y * w + 10] = 0; data[y * w + 190] = 0 }
    // 一块配图矩形
    for (let y = 60; y < 120; y += 1) for (let x = 40; x < 140; x += 1) data[y * w + x] = 0
    const boxes = inkBoxesOfPng(pngFile(w, h, 1, data))
    expect(boxes.length).toBe(1)
    expect(boxes[0]![1]).toBeGreaterThanOrEqual(0.29)
    expect(boxes[0]![3]).toBeLessThanOrEqual(0.62)

    const p1 = sheet(
      { y: 0.10, h: 0.025, runs: [[0.10, 0.40, '1. Question with diagram below']] },
      { y: 0.70, h: 0.025, runs: [[0.10, 0.40, '2. Question whose image spills']] },
    )
    const p2 = sheet(
      { y: 0.65, h: 0.025, runs: [[0.10, 0.40, '3. Next question after spilled image']] },
    )
    const [paper] = splitExam([p1, p2], '题目.pdf', [], [[[0.10, 0.15, 0.80, 0.50]], [[0.15, 0.05, 0.85, 0.55]]]).papers
    // 配图圈了进来，右边和下边都让到图的边上
    expect(paper!.questions[0]!.cuts).toHaveLength(1)
    expect(paper!.questions[0]!.cuts[0]).toMatchObject({ page: 1, x: 0.085, y: 0.096, w: 0.715, h: 0.404 })
    expect(paper!.questions[1]!.cuts.at(-1)).toEqual({ page: 2, x: 0.15, y: 0.05, w: 0.7, h: 0.5 })
  })

  it('答案印在题下面的，剪到答案前面；没有整页的图，剪的和以前一样', () => {
    const texts: readonly (readonly [number, string])[] = [[0.12, '1. 求函数的导数'], [0.16, 'f(x) = x^2 + 3x'], [0.34, '【答案】2x+3'], [0.38, '由求导法则得到'], [0.5, '2. 求下面的积分'], [0.54, '从 0 到 1'], [0.6, '【答案】1/2']]
    const page = sheet(...texts.map(([y, text]) => ({ y, h: 0.02, runs: [[0.1, 0.5, text]] as [number, number, string][] })))
    // 每行字都有墨迹，第 1 题的题目和答案之间还有一张图
    const ink = [[...texts.map(([y]) => [0.1, y, 0.6, y + 0.02] as const), [0.2, 0.2, 0.7, 0.32] as const]]
    const [plain, drawn] = [undefined, ink].map((pages) => splitExam([page], '2024 期末试卷.pdf', [], pages).papers[0]!.questions.map(({ cuts }) => cuts))
    expect(plain!.map(([cut]) => cut!.y + cut!.h)).toEqual([expect.closeTo(0.185), expect.closeTo(0.565)])
    // 图进来了，答案没有
    expect(drawn!.map(([cut]) => cut!.y + cut!.h)).toEqual([expect.closeTo(0.32), expect.closeTo(0.565)])
    expect(drawn![0]).toHaveLength(1)
    // 一页图都没画过，和不给一样
    expect(splitExam([page], '2024 期末试卷.pdf', [], [[]]).papers).toEqual(splitExam([page], '2024 期末试卷.pdf').papers)
  })

  it('每页最上面都印着的校徽，不算上一题的', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ink-'))
    try {
      const drawn = (blocks: readonly (readonly [number, number, number, number])[]): Buffer => {
        const data = new Uint8Array(200 * 200).fill(255)
        for (const [x0, y0, x1, y1] of blocks) for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) data[y * 200 + x] = 0
        return pngFile(200, 200, 1, data)
      }
      const badge = [20, 6, 40, 14] as const
      await writeFile(join(dir, 'p1.png'), drawn([badge, [20, 40, 120, 60]]))
      await writeFile(join(dir, 'p2.png'), drawn([badge, [30, 30, 90, 50]]))
      const pages = [sheet({ y: 0.1, h: 0.02, runs: [[0.1, 0.4, '1. 第一题']] }), sheet({ y: 0.5, h: 0.02, runs: [[0.1, 0.4, '2. 第二题']] })]
      const ink = await inkPagesOf(dir, pages)
      expect(ink!.map(({ length }) => length)).toEqual([1, 1])
      const [first] = splitExam(pages, '题目.pdf', [], ink).papers[0]!.questions
      expect(first!.cuts.map(({ page }) => page)).toEqual([1, 2])
      expect(first!.cuts[1]!.y).toBeGreaterThan(0.13)
      expect(await inkPagesOf(join(dir, 'none'), pages)).toBeUndefined()
    } finally { await rm(dir, { recursive: true, force: true }) }
  })

  it('墨迹块与下一行字粘连时截断到其上方，不整块丢弃；窄题不拉成整栏宽', () => {
    const p1 = sheet(
      { y: 0.12, h: 0.02, runs: [[0.10, 0.25, '1. Short narrow question']] },
      { y: 0.30, h: 0.02, runs: [[0.10, 0.70, '2. Wide question occupying the full column width']] },
      { y: 0.55, h: 0.02, runs: [[0.10, 0.40, '3. Question whose diagram merges down']] },
      { y: 0.80, h: 0.02, runs: [[0.10, 0.40, '4. Question spilling across pages']] },
    )
    const p2 = sheet(
      { y: 0.60, h: 0.02, runs: [[0.10, 0.40, '5. Next question below spilled image']] },
    )
    const ink = [
      [
        [0.10, 0.12, 0.35, 0.14],
        [0.10, 0.30, 0.80, 0.32],
        [0.10, 0.58, 0.78, 0.83],
      ],
      [
        [0.12, 0.04, 0.84, 0.63],
      ],
    ] as const
    const [q1, , q3, q4] = splitExam([p1, p2], '2025 期末试卷.pdf', [], ink).papers[0]!.questions
    // q1 窄题按自身宽度收紧，不跟 q2 拉到 0.80
    expect(q1!.cuts[0]!.x + q1!.cuts[0]!.w).toBeLessThan(0.45)
    // q3 同页墨迹与 q4 标题粘连，截断到 q4 上方（0.80 - 0.004）
    expect(q3!.cuts[0]!.y + q3!.cuts[0]!.h).toBeCloseTo(0.796, 3)
    // q4 跨页墨迹与 p2 首行粘连，截断到 0.60 - 0.008 = 0.592，而非整块丢弃
    expect(q4!.cuts).toHaveLength(2)
    expect(q4!.cuts[1]).toMatchObject({ page: 2, x: 0.12, y: 0.04, w: 0.72, h: 0.552 })
  })

  it('双栏页忽略横跨中缝的粘连墨迹块，不拉宽侵占邻栏', () => {
    const p1: BookPage = {
      w: 842, h: 595,
      lines: [
        { y: 0.15, h: 0.02, runs: [[0.06, 0.35, '1. (5 分) Left column question one']] },
        { y: 0.25, h: 0.02, runs: [[0.06, 0.35, 'Extra line in left column one']] },
        { y: 0.35, h: 0.02, runs: [[0.06, 0.35, '2. (5 分) Left column question two']] },
        { y: 0.45, h: 0.02, runs: [[0.06, 0.35, 'Extra line in left column two']] },
        { y: 0.15, h: 0.02, runs: [[0.54, 0.35, '3. (5 分) Right column question three']] },
        { y: 0.25, h: 0.02, runs: [[0.54, 0.35, 'Extra line in right column three']] },
        { y: 0.35, h: 0.02, runs: [[0.54, 0.35, '4. (5 分) Right column question four']] },
        { y: 0.45, h: 0.02, runs: [[0.54, 0.35, 'Extra line in right column four']] },
      ],
    }
    const fused = [[0.05, 0.20, 0.94, 0.50]] as const
    const [q1, , q3] = splitExam([p1], '2025 期末试卷.pdf', [], [fused]).papers[0]!.questions
    expect(q1!.cuts[0]!.x + q1!.cuts[0]!.w).toBeLessThan(0.5)
    expect(q3!.cuts[0]!.x).toBeGreaterThan(0.5)
  })

  it('下一页第一题外面有框时，框边不算上一题的配图', () => {
    const p1 = sheet(
      { y: 0.12, h: 0.02, runs: [[0.10, 0.60, '1. Question one is here with text']] },
      { y: 0.40, h: 0.02, runs: [[0.10, 0.60, '2. Question two is here with text']] },
      { y: 0.80, h: 0.02, runs: [[0.10, 0.60, '3. Question three at the bottom']] },
    )
    const p2 = sheet(
      { y: 0.12, h: 0.02, runs: [[0.10, 0.60, '4. Question four inside a frame']] },
      { y: 0.50, h: 0.02, runs: [[0.10, 0.60, '5. Question five after the frame']] },
    )
    const ink = [[[0.10, 0.12, 0.70, 0.14]], [[0.08, 0.09, 0.92, 0.45]]] as const
    expect(splitExam([p1, p2], '2025 期末试卷.pdf', [], ink).papers[0]!.questions[2]!.cuts).toHaveLength(1)
  })

  it('双栏里图和邻栏粘成一块时，左边的窄题留着整栏宽，不把字右边的图切掉', () => {
    const p1: BookPage = {
      w: 842, h: 595,
      lines: [
        { y: 0.15, h: 0.02, runs: [[0.06, 0.14, '1. (5 分) Left one']] },
        { y: 0.25, h: 0.02, runs: [[0.06, 0.14, 'short extra line']] },
        { y: 0.45, h: 0.02, runs: [[0.06, 0.35, '2. (5 分) Left column question two']] },
        { y: 0.55, h: 0.02, runs: [[0.06, 0.35, 'Extra line in left column two']] },
        { y: 0.15, h: 0.02, runs: [[0.54, 0.35, '3. (5 分) Right column question three']] },
        { y: 0.25, h: 0.02, runs: [[0.54, 0.35, 'Extra line in right column three']] },
        { y: 0.45, h: 0.02, runs: [[0.54, 0.35, '4. (5 分) Right column question four']] },
        { y: 0.55, h: 0.02, runs: [[0.54, 0.35, 'Extra line in right column four']] },
      ],
    }
    const [q1] = splitExam([p1], '2025 期末试卷.pdf', [], [[[0.25, 0.17, 0.94, 0.40]]]).papers[0]!.questions
    expect(q1!.cuts[0]!.x + q1!.cuts[0]!.w).toBeGreaterThan(0.4)
    expect(q1!.cuts[0]!.x + q1!.cuts[0]!.w).toBeLessThan(0.5)
  })
})

describe('数次数', () => {
  it('考得多的在前面；几道题、几张卷子、几分，都是数出来的', () => {
    const own = { ...exam(), topics: [...TOPICS].reverse().map((topic, i) => ({ id: `t${i + 1}`, ...topic })) }
    expect(pilesOf(own).map(({ topic, times, papers, marks }) => [topic.name, times, papers.join(''), marks])).toEqual([['热怎么跑', 3, 'ab', 23], ['变凉有多快', 3, 'ab', 27], ['水往哪边走', 2, 'ab', 15]])
    expect(looseOf(own)).toEqual([])
  })

  it('漏了的、编错的、一题放三摞的、分得太碎的，都说清楚是哪几题', () => {
    const say = (topics: { name: string; questions: string[] }[], aside?: string[]): string => sortIssues(exam(), { topics, ...(aside ? { aside } : {}) }).join('\n')
    expect(say(TOPICS)).toBe('')
    expect(say(TOPICS.slice(0, 2))).toContain('not sorted yet: a3, b3')
    expect(say([...TOPICS, { name: '别的', questions: ['a99'] }])).toContain('no such questions: a99')
    expect(say(TOPICS.map((one) => ({ ...one, questions: [...new Set([...one.questions, 'a1'])] })))).toContain('one or two topics it really tests: a1')
    expect(say(exam().papers.flatMap(({ questions }) => questions).map(({ id }) => ({ name: id, questions: [id] })))).toContain('too fine')
    expect(say([{ name: '全部', questions: ['a1', 'a2'] }], ['a3', 'a4', 'a5', 'b1', 'b2', 'b3'])).toContain('by mistake')
  })

  it('实在分不好：对得上的放好，漏下的留在外面，不替导师编', () => {
    const done = sorted(exam(), { topics: [{ name: '变凉', questions: ['a1', 'a1', 'zz9'] }], aside: ['a2'] })
    expect(done.topics).toEqual([{ id: 't1', name: '变凉', questions: ['a1'] }])
    expect(leftOver(done)).toEqual(['a3', 'a4', 'a5', 'b1', 'b2', 'b3'])
  })

  it('学习者换一摞，次数跟着变；说不是题的，拿出去', () => {
    const own = sorted(exam(), { topics: TOPICS })
    const next = moved(own, 'a5', 't2', 't1')!
    expect(pilesOf(next).map(({ topic: { id }, times }) => [id, times])).toEqual([['t1', 4], ['t2', 2], ['t3', 2]])
    const out = moved(next, 'a5', 't1', undefined)!
    expect(out.aside).toEqual(['a5'])
    expect(pilesOf(out)[0]!.times).toBe(3)
    expect(moved(out, 'a5', undefined, 't2')!.aside).toEqual([])
    expect(moved(own, 'zz1', undefined, 't1')).toBeUndefined()
    expect(moved(own, 'a1', 't1', 't9')).toBeUndefined()
  })
})

describe('怎么叫', () => {
  it('每张年份都不一样就说年份；题号照卷子上印的说', () => {
    expect(questionName(exam(), 'b2')).toBe('2023 年第 2 题')
    expect(questionName(exam(), 'b2', 'en')).toBe('2023 Q2')
    const { papers } = exam()
    expect(paperName({ papers: papers.map((one) => ({ ...one, name: '模拟卷' })) }, { key: 'a', name: '模拟卷' })).toBe('模拟卷')
    expect([questionNo('a3', '二、3'), questionNo('a3', '三'), questionNo('a3', ''), questionNo('a3', 'B 2'), questionNo('a3', 'B 2', 'en')]).toEqual(['第二大题第 3 题', '第三大题', '第 3 题', '第 B 大题第 2 题', 'B, Q2'])
  })
})
