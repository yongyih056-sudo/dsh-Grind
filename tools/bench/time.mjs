// Micro-benchmarks on a shared machine are noisy: a single wall-clock average
// can swing by 3x when something else is running. Take the median of several
// rounds and also report CPU time, which is far less sensitive to external load.
// This is still not a browser profiler; structural counters remain the primary
// signal for the prompt-scan and validation work.
import { performance } from 'node:perf_hooks'

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/**
 * Time a synchronous function. Returns milliseconds per call.
 * @param {() => unknown} fn
 * @param {number} iterations calls per round
 * @param {{ warmup?: number, rounds?: number, minRoundMs?: number, maxIterations?: number }} [options]
 */
export function measure(fn, iterations, { warmup = 3, rounds = 5, minRoundMs = 100, maxIterations = 5000 } = {}) {
  for (let i = 0; i < warmup; i++) fn()
  // A pilot run sizes each round so CPU time is meaningful: Windows reports
  // process CPU in ~15.6 ms ticks, so a 10 ms round would often read as zero.
  const pilotStart = performance.now()
  for (let i = 0; i < iterations; i++) fn()
  const pilotMs = (performance.now() - pilotStart) / iterations
  const actual = pilotMs > 0 ? Math.min(maxIterations, Math.max(iterations, Math.ceil(minRoundMs / pilotMs))) : iterations
  const wall = []
  const cpu = []
  for (let round = 0; round < rounds; round++) {
    const before = process.cpuUsage()
    const started = performance.now()
    for (let i = 0; i < actual; i++) fn()
    wall.push((performance.now() - started) / actual)
    const used = process.cpuUsage(before)
    cpu.push((used.user + used.system) / 1000 / actual)
  }
  return { wallMs: median(wall), cpuMs: median(cpu), iterations: actual, rounds }
}
