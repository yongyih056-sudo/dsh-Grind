/**
 * 板书文字的解析：把模型写的一小段 Markdown 拆成块，再拆成「一笔一笔出现」的最小单位。
 *
 * 宿主端用它检查「要圈的字在不在这块板书里」，界面用它逐字显示和定位，两边用同一份规则，
 * 所以检查通过的圈，界面一定找得到。不依赖 zod、React 和宿主。
 */
import { struck } from '../text.js'

export interface CharUnit { readonly kind: 'char'; readonly ch: string; readonly bold: boolean; readonly code: boolean }
export interface MathUnit { readonly kind: 'math'; readonly tex: string; readonly display: boolean }
/** 公式整个算一个单位：一起出现，也只能整个圈住。 */
export type Unit = CharUnit | MathUnit

export type BlockKind = 'heading' | 'text' | 'bullet' | 'number' | 'code' | 'math'
export interface Block { readonly kind: BlockKind; readonly marker?: string; readonly units: readonly Unit[] }

const INLINE = /\$([^$\n]+)\$|\*\*([^*\n]+)\*\*|`([^`\n]+)`/g

function chars(text: string, bold: boolean, code: boolean): CharUnit[] {
  return Array.from(text, (ch) => ({ kind: 'char', ch, bold, code }))
}

function inline(text: string, bold = false): Unit[] {
  const out: Unit[] = []
  let last = 0
  for (const match of text.matchAll(INLINE)) {
    out.push(...chars(text.slice(last, match.index), bold, false))
    if (match[1] !== undefined) out.push({ kind: 'math', tex: match[1].trim(), display: false })
    // 粗体里还可能有公式或代码，再拆一层
    else if (match[2] !== undefined) out.push(...inline(match[2], true))
    else if (match[3] !== undefined) out.push(...chars(match[3], bold, true))
    last = match.index + match[0].length
  }
  out.push(...chars(text.slice(last), bold, false))
  return out
}

/** 模型有时把换行多转义一次。只有整段没有真换行时才还原，避免改坏代码和公式（`\nabla`、`\neq`）。 */
export function normalizeInk(text: string): string {
  const unix = struck(text).replace(/\r\n?/g, '\n')
  return unix.includes('\n') ? unix : unix.replace(/\\n(?![a-zA-Z])/g, '\n')
}

export function parseInk(source: string): Block[] {
  const blocks: Block[] = []
  const lines = normalizeInk(source).split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    const trimmed = line.trim()
    if (trimmed === '') continue
    if (trimmed.startsWith('```')) {
      const body: string[] = []
      for (i += 1; i < lines.length && !(lines[i] ?? '').trim().startsWith('```'); i += 1) body.push(lines[i] ?? '')
      blocks.push({ kind: 'code', units: chars(body.join('\n'), false, true) })
      continue
    }
    if (trimmed.startsWith('$$')) {
      let tex = trimmed.slice(2)
      while (!tex.includes('$$') && i + 1 < lines.length) tex += `\n${lines[(i += 1)] ?? ''}`
      blocks.push({ kind: 'math', units: [{ kind: 'math', tex: tex.split('$$')[0]?.trim() ?? '', display: true }] })
      continue
    }
    const heading = /^#{1,4}\s+(.*)$/.exec(trimmed)
    const bullet = /^[-*•]\s+(.*)$/.exec(trimmed)
    const numbered = /^(\d{1,2})[.)、]\s*(.*)$/.exec(trimmed)
    if (heading) blocks.push({ kind: 'heading', units: inline(heading[1] ?? '', true) })
    else if (bullet) blocks.push({ kind: 'bullet', marker: '•', units: inline(bullet[1] ?? '') })
    else if (numbered) blocks.push({ kind: 'number', marker: `${numbered[1]}.`, units: inline(numbered[2] ?? '') })
    else blocks.push({ kind: 'text', units: inline(trimmed) })
  }
  return blocks
}

export function unitsOf(blocks: readonly Block[]): Unit[] {
  return blocks.flatMap((block) => block.units)
}

