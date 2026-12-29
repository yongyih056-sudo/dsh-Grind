/** 一本书读出来以后的那些规则：一行行字怎么拼、目录怎么认、印的页码差几张、一句话在哪、勾了算哪几页。 */
import { describe, expect, it } from 'vitest'

import { captionOf, charsOf, findChars, findOnPage, overFigure, pageText, spotsFrom } from '../../src/model/book/find.js'
import { linesOf } from '../../src/model/book/lines.js'
import type { Piece } from '../../src/model/book/lines.js'
import { blankOf, chaptersOf, shiftOf } from '../../src/model/book/outline.js'
import { allLeaves, branchesOf, onlyChapter, picksOf, tickedOf, toggled } from '../../src/model/book/pick.js'
import { BOOK_ID, countPages, mergeSpans, pageName, shortName, within } from '../../src/model/book/types.js'
import { line, MARKS, PAGES, sheet } from './shelf.js'

const own = chaptersOf(PAGES, MARKS, 'pdf', 2)
const book = { chapters: own }

describe('把一截截字拼成行', () => {
  const piece = (text: string, x: number, base: number, w = Array.from(text).length * 10, size = 10): Piece => ({ text, x, base, w, size })
  it.each(['34', '.34'])('从 PDF 拼行保留数字列的间隔（12 和 %s）', (right) => {
    const lines = linesOf([piece('12', 60, 100, 12, 12), piece(right, 90, 100, 12, 12)], 600, 800)
    expect(findOnPage({ lines }, '12' + right)).toBeNull()
    expect(findOnPage({ lines }, '12 ' + right)).toHaveLength(2)
    expect(findOnPage({ lines }, right)![0]?.x).toBeCloseTo(0.15)
    const close = linesOf([piece('12', 60, 100, 12, 12), piece(right, 72, 100, 12, 12)], 600, 800)
    expect(findOnPage({ lines: close }, '12' + right)).toHaveLength(1)
  })

  it('挨着的拼成一行，隔得远的当成另一栏；连字换成平常的字', () => {
    const lines = linesOf([piece('温度', 50, 100), piece('和热', 70, 100), piece('5', 400, 100), piece('ﬁre', 50, 130)], 500, 700)
    expect(pageText({ lines }).split('\n').sort()).toEqual(['5', 'fire', '温度和热'].sort())
  })
})

describe('LaTeX 排的不等号', () => {
  const piece = (text: string, x: number, w: number): Piece => ({ text, x, base: 100, w, size: 10 })
  it.each([
    ['斜杠和等号分两截', [piece('gNg', 50, 20), piece('\u0338', 73, 0), piece('= N', 73, 20)]],
    ['中间夹着空格', [piece('gNg', 50, 20), piece(' ', 70, 3), piece('\u0338', 73, 0), piece(' ', 73, 0), piece('= N', 73, 20)]],
    ['字体没说斜杠是什么字，读成没有宽度的 6', [piece('gNg', 50, 20), piece(' ', 70, 3), piece('6', 73, 0), piece('= N', 73, 20)]],
    ['连在一截里', [piece('gNg \u0338= N', 50, 43)]],
  ])('%s，都读成 ≠', (_, pieces) => { expect(pageText({ lines: linesOf(pieces, 600, 800) }).replace(/ /g, '')).toBe('gNg≠N') })
  it('真的 6 不动', () => { expect(pageText({ lines: linesOf([piece('a', 50, 5), piece('6', 60, 5), piece('= b', 66, 15)], 600, 800) }).replace(/ /g, '')).toBe('a6=b') })
})

