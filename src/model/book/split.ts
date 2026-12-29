/**
 * 照着题号，把卷子切成一道道题。全是纯函数，只在宿主端用。
 *
 * - 题号要按顺序来：12 后面找 13。材料里自己列的 1、2、3 不会当成新的一题。
 * - 每个大题重新从 1 编号的、一直往下编的、大题自己就是一题的，都认。
 * - 参考答案后面的不要；一份文件里装订着好几年的，按标题分开。
 * - 横着的卷子分左右几栏，先读完一栏再读下一栏。
 * - 照着图认、又对不准位置的那几页，不剪，整页摆出来。
 */
import type { Cut, FoundExam, FoundPaper, FoundQuestion } from './exam.js'
import { adrift } from './find.js'
import { lineText } from './types.js'
import type { BookPage, PageLine } from './types.js'

/** 比这厚的多半是课本，不去认题。 */
export const MOST_PAGES = 240

const SECTION = /^\s*([一二三四五六七八九十]{1,3})\s*[、.．]\s*(.*)$/
const PART = /^\s*((?:part|section)\s+[a-z\divx]{1,4})\b[\s.:：—-]*(.*)$/i
const VOLUME = /^\s*第\s*[ⅠⅡⅢI1-3一二三]{1,3}\s*(?:卷|部分)/
const STRONG = /^\s*(?:第\s*)?(\d{1,3})\s*(题\s*[.．、:：]?|[.．、])\s*(.*)$/
const ENGLISH = /^\s*(?:question|problem|q)\s*\.?\s*(\d{1,2})\b\s*[.:：)]?\s*(.*)$/i
const WEAK = /^\s*[（(]?\s*(\d{1,2})\s*[)）]\s*(.*)$/
/** 大题的名字只说了题型，题在下面。 */
const TYPES = /选择|填空|判断|名词解释|简答|计算|证明|论述|解答|应用|实验|阅读|问答|分析|作图|每\s*小?\s*题|choice|blank|true|short answer/i
const COUNTED = /选择|填空|判断|名词解释|choice|blank|true/i
const OWN_MARKS = /[（(]\s*(?:本\s*(?:小|大)?\s*题)?\s*(?:满分|共)?\s*(\d{1,3})\s*(?:分|points?|marks?|pts)\s*[)）]/i
const EACH = /每\s*(?:小)?\s*[题空]\s*(\d{1,2}(?:\.5)?)\s*分/
const NOTES = /^\s*(?:注意事项|考生须知|答题须知|考试须知|instructions)/i
const ANSWERS = /^\s*[【\[]?\s*(?:参考答案|试题答案|标准答案|参考解答|答案(?:与|及|和|、)?(?:解析|详解|评分)?|answer key|answers|solutions?)\s*[】\]]?/i
const ANSWER_TITLE = /参考答案|答案[与及和]|答案解析|评分标准/
/** 题下面就跟着答案的，切到答案前面为止。 */
const INLINE = /^\s*[【\[]?\s*(?:参考答案|答案|解析|详解|分析|answer)\s*(?:[】\]]|[:：])/i
const YEAR = /(?<!\d)(?:19|20)\d{2}(?!\d)/
const TITLE = /试卷|试题|真题|考试|模拟|期末|期中|卷\s*[（(]?[A-Za-z一二三]?[)）]?$|\b(?:exam|test|midterm|final)\b/i
const HEADER_TOP = 0.125
const HEADER_BOTTOM = 0.89
const HEADER_ROW = /(?:第\s*\d+\s*页\s*(?:[/／]|共)\s*\d*\s*页?|共\s*\d+\s*页\s*第\s*\d+\s*页|\bpage\s+\d+\s+of\s+\d+\b|准考证|学号.*姓名|姓名.*学号)/i
const FOOT = /^[\s\-—·]*(?:第\s*\d+\s*页|共\s*\d+\s*页|page\s*\d+|\d{1,3}\s*(?:[/／]\s*\d{1,3})?)[\s,，、\-—·]*(?:[（(]?共\s*\d+\s*页[)）]?|of\s*\d+)?[\s\-—·]*$/i

export type InkBox = readonly [x0: number, y0: number, x1: number, y1: number]

