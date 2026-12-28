/**
 * Scaling benchmark for lecture board validation.
 *
 * Run after `pnpm build`:
 *   node tools/bench/numbers.mjs
 *
 * It times `checkNumbers` and the full `checkSteps` on a 9-step lesson part
 * preceded by 0/5/10/20/40 historical parts. Each historical part adds one
 * table, one graph (plot + curve + point), one bar chart and one write.
 * The historical data is identical across runs; only the amount grows.
 */
import { performance } from 'node:perf_hooks'
import { writeFileSync } from 'node:fs'
import katex from 'katex'

import { checkSteps } from '../../lib/model/lecture/check.js'
import { checkNumbers } from '../../lib/model/lecture/check-numbers.js'

const NOW = '2026-12-28T12:00:00.000Z'
function checkTex(tex) {
  try {
    katex.renderToString(tex, { throwOnError: true, strict: 'ignore', trust: false, output: 'mathml' })
    return null
  } catch (error) {
    return (error instanceof Error ? error.message : String(error)).replace(/^KaTeX parse error:\s*/, '').slice(0, 160)
  }
}

const write = (id, n) => ({ type: 'write', id, text: `Worked step ${n}: the slope is $m = ${n}$ and $y = ${n}x + 1$. Both are on the line.` })
const steps = [
  { say: 'Start with the line $y = 2x + 1$ and look at what changes.', do: write('now1', 1) },
  { say: 'The slope is $2$ here, and the intercept is $1$.', do: { type: 'table', id: 'now_table', rows: [['x', 'y', 'slope'], ['1', '3', '3'], ['2', '5', '5'], ['3', '7', '7']] } },
  { say: 'Plot the curve $x^2$ between $-3$ and $3$.', do: { type: 'plot', id: 'now_plot', fn: 'x^2', xMin: -3, xMax: 3, xLabel: 'x', yLabel: 'y' } },
  { say: 'Put the point at $x = 1$ and read its height.', do: { type: 'point', target: 'now_plot', x: 1, name: 'P' } },
  { say: 'The point sits on the curve and its height is $1$.', do: { type: 'fill', target: 'now_table', row: 2, col: 2, values: ['3.00'] } },
  { say: 'Now write $x^2 - 1$ as $(x-1)(x+1)$ and factor it.', do: { type: 'curve', target: 'now_plot', fn: 'x^2 - 1', label: 'shifted' } },
  { say: 'The two factors are both zero when $x = 1$ or $x = -1$.', do: { type: 'derive', id: 'now_derive', lines: [{ tex: 'x^2 - 1', why: 'given' }, { tex: '(x-1)(x+1)', why: 'factor' }, { tex: '0', why: 'set x = 1' }] } },
  { say: 'So the point $x = 1$ is a root of the shifted curve.', do: { type: 'point', target: 'now_plot', x: 1, y: 0, name: 'Q' } },
  { say: 'Which option says what a root is?', do: { type: 'ask', question: 'What is a root of $x^2 - 1$?', options: ['A value that makes it zero', 'A value that makes it one', 'A value that makes it undefined'], answer: 'A value that makes it zero', replies: ['Right: substituting it gives $0$.', 'No: substituting $1$ gives $0$, not $1$.', 'No: the expression is defined there, and it is $0$.', 'The root is the value that makes it zero.'] } },
]

const check = (input) => checkSteps({ kind: 'lesson', steps, onBoard: new Map(), drawn: [], checkTex, ...input })

function history(rounds) {
  const drawn = []
  for (let p = 0; p < rounds; p++) {
    const table = `t${p}`, plot = `f${p}`
    drawn.push({ type: 'table', id: table, rows: [['x', 'y', 'note'], ['-2', '4', 'a'], ['-1', '1', 'b'], ['0', '0', 'c']] })
    drawn.push({ type: 'plot', id: plot, fn: `x^2 + ${p}*0`, xMin: -3, xMax: 3, xLabel: 'x', yLabel: 'y' })
    drawn.push({ type: 'curve', target: plot, fn: `x^2 + 1 * 0 - ${0}`, label: `c${p}` })
    drawn.push({ type: 'point', target: plot, x: 0, y: 0, name: `P${p}` })
    drawn.push({ type: 'bars', id: `b${p}`, items: [{ label: 'x', value: 1 }, { label: 'y', value: 2 }], label: 'same values' })
    drawn.push({ type: 'write', id: `w${p}`, text: `A note $x^2$` })
  }
  return drawn
}

function time(fn, iterations) {
  for (let i = 0; i < 3; i++) fn()
  const started = performance.now()
  for (let i = 0; i < iterations; i++) fn()
  return (performance.now() - started) / iterations
}

console.log('parts | actions | checkNumbers ms | checkSteps ms')
const rows = []
for (const rounds of [0, 5, 10, 20, 40]) {
  const drawn = history(rounds)
  const iterations = rounds === 0 ? 100 : rounds === 40 ? 10 : 25
  const numbers = time(() => checkNumbers(drawn, steps), iterations)
  const full = time(() => check({ drawn }), Math.max(3, Math.round(iterations / 5)))
  console.log(`${String(rounds).padStart(5)} | ${String(drawn.length).padStart(7)} | ${numbers.toFixed(3).padStart(16)} | ${full.toFixed(3).padStart(13)}`)
  rows.push({ parts: rounds, actions: drawn.length, checkNumbersMs: +numbers.toFixed(3), checkStepsMs: +full.toFixed(3) })
}

// Keep the build honest: these fixtures must not start reporting issues.
const baselineIssues = check({ drawn: history(40) })
console.log('issues on 40-part fixture:', baselineIssues.length)
writeFileSync(new URL('./numbers.json', import.meta.url), JSON.stringify({ rows, issues: baselineIssues.length }, null, 2) + '\n', 'utf8')
if (baselineIssues.length !== 1) process.exitCode = 1