describe('认目录和页码', () => {
  const titles = (list: readonly { title: string; from: number; to: number }[]) => list.map(({ title, from, to }) => `${title}|${from}-${to}`)

  it('有书签用书签；每一章到下一章前一张为止', () => {
    expect(titles(own).slice(0, 4)).toEqual(['第一章 温度和热|3-6', '1.1 温度是什么|3-4', '1.2 热怎么跑|5-6', '第二章 冷却|7-10'])
    expect(own.at(-1)).toMatchObject({ from: 13, to: 14, level: 2 })
  })

  it('没有书签：照书自己的目录页来；目录页和封面不当成一章', () => {
    expect(titles(chaptersOf(PAGES, [], 'pdf', 2))).toEqual(titles(own))
    expect(titles(chaptersOf(PAGES, [{ title: '热学小课本', page: 1, level: 1 }, ...MARKS], 'pdf', 2))).toEqual(titles(own))
  })

  it('连目录页都没有：照正文里大一号的章名认；正文里顺口提到「第三章」不算', () => {
    const plain = PAGES.filter((_, i) => i !== 1).map((page, i) => (i === 3 ? { ...page, lines: [...page.lines, line(0.6, '第三章会再讲到它，这里先不管，往下看就好了。')] } : page))
    expect(chaptersOf(plain, [], 'pdf').filter(({ level }) => level === 1).map(({ title }) => title)).toEqual(['第一章 温度和热', '第二章 冷却', '第三章 渗透'])
  })

  it('幻灯片：每张最大的那行是题目，连着几张同一个题目算一段；什么都认不出就没有目录', () => {
    const slide = (title: string) => sheet(line(0.1, title, 0.08), line(0.4, '一条说明', 0.03))
    expect(titles(chaptersOf([slide('渗透'), slide('渗透'), slide('红细胞')], [], 'slides'))).toEqual(['渗透|1-2', '红细胞|3-3'])
    expect(chaptersOf([sheet(line(0.3, '一段没有标题的话，说到哪算哪。')), sheet(line(0.3, '接着说，还是没有标题。'))], [], 'pdf')).toEqual([])
  })

  it('印的页码：大多数页都差同一个数才信；说页码时用学习者翻得到的那个数', () => {
    expect(shiftOf(PAGES)).toBe(2)
    expect(shiftOf([sheet(line(0.95, '3')), sheet(line(0.95, '9')), sheet(line(0.95, '1'))])).toBeUndefined()
    const at = { kind: 'pdf', shift: 2 } as const
    expect([pageName(at, 7), pageName(at, 7, 10), pageName(at, 1), pageName({ kind: 'slides' }, 4), pageName(at, 7, 8, 'en')]).toEqual(['第 5 页', '第 5–8 页', 'PDF 第 1 页', '第 4 张', 'p. 5–6'])
  })

  it('没有几个能读的字的页，记下来；认不出的符号不算字', () => {
    expect(blankOf([sheet(), sheet(line(0.2, '\ue000\ue001\ue002\ue003\ue004\ue005\ue006\ue007')), sheet(line(0.2, '这里有一整句能读的话。'))])).toEqual([1, 2])
  })
})

