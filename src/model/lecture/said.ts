/**
 * 导师说的一句话有两个样子：字幕上看的，和耳朵听的。
 * 导师写 `$u = (1, 0)$`，字幕照这样排，配音念「u 等于 1，0」。以前的课里式子是用汉字说的，字幕换成记号，配音照念原话。
 * 标点只停顿，不念出来。斜线念成话，表情不念。
 */
import { struck } from '../text.js'
import { CAPPED, readTex, UNITS } from './aloud.js'
import { casesOf, tellCases } from './cases.js'
import { withSymbols } from './symbols.js'
import { sentencesOf } from './timing.js'

export interface Sentence { readonly text: string; readonly aloud: string }

/** 一条写在一行里的公式。「$5 和 $10」是钱：$ 里侧不能是空格，后面不能紧跟数字。 */
const MATH = /\$(?!\s)([^$\r\n]*[^$\s])\$(?!\d)/g
const isChinese = (text: string): boolean => /[\u3400-\u9fff]/.test(text)
/** 说的是代码：`x == 5`、`x += 1`。 */
const CODE = /`|==|[-+*!]=|=>|->|::|\(\)/
/** 没写 $、直接打出来的式子：`x = 2`。 */
const TYPED = /[a-zA-Z\d)]\s*[=≠≈≤≥×÷]|\^|[²³]/

const NUMBER = '零〇一二两三四五六七八九十百千万点半\\da-zA-Z'
/** 以前的课里坐标写成「一逗号零」：两头都是数才算，真在说标点的不动。 */
const SPELLED = new RegExp(`(?<=[${NUMBER}])\\s*逗号\\s*(?=[正负${NUMBER}])`, 'g')

/** 表情交给语音，会念成「表情符号，困惑」。算式里的 ➕➖➗ 和 ©、♀ 这些字留着。 */
// oxlint-disable-next-line eslint/no-misleading-character-class -- ZWJ/VS16 in the class is intentional
const FACES = /(?![➕➖➗])(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\ufe0f|[☹☺])[\p{Emoji_Modifier}\ufe0f\u200d]*|[\p{Emoji_Modifier}\u200d\ufe0f\u20e3]/gu
const hasWords = (text: string): boolean => /[\p{L}\p{N}]/u.test(text)

const LETTER = '[dΔ]?[a-zA-Zα-ωΑ-Ω]'
const BETWEEN = new RegExp(`(?<=(?<![a-zA-Z])${LETTER}|\\d|\\))\\s*/\\s*(?=${LETTER}(?![a-zA-Z])|\\d|\\()`, 'g')
/** 没包进 $…$ 的斜线。交给语音，有的念「斜杠」，有的念成「拾」：「3/2」成了「三拾二」。 */
const slashless = (text: string): string => text.replace(/／/g, '/')
  .replace(/(?<![\d/])(\d{4})\/(\d{1,2})\/(\d{1,2})(?![\d/])/g, '$1 年 $2 月 $3 日')
  .replace(/(?<![a-zA-Z/])(km\/h|m\/s)(\^2|²)?(?![a-zA-Z/])/g, (all, unit: string, square?: string) => UNITS[square ? `${unit}^2` : unit] ?? all)
  // 「第 3/5 题」不是分数
  .replace(/(第\s*\d+)\s*\/\s*(?=\d)/g, '$1，')
  .replace(/(?<![\w).]\s*)[-−](?=\d+\s*\/\s*\d)/g, '负 ')
  .replace(/(?<![\d./]|\/\s)(\d+)\s*\/\s*(\d+)(?![\d/]|\.\d|\s*\/)/g, '$2 分之 $1')
  // 「5 元/斤」「8.31 J/K」
  .replace(/(?<=\d\s*(?:千米|公里|厘米|毫米|千克|公斤|毫升|[\u3400-\u9fff]))\/(?=(?!第)[\u3400-\u9fff])/g, '每')
  .replace(/(?<=\d\s+[a-zA-Zμ]{1,4}|\d[a-zA-Zμ]{2,4})\/(?=[a-zA-Z]{1,3}(?![a-zA-Z]))/g, ' 每 ')
  // 「a/b」「V/R」是除，这几个固定的写法不是
  .replace(/(?<![a-zA-Z])(?:I\/O|N\/A|A\/B(?=\s*(?:测|实验|test)))(?![a-zA-Z])/g, (all) => all.replace('/', ' '))
  .replace(BETWEEN, ' 除以 ')
  .replace(/(?<=[a-zA-Z])\/+(?=[a-zA-Z])/g, ' ').replace(/\s*\/+\s*/g, '，')
  .replace(/(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])/g, '')

/** 标点不交给语音去猜：引号去掉，括号、破折号、省略号换成停一下。代码里的括号留着。 */
function quiet(text: string, zh: boolean, code: boolean): string {
  const rest = zh ? '，' : ', '
  let out = text.replace(/[“”「」『』《》〈〉"`]/g, '').replace(/\s*[—―]+\s*|\s*(?:…+|\.{3,})\s*/g, rest).replace(/\s*[（）【】]\s*/g, rest)
  if (!code) out = out.replace(/(^|[\s\u3400-\u9fff，。！？；：、])\(([^()]*)\)/g, (_, before: string, inside: string) => `${before.trim()}${rest}${inside}${rest}`)
  out = out.replace(/([，、。！？；：,.!?;:])(?:\s*[，,])+(?=\s|[^\d\s]|$)/g, '$1').replace(/\s*[，,]\s*(?=[，、。！？；：,.!?;:])/g, '').replace(/^[\s，,]+/, '')
  if (!/[，,]\s*$/.test(text)) out = out.replace(/[，,]\s*$/, '')
  // 整句只有标点的，留着原样，免得交出去一句空话
  return hasWords(out) ? out.replace(/ {2,}/g, ' ').trim() : text
}

