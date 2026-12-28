import { describe, expect, it } from 'vitest'

import { RateLimiter, Semaphore } from '../src/host/limits.js'

describe('Semaphore', () => {
  it('runs at most max tasks at once and releases on failure', async () => {
    const gate = new Semaphore(2)
    let active = 0
    let peak = 0
    const task = async (fail = false): Promise<void> => {
      active += 1
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, 5))
      active -= 1
      if (fail) throw new Error('boom')
    }
    await Promise.all([gate.run(() => task()), gate.run(() => task()), gate.run(() => task()), gate.run(() => task())])
    expect(peak).toBe(2)
    await expect(gate.run(() => task(true))).rejects.toThrow('boom')
    await gate.run(() => task())
    expect(active).toBe(0)
  })
})

describe('RateLimiter', () => {
  it('allows max hits per window and resets after the window', () => {
    const limiter = new RateLimiter(2, 1000)
    expect(limiter.allow('a', 0)).toBe(true)
    expect(limiter.allow('a', 100)).toBe(true)
    expect(limiter.allow('a', 200)).toBe(false)
    expect(limiter.allow('b', 200)).toBe(true)
    expect(limiter.allow('a', 1101)).toBe(true)
  })
})