describe('一句话写在哪', () => {
  const page = PAGES[6]!
  it('表格两列不能拼成一个数，照抄两列可以圈，原来的字序不变', () => {
    const cells = sheet({ y: 0.2, h: 0.02, runs: [[0.1, 0.08, '12'], [0.25, 0.08, '３４']] })
    expect(pageText(cells)).toBe('12   ３４')
    expect(findOnPage(cells, '1234')).toBeNull()
    expect(findOnPage(cells, '２３')).toBeNull()
    expect(findOnPage(cells, '12 34')).toHaveLength(2)
    expect(spotsFrom(findChars(cells, '３４')!)).toEqual(['p0:2-3'])
    expect(findChars(sheet(...cells.lines, line(0.3, '1234')), '1234')?.[0]?.line).toBe(1)
    const apart = sheet({ y: 0.2, h: 0.02, runs: [[0.1, 0.08, '12']] }, { y: 0.2, h: 0.02, runs: [[0.5, 0.08, '34']] })
    expect(findOnPage(apart, '1234')).toBeNull()
    expect(findOnPage(apart, '12\n34')).toHaveLength(2)
  })

  it('图表标题也留列缝，紧挨的编号和跨行的中文仍能找回', () => {
    const title = sheet({ y: 0.2, h: 0.02, runs: [[0.1, 0.08, '表 1'], [0.18, 0.02, '2'], [0.3, 0.1, '34 例']] }, line(0.24, '的结果'))
    const caption = captionOf(title, { x: 0.1, y: 0.23, w: 0.4, h: 0.1 })
    expect(caption).toBe('表 12   34 例')
    expect(findOnPage(title, '表１２ 34例的结果')).toHaveLength(3)
    expect(findOnPage(title, '表1234')).toBeNull()
    expect(spotsFrom(findChars(sheet(line(0.1, '𠮷的编号12')), '12')!)).toEqual(['p0:4-5'])
  })

  it('空格、全角半角的标点不计较；跨行的给两个框；书上没有就是没有', () => {
    expect(findOnPage(page, '差得最多, 所以凉得最快.')).toHaveLength(1)
    expect(findOnPage(page, '凉得最快。差得越少')).toHaveLength(2)
    expect(findOnPage(page, '温度差最大')).toBeNull()
    expect(findOnPage(page, '  ')).toBeNull()
  })

  it('编号是第几行的第几个字，连着的合成一段', () => {
    const chars = page.lines.flatMap(charsOf).filter(({ line: at }) => at === 2)
    expect(spotsFrom(chars.slice(3, 8))).toEqual(['p2:3-7'])
  })

  it('圈了一块图：标题挨着就说得出是哪张图；离得远的、在旁边那一栏的不算', () => {
    expect(captionOf(page, { x: 0.2, y: 0.28, w: 0.6, h: 0.12 })).toBe('图 2-1 一杯咖啡的温度')
    expect(captionOf(page, { x: 0.2, y: 0.6, w: 0.6, h: 0.2 })).toBeUndefined()
    expect(captionOf(page, { x: 0.8, y: 0.28, w: 0.15, h: 0.12 })).toBeUndefined()
    expect([overFigure('图 2-1 一杯咖啡的温度'), overFigure('Figure 3. Cooling'), overFigure('图里画的是'), overFigure('表 3-1 三种盐水')]).toEqual([true, true, false, false])
  })
})

describe('勾目录', () => {
  it('勾一章就是勾它下面的几节，再点一下全去掉；只勾一节，章上显示勾了一部分', () => {
    const two = own.findIndex(({ title }) => title.startsWith('第二章'))
    const ticked = toggled(own, [], two)
    expect(picksOf(book, ticked)).toEqual([[7, 10]])
    expect(toggled(own, ticked, two)).toEqual([])
    const one = toggled(own, [], two + 2)
    expect(picksOf(book, one)).toEqual([[9, 10]])
    expect(tickedOf(branchesOf(own)[1]!, new Set(one))).toBe('some')
    expect([onlyChapter(book, ticked), onlyChapter(book, one), onlyChapter(book, allLeaves(own))]).toEqual(['第二章 冷却', '2.2 牛顿冷却定律', undefined])
  })

  it('挨着的几段并成一段，数页数不重复；名字去掉后缀，太长截短', () => {
    expect(mergeSpans([[9, 10], [3, 6], [7, 8], [20, 21]])).toEqual([[3, 10], [20, 21]])
    expect(countPages([[3, 6], [5, 8]])).toBe(6)
    expect([within([[3, 6], [7, 9]], 5, 8), within([[3, 6]], 6, 7)]).toEqual([true, false])
    expect([shortName('高等数学.PDF'), shortName('一'.repeat(40)).length]).toEqual(['高等数学', 24])
  })

  it('书的编号只认自己算出来的那种，路径混不进来', () => {
    expect([BOOK_ID.test('b0123456789'), BOOK_ID.test('../..'), BOOK_ID.test('b0123456789/..'), BOOK_ID.test('other.txt')]).toEqual([true, false, false, false])
  })
})