const NUMERALS = '一二三四五六七八九十'
/** 「十二」是 12。 */
const numeral = (text: string): number => { const at = text.indexOf('十'); return at < 0 ? NUMERALS.indexOf(text) + 1 : (at === 0 ? 1 : NUMERALS.indexOf(text[0]!) + 1) * 10 + (at === text.length - 1 ? 0 : NUMERALS.indexOf(text.at(-1)!) + 1) }

export interface Column { readonly from: number; readonly to: number }
export interface Row { readonly page: number; readonly line: number; readonly col: number; readonly box: Column; readonly x: number; readonly right: number; readonly y: number; readonly low: number; readonly text: string; readonly edge: boolean; /** 这一行、这一整页，不知道印在哪。 */ readonly loose: 'line' | 'page' | undefined }
type Plain = Omit<Row, 'col' | 'box' | 'edge'>

/** 这一页分几栏：中间有一条从上到下都没有字的缝，两边又都像正文。选项排成几列的不算。 */
function columnsOf(rows: readonly Plain[]): Column[] {
  const body = rows.filter(({ y }) => y > 0.05 && y < 0.95)
  const [left, right] = [Math.min(1, ...body.map(({ x }) => x)), Math.max(0, ...body.map((row) => row.right))]
  const whole = [{ from: Math.max(0, left - 0.015), to: Math.min(1, right + 0.015) }]
  // 少行双栏页（如仅左右两道带图大题）只要中缝干净且右侧有明确题号也拆栏
  if (body.length < 2) return whole
  const allowed = body.length < 10 ? 0 : Math.max(1, body.length * 0.05)
  const [lo, hi] = body.length < 10 ? [38, 62] : [25, 75]
  const gaps: Column[] = []
  for (let bin = lo; bin <= hi; bin += 1) {
    const at = bin / 100
    if (body.filter(({ x, right: end }) => x < at && end > at).length > allowed) continue
    const last = gaps.at(-1)
    if (last && at - last.to < 0.015) gaps[gaps.length - 1] = { from: last.from, to: at }
    else gaps.push({ from: at, to: at })
  }
  if (gaps.length === 0) return whole
  const tryEdges = (picked: readonly Column[]): Column[] | undefined => {
    const edges = [0, ...picked.map(({ from, to }) => (from + to) / 2), 1]
    const inside = (i: number): Plain[] => body.filter((row) => (row.x + row.right) / 2 >= edges[i]! && (row.x + row.right) / 2 < edges[i + 1]!)
    const real = edges.slice(0, -1).every((_, i) => {
      const own = inside(i)
      const options = own.filter(({ text }) => /^\s*[A-DＡ-Ｄ]\s*[.．、)）]/.test(text)).length
      const heads = own.filter(({ text }) => STRONG.test(text) || SECTION.test(text) || ENGLISH.test(text)).length
      const enough = own.length >= 4 || (body.length < 10 && own.length >= 1 && (i === 0 || heads > 0))
      return enough && (heads > 0 || options < own.length * 0.4) && (i === 0 || heads > 0 || own.reduce((sum, { text }) => sum + text.length, 0) > own.length * 10)
    })
    return real ? edges.slice(0, -1).map((_, i) => { const own = inside(i); return { from: Math.max(edges[i]!, Math.min(...own.map(({ x }) => x)) - 0.012), to: Math.min(edges[i + 1]!, Math.max(...own.map((row) => row.right)) + 0.012) } }) : undefined
  }
  const dist = ({ from, to }: Column): number => Math.abs((from + to) / 2 - 0.5)
  const candidates = [gaps, ...[...gaps].sort((a, b) => dist(a) - dist(b)).map((gap) => [gap])]
  return candidates.map(tryEdges).find(Boolean) ?? whole
}

/** 别的页都从这里分成两栏，这一页的题目和摘要横跨过去，没分出来：照同一条缝分。大半的行都横跨着的不分。 */
function splitAt(rows: readonly Plain[], seam: number): Column[] | undefined {
  const [left, right] = [rows.filter((row) => row.right <= seam + 0.01), rows.filter(({ x }) => x >= seam - 0.01)]
  if (left.length < 4 || right.length < 4 || rows.length - left.length - right.length > rows.length * 0.4) return undefined
  return [left, right].map((own) => ({ from: Math.max(0, Math.min(...own.map(({ x }) => x)) - 0.012), to: Math.min(1, Math.max(...own.map((row) => row.right)) + 0.012) }))
}