/** 比较时忽略空白、大小写和 Markdown 记号，模型照抄板书时常在这些地方有出入。 */
const plain = (text: string): string => struck(text).replace(/\*\*|[`$\s]/g, '').toLowerCase()

/** 找到一段原文对应的单位范围（两端都包含）。找不到返回 null。 */
export function findSnippet(units: readonly Unit[], snippet: string): { from: number; to: number } | null {
  const needle = plain(snippet)
  if (needle === '') return null
  let hay = ''
  const owner: number[] = []
  units.forEach((unit, index) => {
    const piece = plain(unit.kind === 'char' ? unit.ch : unit.tex)
    hay += piece
    for (let i = 0; i < piece.length; i += 1) owner.push(index)
  })
  const at = hay.indexOf(needle)
  if (at < 0) return null
  return { from: owner[at] ?? 0, to: owner[at + needle.length - 1] ?? 0 }
}

/** 整块板书里的公式，宿主端逐个试排。 */
export function formulasIn(source: string): string[] {
  return unitsOf(parseInk(source)).flatMap((unit) => (unit.kind === 'math' ? [unit.tex] : []))
}

/** 一整条都是公式的地方（推导的一行、矩阵的一格），导师多写的 $ 去掉。 */
export const bareTex = (tex: string): string => tex.trim().replace(/^\$+|\$+$/g, '').trim()

const SIGNS: Readonly<Record<string, string>> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε', theta: 'θ', lambda: 'λ', Lambda: 'Λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', varphi: 'φ', omega: 'ω', Omega: 'Ω',
  times: '×', cdot: '·', div: '÷', pm: '±', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', infty: '∞', to: '→', rightarrow: '→', Rightarrow: '⇒', sum: 'Σ', int: '∫', partial: '∂', nabla: '∇', in: '∈', notin: '∉', sqrt: '√', ldots: '…', cdots: '…', circ: '∘', perp: '⊥', angle: '∠',
}
const UP: Readonly<Record<string, string>> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '-': '⁻', '+': '⁺', n: 'ⁿ', T: 'ᵀ' }
const DOWN: Readonly<Record<string, string>> = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', n: 'ₙ', i: 'ᵢ', k: 'ₖ' }
const shifted = (text: string, table: Readonly<Record<string, string>>, mark: string): string =>
  (Array.from(text).every((ch) => ch in table) ? Array.from(text).map((ch) => table[ch]).join('') : `${mark}${text.length > 1 ? `(${text})` : text}`)

/** 图上的标签只能是普通的字：把简单的公式写成 λ₁、x² 这样，不露出 $ 和反斜杠。 */
export function plainMath(text: string): string {
  if (!/[$\\]/.test(text)) return text
  return text.replace(/\$/g, '')
    .replace(/\\(?:vec|mathbf|boldsymbol|hat|bar|overline|text|mathrm|operatorname)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2')
    .replace(/\^\{([^{}]*)\}|\^(.)/g, (_, many: string | undefined, one: string | undefined) => shifted(many ?? one ?? '', UP, '^'))
    .replace(/_\{([^{}]*)\}|_(.)/g, (_, many: string | undefined, one: string | undefined) => shifted(many ?? one ?? '', DOWN, '_'))
    .replace(/\\not\s*(=|\\in(?![a-zA-Z]))/g, (_, sign: string) => (sign === '=' ? '≠' : '∉'))
    .replace(/\\([a-zA-Z]+)/g, (_, name: string) => SIGNS[name] ?? name)
    .replace(/\\[,;! ]/g, ' ').replace(/[{}\\]/g, '').replace(/ {2,}/g, ' ').trim()
}

/** 写这一样要花几份工夫：一个字一份，公式按长短算，免得长公式一下子蹦出来。 */
export const weightOf = (unit: Unit): number => (unit.kind === 'char' ? 1 : Math.min(28, Math.max(2, Math.round(unit.tex.replace(/\\[a-zA-Z]+|[{}\s&]/g, '').length * 0.9))))
