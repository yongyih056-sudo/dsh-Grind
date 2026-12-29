/** 摘要与路线使用同一轮的实际错答，新题独做、原题回顾和收听分开报告。 */
import { slipLine } from './slips.js'
import type { Slip } from './slips.js'
import type { LessonView } from './types.js'

export type Settled = (lessonId: string, quizNo: number, index: number) => boolean

/** 没有特别证据时，所有条目共用这一句，放在标题处只说一遍。 */
const GENERIC_STEP = 'Check the first step where the attempts differ with one fresh example. A shared point alone does not establish a shared cause.'

/** 已知旧题要列乘法，后来写出了同样的式子但积不同。只保留有证据的那一步；没有就交给标题。 */
function checkStep(slips: readonly Slip[]): string | undefined {
  const last = slips.at(-1)
  const product = last?.on === 'words' && last.chose?.match(/^\s*(\d{1,6})\s*[×*x]\s*(\d{1,6})\s*(?:[=＝]|[，,]\s*(?:答案|answer)\s*[:：]?)\s*(\d{1,12})[。.]?\s*$/i)
  if (product && Number(product[1]) * Number(product[2]) !== Number(product[3])) {
    const earlier = slips.slice(0, -1).find(s => s.right?.replace(/\s/g, '').replace(/[*x]/i, '×') === product[1] + '×' + product[2])
    if (earlier) return 'Their latest setup matches the earlier correct expression. Check the grouping first. If it holds, keep that setup and check the product by changing each group by one.'
  }
  return undefined
}

/** 同一道题错了几次只写一遍；同一来源的后续条目不再重复课号和出处。 */
function compactSlips(slips: readonly Slip[]): string {
  const groups = new Map<string, { slip: Slip; count: number }>()
  for (const slip of slips) {
    const key = [slip.in, slip.on, slip.question, slip.chose ?? '\u0000', slip.right ?? '\u0000'].join('\u0001')
    const found = groups.get(key)
    if (found) found.count += 1
    else groups.set(key, { slip, count: 1 })
  }
  let previous = ''
  return [...groups.values()].map(({ slip, count }) => {
    const line = slipLine(slip)
    const prefix = `${slip.in} ${slip.on === 'quiz' ? 'quiz' : slip.on === 'board' ? 'on the board' : 'in their own words'}: `
    const shown = previous === prefix && line.startsWith(prefix) ? line.slice(prefix.length) : line
    previous = prefix
    return shown + (count > 1 ? ` ×${count}` : '')
  }).join(' | ')
}

export function oftenLines(lessons: readonly LessonView[], settled: Settled): string[] {
  const often = lessons.flatMap(({ id, points, marks }) => marks.flatMap(({ again, slips = [] }, i) => {
    if (!again) return []
    const active = slips.slice(-(again.count ?? slips.length))
    const recalled = active.filter(s => s.quiz && settled(s.in, s.quiz.no, s.quiz.index)).length
    return [{ id, no: i + 1, point: points[i]!, active, recalled, again }]
  })).sort((a, b) => Number(a.again.mended) - Number(b.again.mended) || b.active.length - a.active.length)
  if (!often.length) return []
  return [
    'Went wrong more than once on the same point, and not settled since (section 3). ' + GENERIC_STEP,
    ...often.slice(0, 6).map(({ id, no, point, active, recalled, again }) => {
      const playback = again.mended ? 'You have come back to it since. They heard it through; check with a fresh question instead of repeating it.'
        : again.mend ? 'Explanation prepared but not heard through. Offer to resume it.' : 'Nobody has come back to it yet.'
      const recall = recalled ? ' ' + recalled + ' original question(s) right in recall, counted separately.' : ''
      const step = checkStep(active)
      return '- "of": "' + id + '", "point": ' + no + ' ' + JSON.stringify(point) + ', ' + active.length + ' times: ' +
        compactSlips(active.slice(-3)) + '. ' + (step ? step + ' ' : '') + playback + ' ' +
        again.since + ' fresh question(s) right since.' + recall
    }),
  ]
}
