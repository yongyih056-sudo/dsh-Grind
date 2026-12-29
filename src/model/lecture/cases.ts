/**
 * 大写小写，看得出，听不出：`PP`、`Pp`、`pp` 念出来全是「P P」。照老师上课的说法，念「大 P 小 p」。
 * 只在会听混的时候说，不然每个字母前面都多一个字，听着累：
 * - 同一步话里，一个字母大写小写都有：`P(X = x)`。
 * - 这一段里有成对写的 `Pp`、`AaBb`，那是基因型，后面单说一个 `pp` 也要说清。
 */
const NAMES = 'gamma|theta|lambda|xi|sigma|phi|psi|omega'
const CAPITALS = new RegExp(`\\b(?:${NAMES.replace(/\b[a-z]/g, (ch) => ch.toUpperCase())})\\b`, 'g')
/** 单独的一个字母。「5 m」是单位；「选 A」「X 射线」是固定的叫法；老师自己说了「大写」的不再说一遍。 */
const ONE = new RegExp('(?<![a-zA-Z])(?<!(?<![a-zA-Z] )(?<![\\d.])\\d[\\d.]*\\s*)(?<!(?:[大小]写?(?:的|字母)?|capital|lowercase)\\s*)(?!(?<=选\\s*)[A-D])'
  + `(?:${NAMES}|${NAMES.replace(/\b[a-z]/g, (ch) => ch.toUpperCase())}|[a-zA-Z])(?![a-zA-Z])(?!\\s*(?:选?项|射线|染色体|细胞|恤))`, 'g')
/** `Pp`、`AABb`：两个两个都是同一个字母。 */
const PAIRS = /(?<![a-zA-Z])(?:([a-zA-Z])\1)+(?![a-zA-Z])/gi
/** 公式里的 `2Pp`，念成的话是「二 P p」。 */
const APART = /(?<![a-zA-Z])([a-zA-Z])(?: \1)+(?![a-zA-Z])/gi
const WORD = /(?<![a-zA-Z])[a-zA-Z]{2,8}(?![a-zA-Z])/g

/** 小写的写法 → 哪些字母要说清大小写。`pairs`：这一段在讲它们的基因型。 */
export interface Cases { readonly mixed: ReadonlySet<string>; readonly pairs: ReadonlySet<string> }

const small = (letter: string): boolean => letter === letter.toLowerCase()
/** 大写小写都出现过的。 */
const both = (letters: readonly string[]): Set<string> =>
  new Set(letters.filter((one) => small(one) && letters.some((other) => !small(other) && other.toLowerCase() === one)))
/** 「d x」是微分，不是和 D 对着说的 d。 */
const isDiff = (text: string, at: number): boolean => /^d [a-zA-Z]/.test(text.slice(at))

/** `spoken`：这一步念出来的话。`around`：这一段导师写的话。 */
export function casesOf(spoken: string, around: string): Cases {
  const singles = [...spoken.matchAll(ONE)].filter(({ index }) => !isDiff(spoken, index)).map(([one]) => one)
  const doubled = (text: string): string[] => (text.match(PAIRS) ?? []).filter((word) => word !== 'dD').flatMap((word) => [...word])
  const written = around.replace(/\\(?:text\w*|mathrm|operatorname)\*?\s*\{[^{}]*\}|\\[a-zA-Z]+/g, ' ')
  return { mixed: both([...singles, ...doubled(spoken)]), pairs: both(doubled(written)) }
}

/** `singles`：单独的字母也说。英文的话里 a 和 I 是词，只有公式里的才算。 */
export function tellCases(spoken: string, { mixed, pairs }: Cases, zh: boolean, singles = true): string {
  const tell = (letter: string): string => `${small(letter) ? (zh ? '小' : 'lowercase') : (zh ? '大' : 'capital')} ${letter.toLowerCase().length > 1 ? letter.toLowerCase() : letter}`
  const known = (letter: string): boolean => mixed.has(letter.toLowerCase()) || pairs.has(letter.toLowerCase())
  if (mixed.size === 0 && pairs.size === 0) return spoken.replace(CAPITALS, (name) => name.toLowerCase())
  const paired = singles ? spoken.replace(APART, (word) => (pairs.has(word[0]!.toLowerCase()) ? word.split(' ').map(tell).join(' ') : word)) : spoken
  const told = singles ? paired.replace(ONE, (letter, at: number) => (known(letter) && (pairs.has(letter.toLowerCase()) || !isDiff(paired, at)) ? tell(letter) : letter)) : paired
  return told
    .replace(WORD, (word) => {
      const letters = [...word]
      // 配子写成 Ab、aB：每个字母都是这一段在讲的基因
      const genes = word.match(PAIRS) ? letters.every(known) : zh && letters.every((letter) => pairs.has(letter.toLowerCase()))
      return genes ? letters.map(tell).join(' ') : word
    })
    .replace(CAPITALS, (name) => name.toLowerCase()).replace(/(?<=[\u3400-\u9fff，。！？；：、]) (?=[大小] )/g, '')
}