/** 每页都印着的一行：页眉、页脚。同一水平基线命中页眉特征时整行一并过滤，不依赖校名或学院词。 */
function runningOf(pages: readonly (readonly Plain[])[]): (row: Plain) => boolean {
  const key = ({ text, y }: Plain): string => `${y < 0.5 ? 'top' : 'end'}:${text.replace(/[\d\s]+/g, '')}`
  const seen = new Map<string, Set<number>>()
  pages.forEach((rows, i) => { for (const row of rows) if (row.y < HEADER_TOP || row.low > HEADER_BOTTOM) seen.set(key(row), (seen.get(key(row)) ?? new Set()).add(i)) })
  const repeated = (row: Plain): boolean => (row.y < HEADER_TOP || row.low > HEADER_BOTTOM)
    && ((FOOT.test(row.text) && row.text.trim() !== '') || (seen.get(key(row))?.size ?? 0) >= Math.max(3, pages.length * 0.5))
  const explicit = (row: Plain): boolean => (row.y < HEADER_TOP || row.low > HEADER_BOTTOM) && HEADER_ROW.test(row.text)
  const bands = pages.map((rows) => rows.filter(explicit).map(({ y }) => y))
  return (row) => repeated(row) || explicit(row) || ((row.y < HEADER_TOP || row.low > HEADER_BOTTOM) && (bands[row.page - 1] ?? []).some((y) => Math.abs(row.y - y) < 0.015))
}

/** 每一页的页眉到哪为止，没有就是 0。量墨迹时从它下面开始。 */
export function headerBottoms(pages: readonly BookPage[]): number[] {
  const plain = pages.map(({ lines }, i) => plainOf(lines, i + 1))
  const running = runningOf(plain)
  return plain.map((rows) => Math.max(0, ...rows.filter((row) => row.y < HEADER_TOP && running(row)).map(({ low }) => low + 0.01)))
}

const plainOf = (lines: readonly PageLine[], page: number, whole = adrift({ lines: [...lines] })): Plain[] => lines.flatMap((line, no): Plain[] => {
  const own = line.runs.filter(([, , text]) => text.trim() !== '')
  return own.length === 0 ? [] : [{ page, line: no, x: Math.min(...own.map(([x]) => x)), right: Math.max(...own.map(([x, w]) => x + w)), y: line.y, low: line.y + line.h, text: lineText(line), loose: whole ? 'page' : line.loose && 'line' }]
})
/** 照着图认出来的字没有先后，按读的顺序排好：分栏的先读完一栏，再从上到下、从左到右。 */
export const readingOrder = (lines: readonly PageLine[]): PageLine[] => rowsOf([{ w: 1, h: 1, lines: [...lines] }], false).map(({ line }) => lines[line]!)

/** 按读的顺序排好的一行行。`trim`：页眉页脚不要。`seam`：两栏之间的缝多半在哪，论文的第一页要靠它。 */
export function rowsOf(pages: readonly BookPage[], trim = true, seam?: number): Row[] {
  const plain = pages.map(({ lines }, i) => plainOf(lines, i + 1))
  const running = trim ? runningOf(plain) : () => false
  return plain.flatMap((all) => {
    const own = all.filter((row) => !running(row))
    const plainly = columnsOf(own)
    const columns = (seam !== undefined && plainly.length === 1 ? splitAt(own, seam) : undefined) ?? plainly
    const colOf = ({ x, right }: Plain): number => (columns.length === 1 ? 0 : right - x > 0.62 ? 0 : Math.max(0, columns.findIndex(({ to }) => (x + right) / 2 <= to + 0.02)))
    return columns.flatMap((box, col) => {
      const rows = own.filter((row) => colOf(row) === col)
      const left = Math.min(1, ...rows.filter(({ text }) => text.trim().length >= 4).map(({ x }) => x))
      // 几截字的高低差一点点也算同一行，从左往右读
      return rows.sort((a, b) => (Math.abs(a.y - b.y) < (a.low - a.y) * 0.5 ? a.x - b.x : a.y - b.y)).map((row): Row => ({ ...row, col, box, edge: row.x - left <= Math.max(0.03, (box.to - box.from) * 0.1) }))
    })
  })
}

