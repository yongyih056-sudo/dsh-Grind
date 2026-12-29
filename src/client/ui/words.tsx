/** 导师写的字：代码、`**重点**`，还有 `$x^2$` 这样的公式。课程、提问和表格都用它，不会把 $ 和星号原样露出来。 */
import type { ReactNode } from 'react'
import { Fragment } from 'react'

import { struck } from '../../model/text.js'
import { InlineRichText, RichText } from '../views/rich-text.js'
import { tex } from './tex.js'

/** 「$5 和 $10」是钱：开头的 $ 后面、结尾的 $ 前面不能是空格，结尾的 $ 后面不能是数字。 */
const MATH = /(\$\$[^$]+\$\$|\$(?!\s)[^$\r\n]*[^$\s]\$(?!\d))/

type Plain = (text: string) => ReactNode
const asIs: Plain = (text) => text
function withMath(text: string, plain: Plain): ReactNode {
  return text.split(MATH).map((piece, i) =>
    (i % 2 === 1 ? <span key={i} className="dt2-math" dangerouslySetInnerHTML={{ __html: tex(piece.replace(/^\$+|\$+$/g, '')) }} /> : <Fragment key={i}>{plain(piece)}</Fragment>))
}

/** 加粗。`2**3**2` 和 `**kwargs` 是代码，不算：开头的星号前面不能是字母数字，里外都不能贴着空格。 */
const BOLD = /((?<![\w)\]*])\*\*(?![\s*])[^*\r\n]*[^*\s]\*\*(?!\w))/
const dress = (plain: Plain) => (text: string): ReactNode =>
  struck(text).split(BOLD).map((piece, i) => (i % 2 === 1 ? <b key={i}>{withMath(piece.slice(2, -2), plain)}</b> : <Fragment key={i}>{withMath(piece, plain)}</Fragment>))
const dressed = dress(asIs)

/** 题目、选项、原因：可能有代码块。 */
export const Words = ({ text }: { readonly text: string }): ReactNode => <RichText text={text} plain={dressed} />
/** 课名、目标、要点这类一行的字。 */
export const Line = ({ text }: { readonly text: string }): ReactNode => <InlineRichText text={text} plain={dressed} />

const safe = (word: string): string => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** 英文要整个词对上，中文照字找；长的先找，免得「线性组合」里只认出「组合」。一个字的太容易撞上，不认。 */
export function termPattern(words: readonly string[]): RegExp | null {
  const known = words.map((word) => word.trim()).filter((word) => word.length > 1).sort((a, b) => b.length - a.length)
  return known.length === 0 ? null : new RegExp(`(${known.map((word) => (/^[\x20-\x7e]+$/.test(word) ? `(?<![A-Za-z0-9])${safe(word)}(?![A-Za-z0-9])` : safe(word))).join('|')})`, 'i')
}
/** 里面的新词能点：点一下，给一句大白话。 */
export function LineWithTerms({ text, words, open, tip, onTap }: { readonly text: string; readonly words: readonly string[]; readonly open: string | null; readonly tip: string; readonly onTap: (word: string) => void }): ReactNode {
  const pattern = termPattern(words)
  if (!pattern) return <Line text={text} />
  const nameOf = (piece: string): string => words.find((word) => word.trim().toLowerCase() === piece.toLowerCase()) ?? piece
  const plain: Plain = (piece) => piece.split(pattern).map((bit, i) => (i % 2 === 1
    ? <button key={i} type="button" className="dt2-term" title={tip} aria-expanded={open === nameOf(bit)} data-dt2-term={nameOf(bit)} onClick={() => onTap(nameOf(bit))}>{bit}</button>
    : bit))
  return <InlineRichText text={text} plain={dress(plain)} />
}