/** 念出来是什么，还没管大小写。`formula`：公式念成的话再改一改。 */
function spokenOf(say: string, zh: boolean, formula = (read: string): string => read): string {
  const written = zh && !CODE.test(say) && TYPED.test(say.replace(MATH, '')) ? withSymbols(say) : say
  const spoken = written.replace(MATH, (_, tex: string) => ` ${formula(readTex(tex, zh))} `).replace(CAPPED, (one) => ` ${formula(readTex(one, zh))} `)
    .replace(/ {2,}/g, ' ').replace(/ (?=[，。！？；：、,.!?;:）」])|(?<=[，。！？；：、（「]) |(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])/g, '').replace(SPELLED, '，').trim()
  const plain = spoken.replace(FACES, '')
  return quiet(zh ? slashless(plain) : plain, zh, CODE.test(say))
}

/** 念出来是什么。`whole`：这句话所在的整步。`around`：这一段导师说的话，听得出 `pp` 是不是在说基因型。 */
export function aloudOf(say: string, zh = isChinese(say), whole = say, around = whole): string {
  if (CODE.test(whole)) return spokenOf(say, zh)
  if (zh) return tellCases(spokenOf(say, zh), casesOf(spokenOf(whole, zh), around), zh)
  const cases = casesOf([...whole.matchAll(MATH)].map(([, tex]) => readTex(tex!, zh)).join(' . '), around)
  return tellCases(spokenOf(say, zh, (read) => tellCases(read, cases, zh)), cases, zh, false)
}

/** 字幕上怎么写。里面有代码的不动。 */
export const shownOf = (say: string, zh = isChinese(say)): string => (zh && !CODE.test(say) ? withSymbols(say) : say)

/** 按句切开，每句两个样子。公式里的小数点、逗号不断句。`around` 见 `aloudOf`。 */
export function linesOf(written: string, around = written): Sentence[] {
  const say = struck(written)
  const zh = isChinese(say)
  const kept: string[] = []
  // 公式先换成一个私用区的字，切完再换回来
  const safe = say.replace(MATH, (all) => { kept.push(all); return String.fromCharCode(0xe000 + kept.length - 1) })
  return sentencesOf(safe).map((piece) => piece.replace(/[\ue000-\uf8ff]/g, (ch) => kept[ch.charCodeAt(0) - 0xe000] ?? ''))
    .map((piece) => ({ text: shownOf(piece, zh), aloud: aloudOf(piece, zh, say, around) }))
    // 单独一个表情、一串标点不算一句：光念它有的声音不出声，会被当成坏了。字幕上跟着前一句
    .reduce<Sentence[]>((lines, line) => {
      const last = lines.at(-1)
      if (hasWords(line.aloud)) return [...lines, line]
      return last ? [...lines.slice(0, -1), { ...last, text: `${last.text}${line.text}` }] : lines
    }, [])
}

/** 模型在 JSON 里少写一个反斜杠，`\\times` 就成了制表符加 imes。说的话里不会有这些字符，还原回去。 */
export const mended = (say: string): string => say.replace(/[\t\f\b](?=[a-zA-Z])/g, (ch) => ({ '\t': '\\t', '\f': '\\f', '\b': '\\b' })[ch] ?? '')
  .replace(/\$[^$]+\$/g, (tex) => tex.replace(/\n(?=(abla|eq?|u|ot|otin|i)(?![a-z]))/g, '\\n').replace(/\r(?=(ho|ight|m|angle)(?![a-z]))/g, '\\r'))

/** 把普通的字也包进 $…$ 的，不是公式。 */
const formulaProblem = (tex: string, check: (tex: string) => string | null): string | null =>
  isChinese(tex.replace(/\\(text|mathrm|textbf|operatorname)\s*\{[^{}]*\}/g, '')) ? 'words belong outside of the $…$' : check(tex)

/** 说的话里公式写没写好。`check` 试排一条公式，排不出来就说原因。 */
export function sayProblem(say: string, check: (tex: string) => string | null, name = 'say'): string | null {
  const rest = say.replace(MATH, '')
  if (/[$\\`]|\*\*/.test(rest)) return `${name} is a caption that is also read aloud: write maths as $…$ in one line, and no \\, \` or ** outside of it`
  for (const [, tex] of say.matchAll(MATH)) {
    const problem = formulaProblem(tex!, check)
    if (problem !== null) return `${name}: formula "${tex}" does not typeset: ${problem}`
  }
  return null
}

/** 改不好的时候，只留能显示的。 */
export const plainSay = (say: string, check: (tex: string) => string | null): string =>
  say.split(/(\$(?!\s)[^$\r\n]*[^$\s]\$(?!\d))/).map((piece, i) => (i % 2 === 1 && formulaProblem(piece.slice(1, -1), check) === null ? piece : piece.replace(/[$\\`]|\*\*/g, ''))).join('').trim()