interface Hit { readonly at: number; readonly no: number }
/** 一行开头的题号。「3.5 千克」不是第 3 题，「3.2019 年」是。 */
function numberOf({ text, edge }: Row, weak: boolean): number | undefined {
  if (!edge) return undefined
  if (weak) return Number(WEAK.exec(text)?.[1]) || undefined
  const [, no, dot = '', rest = ''] = STRONG.exec(text) ?? []
  if (no !== undefined) return dot === '.' && /^\d/.test(rest) && !/^\d{4}\s*年/.test(rest) ? undefined : Number(no) || undefined
  return Number(ENGLISH.exec(text)?.[1]) || undefined
}
/** 从一个题号开始，一题接一题往下找。中间认丢了一两个，后面也没有，就跳过去。 */
function follow(hits: readonly Hit[], start: number): Hit[] {
  const out = [hits[start]!]
  for (let i = start + 1; i < hits.length; i += 1) {
    const want = out.at(-1)!.no + 1
    const { no } = hits[i]!
    if (no === want || (no > want && no <= want + 2 && !hits.slice(i + 1, i + 4).some((one) => one.no === want))) out.push(hits[i]!)
  }
  return out
}
/** 这一段里的题号。`before`：上一个大题编到了第几。`front`：这一段在第一个大题前面。 */
function chainOf(rows: readonly Row[], from: number, to: number, before: number, weak = false, front = false): Hit[] {
  const hits: Hit[] = []
  for (let at = from; at < to; at += 1) { const no = numberOf(rows[at]!, weak); if (no !== undefined) hits.push({ at, no }) }
  // 「注意事项」里也列着 1、2、3，题在后面又从 1 开始，那几条不是题
  const notes = rows.findIndex(({ text }, at) => at >= from && at < to && NOTES.test(text))
  const listed = notes < 0 ? [] : hits.filter(({ at }) => at > notes)
  const again = listed.findIndex(({ no }, i) => i > 0 && no === 1)
  const real = again > 0 ? hits.filter(({ at }) => at < notes || at >= listed[again]!.at) : front && notes >= 0 ? hits.filter(({ at }) => at < notes) : hits
  let best: Hit[] = []
  real.forEach(({ no }, i) => {
    if (no !== 1 && no !== before + 1 && (i > 0 || no > 60)) return
    const chain = follow(real, i)
    // 不从 1 开始，也接不上前面的，要连着好几题才信
    if (chain.length > best.length && (no === 1 || no === before + 1 || chain.length >= 3)) best = chain
  })
  return best
}

interface Head { readonly at: number; readonly label: string; readonly rest: string }
/** `part`：第几个大题。每个大题都从 1 编号时，题号前面要带上它才说得清。 */
interface Start { readonly at: number; readonly no: string; readonly part?: string; readonly marks: number | undefined }

/** 大题的标题。「一、二、三」要按顺序来，正文里列的几条不算。 */
function headsOf(rows: readonly Row[], from: number, to: number): Head[] {
  const out: Head[] = []
  let last = 0
  for (let at = from; at < to; at += 1) {
    const { text, edge } = rows[at]!
    if (!edge) continue
    const [, big, rest = ''] = SECTION.exec(text) ?? []
    if (big !== undefined) { const no = numeral(big); if (no === last + 1 || (no === 1 && last === 0)) { out.push({ at, label: big, rest }); last = no }; continue }
    const [, part, more = ''] = PART.exec(text) ?? []
    if (part !== undefined && text.length < 80) out.push({ at, label: part, rest: more })
  }
  return out
}

