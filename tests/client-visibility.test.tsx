// @vitest-environment jsdom
/**
 * 页面可见性感知的定时器：隐藏时暂停，恢复可见时立刻补一次，清理后不再触发。
 * 除了工具本身，还用 goal-store 的兜底轮询核对真实接线（首次订阅读一次，之后每 10 秒一次）。
 */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetClientStoreForTests, useGoalState } from '../src/client/goal-store.js'
import { visibleInterval } from '../src/client/visibility.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let hidden: ReturnType<typeof vi.spyOn>

/** 模拟浏览器切到后台/最小化：改 document.hidden 并派发 visibilitychange。 */
function setHidden(value: boolean): void {
  hidden.mockReturnValue(value)
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('visibleInterval', () => {
  it('隐藏时暂停，恢复可见时立刻补一次，之后按原间隔继续', () => {
    const task = vi.fn()
    const stop = visibleInterval(task, 1000)

    // 可见时和 setInterval 一样：第一次在间隔之后，不是立刻
    expect(task).not.toHaveBeenCalled()
    vi.advanceTimersByTime(999)
    expect(task).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(task).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(2000)
    expect(task).toHaveBeenCalledTimes(3)

    // 隐藏期间一次都不触发
    setHidden(true)
    vi.advanceTimersByTime(10_000)
    expect(task).toHaveBeenCalledTimes(3)

    // 恢复可见：立刻补一次，再按原间隔继续
    setHidden(false)
    expect(task).toHaveBeenCalledTimes(4)
    vi.advanceTimersByTime(1000)
    expect(task).toHaveBeenCalledTimes(5)
    stop()
  })

  it('一开始就隐藏：不启动，恢复可见时补一次', () => {
    hidden.mockReturnValue(true)
    const task = vi.fn()
    const stop = visibleInterval(task, 1000)

    vi.advanceTimersByTime(5000)
    expect(task).not.toHaveBeenCalled()

    setHidden(false)
    expect(task).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000)
    expect(task).toHaveBeenCalledTimes(2)
    stop()
  })

  it('清理后不再触发，也不再响应可见性变化', () => {
    const task = vi.fn()
    const stop = visibleInterval(task, 1000)
    vi.advanceTimersByTime(1000)
    expect(task).toHaveBeenCalledTimes(1)

    stop()
    vi.advanceTimersByTime(5000)
    setHidden(true)
    setHidden(false)
    vi.advanceTimersByTime(5000)
    expect(task).toHaveBeenCalledTimes(1)
  })

  it('重复的可见事件不会叠加定时器', () => {
    const task = vi.fn()
    const stop = visibleInterval(task, 1000)

    setHidden(true)
    setHidden(false)
    setHidden(false)
    expect(task).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000)
    expect(task).toHaveBeenCalledTimes(2)
    stop()
  })
})

describe('goal-store 的兜底轮询', () => {
  let root: Root
  let host: HTMLElement
  let mounted: boolean
  let fetchMock: ReturnType<typeof vi.fn>

  function Probe(): null {
    useGoalState('sess-visibility')
    return null
  }

  beforeEach(() => {
    mounted = true
    fetchMock = vi.fn(async () => Response.json({ ok: true, view: null, tutorRunning: false }))
    vi.stubGlobal('fetch', fetchMock)
    host = document.body.appendChild(document.createElement('div'))
    root = createRoot(host)
  })

  afterEach(async () => {
    if (mounted) await act(async () => { root.unmount() })
    host.remove()
    resetClientStoreForTests()
    vi.unstubAllGlobals()
  })

  it('隐藏时不轮询，恢复可见时立刻补读，卸载后不再读', async () => {
    await act(async () => { root.render(<Probe />) })
    // 首次订阅读一次
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => { await Promise.resolve() })

    // 可见时每 10 秒兜底读一次
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
    expect(fetchMock).toHaveBeenCalledTimes(2)

    // 隐藏后不再轮询
    await act(async () => { setHidden(true) })
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(fetchMock).toHaveBeenCalledTimes(2)

    // 恢复可见立刻补读一次
    await act(async () => { setHidden(false); await Promise.resolve() })
    expect(fetchMock).toHaveBeenCalledTimes(3)

    // 卸载后定时器和监听都清掉
    await act(async () => { root.unmount() })
    mounted = false
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})
