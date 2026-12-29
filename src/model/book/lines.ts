/** 把 PDF 里零零散散的一截截字，拼成一行一行的。纯函数，不碰 PDF 本身。 */
import { struck } from '../text.js'
import { COLUMN_GAP, wide } from './find.js'
import type { PageLine } from './types.js'

/** 一截字：`x` 从左边算，`base` 是字脚离页顶多远，`size` 是字号。都是原来的长度。 */
export interface Piece { readonly text: string; readonly x: number; readonly base: number; readonly w: number; readonly size: number }
/** `mixed`：有几截是后来插进来的，先后和左右对不上，要按位置重新排。 */
interface Line { base: number; size: number; end: number; pieces: Piece[]; mixed: boolean }

/** 有的 PDF 里汉字是偏旁那一套编码，连写的 ﬁ 也是一个字，换成平常的写法。别的字不动。 */
export const plainChars = (text: string): string => text.replace(/[\u2e80-\u2fd5\ufb00-\ufb06\u00a0]/g, (ch) => ch.normalize('NFKC')).replace(/[\u0000-\u0008\u000b-\u001f\u200b-\u200d\ufeff]/g, '')

const round = (value: number): number => Math.round(value * 1e4) / 1e4
const isBlank = (text: string): boolean => text.trim() === ''

/** 一截字拆成一个个字。字宽按字号算，剩下的宽度都是空格占的。 */
function letters({ text, x, w, size }: Piece): { ch: string; x: number; w: number }[] {
  const list = Array.from(text)
  const solid = list.reduce((sum, ch) => sum + (ch === ' ' ? 0 : wide(ch) * size), 0)
  const spaces = list.filter((ch) => ch === ' ').length
  const [fit, gap] = spaces > 0 && solid < w ? [1, (w - solid) / spaces] : [w / (solid + spaces * size * 0.3 || 1), size * 0.3 * (w / (solid + spaces * size * 0.3 || 1))]
  let at = x
  return list.map((ch) => { const own = ch === ' ' ? gap : wide(ch) * size * fit; at += own; return { ch, x: at - own, w: own } })
}
/** 同一行里有的字用了另一种字体，读出来会排到行尾，原来的地方留着空格。按左右重新排好，把占着位置的空格去掉。 */
function resort(pieces: readonly Piece[]): Piece[] {
  const all = pieces.flatMap((piece) => letters(piece).map((one) => ({ ...one, base: piece.base, size: piece.size })))
  const solid = all.filter(({ ch }) => ch !== ' ')
  const kept = all.filter(({ ch, x, w }) => ch !== ' ' || !solid.some((other) => Math.min(x + w, other.x + other.w) - Math.max(x, other.x) > Math.min(w, other.w) * 0.4))
  const out: Piece[] = []
  for (const { ch, x, w, base, size } of kept.sort((a, b) => a.x - b.x)) {
    const last = out.at(-1)
    if (last && x - last.x - last.w < size * 0.6) out[out.length - 1] = { ...last, text: last.text + ch, w: x + w - last.x }
    else out.push({ text: ch, x, w, base, size })
  }
  return out
}

/** 该插进前面哪一行：高低一样，又正好嵌在里面或者紧挨着。隔得开的是另一栏。 */
const homeOf = (lines: readonly Line[], piece: Piece): Line | undefined => lines.findLast(({ base, pieces }) =>
  Math.abs(base - piece.base) < piece.size * 0.2 && pieces.some(({ x, w }) => Math.max(x - piece.x - piece.w, piece.x - x - w) < piece.size * 0.8))

/** 一道不占宽度的斜杠。字体没说它是什么字的，读出来是个没有宽度的 6（它在字体里的编号）。 */
const isSlash = ({ text, w, size }: Piece): boolean => /^\s*\u0338\s*$/.test(text) || (text === '6' && w < size * 0.05)
/** LaTeX 的「≠」是先画一道斜杠，再在原地画「=」，读出来是两截，中间还可能夹个空格。拼成一个字。 */
function joined(pieces: readonly Piece[]): Piece[] {
  const out: Piece[] = []
  for (const raw of pieces) {
    const piece = { ...raw, text: struck(plainChars(raw.text)) }
    const at = out.findLastIndex(({ text }) => !isBlank(text))
    const text = struck(`\u0338${piece.text}`)
    if (at >= 0 && isSlash(out[at]!) && !text.startsWith('\u0338') && Math.abs(out[at]!.x - piece.x) < piece.size * 0.3) out.splice(at, out.length - at, { ...piece, text })
    else out.push(piece)
  }
  return out
}

export function linesOf(pieces: readonly Piece[], width: number, height: number): PageLine[] {
  const lines: Line[] = []
  for (const piece of joined(pieces)) {
    if (piece.text === '') continue
    const blank = isBlank(piece.text)
    const last = lines.at(-1)
    const size = Math.max(piece.size, last?.size ?? 0)
    // 上标下标和正文的字脚差一点，还算同一行；隔得很开的是另一栏，或者目录里的页码
    const same = last !== undefined && Math.abs(piece.base - last.base) < size * 0.45 && piece.x > last.end - size * 0.3 && piece.x - last.end < size * 2.5
    // 一大段空白就是断开，不当字
    if (blank && (!same || piece.w > size * 2.5)) continue
    if (!same) {
      const home = homeOf(lines, piece)
      if (home) { home.pieces.push(piece); home.mixed = true; home.end = Math.max(home.end, piece.x + piece.w) } else lines.push({ base: piece.base, size: piece.size, end: piece.x + piece.w, pieces: [piece], mixed: false })
      continue
    }
    // 英文两截之间有缝，补一个空格
    const gap = piece.x - last.end
    const before = last.pieces.at(-1)!.text
    if (gap > size * 0.2 && /[\x21-\x7e]$/.test(before) && /^[\x21-\x7e]/.test(piece.text)) last.pieces.push({ ...piece, text: ' ', x: last.end, w: gap })
    last.pieces.push(piece)
    last.end = Math.max(last.end, piece.x + piece.w)
    if (!blank && piece.text.length > before.length) last.size = Math.max(last.size, piece.size)
  }
  return lines.flatMap(({ base, size, pieces: found, mixed }): PageLine[] => {
    const own = mixed ? resort(found) : [...found]
    while (own.length > 0 && isBlank(own.at(-1)!.text)) own.pop()
    if (own.length === 0) return []
    const runs: PageLine['runs'] = []
    for (const { text, x, w } of own) {
      const last = runs.at(-1)
      // 列间的空格保留在文字里，宽度留在两格之间，别合成一个字块再按字数平摊。
      if (last && isBlank(text) && w / width > COLUMN_GAP) { last[2] += text; continue }
      // 一个字一截的 PDF 很多，挨着的合起来，存起来省地方
      if (last && Math.abs(last[0] + last[1] - x / width) < 0.004) { last[1] = round((x + w) / width - last[0]); last[2] += text } else runs.push([round(x / width), round(w / width), text])
    }
    return [{ y: round((base - size * 0.92) / height), h: round((size * 1.2) / height), runs }]
  }).filter(({ y, h, runs }) => y + h > 0 && y < 1 && runs.some(([x, w]) => x + w > 0 && x < 1))
}