function startsOf(rows: readonly Row[], from: number, to: number): { starts: Start[]; stops: number[] } {
  const heads = headsOf(rows, from, to)
  const bounds = [{ at: from - 1, label: '', rest: '' }, ...heads]
  const starts: Start[] = []
  let before = 0
  let fresh = 0
  bounds.forEach(({ at, label, rest }, i) => {
    const end = bounds[i + 1]?.at ?? to
    const said = at < from ? '' : [rest, ...rows.slice(at + 1, Math.min(end, at + 3)).filter((row) => numberOf(row, false) === undefined).map(({ text }) => text)].join('')
    const own = OWN_MARKS.exec(rest)
    const marksOf = (row: Row): number | undefined => { const got = Number(OWN_MARKS.exec(row.text.slice(0, 60))?.[1] ?? EACH.exec(said)?.[1]); return Number.isFinite(got) && got > 0 ? got : undefined }
    // 「三、（15 分）设函数……」：这一整个大题就是一题，下面的 1、2 是它的小问
    const single = at >= from && own !== null && own.index <= 2 && !TYPES.test(rest.slice(0, 12))
    const chain = single ? [] : chainOf(rows, at + 1, end, before, false, at < from && heads.length > 0)
    const small = !single && chain.length === 0 && TYPES.test(rest) ? chainOf(rows, at + 1, end, 0, true) : []
    // 前一大题漏认题号时，显式带分值的小题（如 "11. (10 分)"）仍视为独立题目
    const marked: Hit[] = []
    if (!single && chain.length === 0) {
      for (let row = at + 1; row < end; row += 1) {
        const no = numberOf(rows[row]!, false)
        if (no !== undefined && no > before && OWN_MARKS.test(rows[row]!.text.slice(0, 36))) marked.push({ at: row, no })
      }
    }
    if (chain.length > 0 || marked.length > 0 || small.length > 1) {
      const list = chain.length > 0 ? chain : marked.length > 0 ? marked : small
      if (list[0]!.no === 1) fresh += 1
      for (const { at: row, no } of list) starts.push({ at: row, no: String(no), ...(label === '' ? {} : { part: label }), marks: marksOf(rows[row]!) })
      if (chain.length > 0 || marked.length > 0) before = list.at(-1)!.no
      return
    }
    const words = rest.length + rows.slice(at + 1, end).reduce((sum, { text }) => sum + text.length, 0)
    if (at >= from && (single || words >= 20) && !COUNTED.test(rest.slice(0, 12))) starts.push({ at, no: label, marks: own ? Number(own[1]) : undefined })
  })
  const named = starts.map(({ part, ...start }) => (fresh > 1 && part !== undefined ? { ...start, no: `${part}${/^[a-z]/i.test(part) ? ' ' : '、'}${start.no}` } : start))
  return { starts: named, stops: [...heads.map(({ at }) => at), ...rows.flatMap(({ text }, at) => (at >= from && at < to && VOLUME.test(text) ? [at] : []))] }
}

/** 这一栏从哪到哪：两栏之间从中间分开。 */
function regionOf(rows: readonly Row[], page: number, col: number): Column {
  const cols: Column[] = []
  for (const row of rows) if (row.page === page) cols[row.col] ??= row.box
  const [before, own, after] = [cols[col - 1], cols[col], cols[col + 1]]
  return { from: before && own ? (before.to + own.from) / 2 : 0, to: after && own ? (own.to + after.from) / 2 : 1 }
}

/**
 * 从第 `at` 行到 `end` 之前，印在哪几块。
 *
 * 先照字量，有整页的图（`ink`）再把题里的配图、表格、公式圈进来。只往外扩到下一行字为止：下面跟着答案的，扩到答案前面，不把答案剪给学生看。
 */
