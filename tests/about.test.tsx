// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { About } from '../src/client/study/about.js'
import { setLocale } from '../src/client/text.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

it('设置里不再露出 GitHub、群码或开源入口', async () => {
  setLocale('zh')
  // jsdom 没有 showModal 和 close
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const click = (name: string) => act(async () => document.querySelector<HTMLElement>(`[data-dt2-action="${name}"]`)!.click())
  await act(async () => root.render(<About />))
  expect(document.querySelector('dialog')).toBeNull()
  await click('about')
  const dialog = document.querySelector('dialog')!
  expect(dialog).not.toBeNull()
  expect(dialog.querySelector('a[href*="github"]')).toBeNull()
  expect(dialog.querySelector('.dt2-about-group')).toBeNull()
  expect(dialog.textContent).not.toMatch(/GitHub|微信群|开源|issue|更新记录/i)
  await click('close-about')
  expect(document.querySelector('dialog')).toBeNull()
  await act(async () => root.unmount())
})

it.each(['offline', 'running'])('更新途中重新挂载，长期 %s 也能结束等候并看到手动确认步骤', async condition => {
  vi.useFakeTimers()
  setLocale('zh')
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  const key = 'yongyih056.dsh-grind.updating'
  sessionStorage.setItem(key, JSON.stringify({ from: '0.3.3', at: Date.now() }))
  const send = vi.fn(async () => {
    if (condition === 'offline') throw new Error('unavailable')
    return Response.json({ ok: true, current: '0.3.3', latest: '0.3.4', phase: 'running', able: true })
  })
  vi.stubGlobal('fetch', send)
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  try {
    await act(async () => root.render(<About />))
    expect(document.querySelector('.dt2-about-update h3')?.textContent).toBe('正在更新')
    await act(async () => void await vi.advanceTimersByTimeAsync(361_000))
    expect(document.querySelector('.dt2-about-update')?.textContent).toContain('检查版本')
    expect(document.querySelector('[data-dt2-action="update"]')).toBeNull()
    expect(sessionStorage.getItem(key)).toBeNull()
    send.mockClear()
    await act(async () => void await vi.advanceTimersByTimeAsync(10_000))
    expect(send).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    sessionStorage.removeItem(key)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