function cutsOf(rows: readonly Row[], at: number, end: number, ink: readonly (readonly InkBox[])[] = []): Cut[] {
  const answer = rows.findIndex(({ text }, i) => i > at && i < end && INLINE.test(text))
  const last = answer > 0 ? answer : end
  const out: Cut[] = []
  const round = (value: number): number => Math.round(value * 1e4) / 1e4
  for (let from = at; from < last;) {
    const start = from
    const { page, col, box } = rows[from]!
    let to = from
    while (to < last && rows[to]!.page === page && rows[to]!.col === col) to += 1
    from = to
    if (rows[to - 1]!.loose === 'page') { out.push({ page, x: 0, y: 0, w: 1, h: 1 }); continue }
    // 夹在中间的几个小字不知道印在哪，不拿来量大小
    const own = rows.slice(start, to).filter(({ loose }) => !loose)
    if (own.length === 0) continue
    const next = rows[to]
    const top = Math.max(0, Math.min(...own.map(({ y }) => y)) - 0.004)
    const words = Math.min(1, Math.max(...own.map(({ low }) => low)) + 0.005)
    const below = next && next.page === page && next.col === col ? next.y - 0.004 : undefined
    const low = below ?? 0.95
    const region = regionOf(rows, page, col)
    const pageInk = ink[page - 1] ?? []
    const isMulti = region.from > 0 || region.to < 1
    const pad = isMulti ? 0.012 : 0.015
    // 跳过横跨双栏中缝的粘连墨迹块，避免单栏题被拉成整页宽
    const insideCol = ([x0, , x1]: InkBox): boolean => !isMulti || ((region.from === 0 || x0 >= region.from - 0.02) && (region.to === 1 || x1 <= region.to + 0.02))
    const drawn = pageInk.filter((b) => insideCol(b) && (b[0] + b[2]) / 2 >= region.from && (b[0] + b[2]) / 2 <= region.to && b[1] >= top - 0.01 && b[1] < (below === undefined ? 0.915 : below - 0.005) && (below !== undefined || b[3] <= 0.93))
    // 有整页图时按本题文字自身边界起步，避免窄题被拉成整栏宽；未渲染的页仍沿用栏宽
    // 旁边有一块墨迹没圈进来（和邻栏、页脚粘住了）时也沿用栏宽，不然字右边的图会被切掉
    const missed = pageInk.some((b) => !drawn.includes(b) && b[1] < words && b[3] > top && b[0] < box.to && b[2] > box.from)
    const tight = pageInk.length > 0 && !missed
    const baseLeft = tight ? Math.max(box.from, Math.min(...own.map(({ x }) => x)) - pad) : box.from
    const baseRight = tight ? Math.min(box.to, Math.max(...own.map(({ right }) => right)) + pad) : box.to
    const left = Math.max(region.from, Math.min(baseLeft, ...drawn.map(([x0]) => x0)))
    const right = Math.min(region.to, Math.max(baseRight, ...drawn.map(([, , x1]) => x1)))
    const foot = Math.max(words, ...drawn.map(([, , , y1]) => Math.min(y1, low)))
    out.push({ page, x: round(left), y: round(top), w: round(right - left), h: round(foot - top), ...(low - foot > 0.02 ? { low: round(low) } : {}) })
  }
  // 题在页尾，配图印到了下一页最上面：下一页第一行字上面的图算这一题的，若连通块粘到下一行字则截断到其上方
  const page = (rows[last - 1]?.page ?? 0) + 1
  const first = rows.find((row) => row.page === page)
  if (answer < 0 && (end >= rows.length || rows[end] === first)) {
    const cap = first ? first.y - 0.008 : 0.915
    // 粘到下一行字的，露在上面的要够高才算图：下一题外面的框也从字上面一点开始，那只是一条框边
    const spilled = (ink[page - 1] ?? []).filter(([, y0, , y1]) => y0 < cap - (y1 > (first?.y ?? 0.93) ? 0.04 : 0.005)).map(([x0, y0, x1, y1]): InkBox => [x0, y0, x1, Math.min(y1, cap)])
    if (spilled.length > 0) {
      const [x0, y0, x1, y1] = [Math.min(...spilled.map((one) => one[0])), Math.min(...spilled.map((one) => one[1])), Math.max(...spilled.map((one) => one[2])), Math.max(...spilled.map((one) => one[3]))]
      out.push({ page, x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0) })
    }
  }
  return out.length > 0 ? out : [{ page: rows[at]!.page, x: 0, y: 0, w: 1, h: 1 }]
}

/** `extra`：导师指出来的、程序没认出来的几题从哪一行开始。`inkPages`：可选的每页非白墨迹框。 */
export function splitExam(pages: readonly BookPage[], name: string, extra: readonly (readonly [page: number, line: number])[] = [], inkPages?: readonly (readonly InkBox[])[]): FoundExam {
  if (pages.length > MOST_PAGES) return { likely: false, papers: [] }
  const rows = rowsOf(pages)
  const plain = (text: string): string => text.replace(/第\s*\d+\s*页|共\s*\d+\s*页|[\s,，]/g, '')
  /* 一份文件里有几张卷子，每张从哪到哪；答案后面的不算在里面 */
  const papers: { name?: string; from: number; to: number; open: boolean }[] = [{ from: 0, to: rows.length, open: true }]
  let numbers = 0
  rows.forEach(({ text, y, edge }, at) => {
    const paper = papers.at(-1)!
    const short = plain(text)
    const title = short.length >= 4 && short.length <= 45 && y < 0.35 && YEAR.test(text) && TITLE.test(text) && !ANSWER_TITLE.test(short)
    if (title && paper.name === undefined && numbers < 3) { paper.name = short; return }
    if (title && short !== paper.name && (numbers >= 3 || !paper.open)) {
      if (paper.open) { paper.to = at; paper.open = false }
      papers.push({ name: short, from: at, to: rows.length, open: true }); numbers = 0
      return
    }
    if (paper.open && numbers >= 3 && ((ANSWERS.test(text) && short.length <= 24 && !INLINE.test(text)) || (short.length <= 45 && ANSWER_TITLE.test(short) && y < 0.35))) { paper.to = at; paper.open = false; return }
    if (paper.open && edge && (numberOf(rows[at]!, false) !== undefined || SECTION.test(text) || WEAK.test(text))) numbers += 1
  })
  const added = new Set(extra.flatMap(([page, line]) => { const at = rows.findIndex((row) => row.page === page && row.line === line); return at < 0 ? [] : [at] }))
  const found = papers.map(({ name: title, from, to }): FoundPaper => {
    const { starts, stops } = startsOf(rows, from, to)
    const known = new Set(starts.map(({ at }) => at))
    const more = [...added].filter((at) => at >= from && at < to && !known.has(at)).map((at): Start => ({ at, no: String(numberOf(rows[at]!, false) ?? numberOf(rows[at]!, true) ?? ''), marks: Number(OWN_MARKS.exec(rows[at]!.text)?.[1]) || undefined }))
    const all = [...starts, ...more].sort((a, b) => a.at - b.at)
    const ends = [...all.map(({ at }) => at), ...stops, to].sort((a, b) => a - b)
    return {
      ...(title === undefined ? {} : { name: title }), from: rows[from]?.page ?? 1, to: rows[Math.max(from, to - 1)]?.page ?? pages.length,
      questions: all.map(({ at, no, marks }): FoundQuestion => {
        const end = ends.find((one) => one > at) ?? to
        return {
          no, at: [rows[at]!.page, rows[at]!.line], cuts: cutsOf(rows, at, end, inkPages), ...(marks === undefined ? {} : { marks }),
          start: rows.slice(at, Math.min(end, at + 3)).map(({ text }) => text).join(' ').replace(/\s+/g, ' ').trim().slice(0, 60),
        }
      }),
    }
  })
  const kept = found.length > 1 ? found.filter(({ questions }) => questions.length > 0) : found
  return { likely: looksLikeExam(rows, kept, name, pages.length), papers: kept.length > 0 ? kept : found.slice(0, 1) }
}

const NAMED = /真题|试卷|试题|期末|期中|月考|模拟[卷题]|历年|[A-Da-d]\s*卷|卷\s*[一二三四五\d]|past.?paper|exam|midterm|final|quiz/i
const NOT_EXAM = /复习|重点|提纲|笔记|知识点|总结|讲义|课件|教材|大纲|notes|outline|review|slides|lecture/i
const SIGNS = [/考试时间|考试用时/, /满分\s*\d+|总分/, /考生|准考证|学号/, /本试卷|本大题|本卷/, /每\s*小?题\s*\d/, /试卷|试题|真题/, /答题卡|答题纸/, /time allowed|total marks|answer all/i]
/** 像不像往年卷子。只用来先替学习者勾上，他随时能改。 */
function looksLikeExam(rows: readonly Row[], papers: readonly FoundPaper[], name: string, pages: number): boolean {
  const count = papers.reduce((sum, { questions }) => sum + questions.length, 0)
  if (NOT_EXAM.test(name) || count < 3) return NAMED.test(name) && !NOT_EXAM.test(name) && pages <= 40
  if (NAMED.test(name) || papers.length > 1) return true
  const head = rows.slice(0, 60).map(({ text }) => text).join('\n')
  return pages <= 40 && SIGNS.filter((sign) => sign.test(head)).length >= 2
}
