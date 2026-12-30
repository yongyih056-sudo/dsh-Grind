// @vitest-environment jsdom
/** 选谁来讲：DeepSeek 语音要填 API Key，没填的选不了，也说得清为什么。 */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { setBoardPrefs } from '../../src/client/lecture/prefs.js'
import { VoicePick } from '../../src/client/lecture/views/voices.js'
import { setLocale } from '../../src/client/text.js'

let root: Root
let box: HTMLElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  setLocale('zh')
  box = document.body.appendChild(document.createElement('div'))
  root = createRoot(box)
})
afterEach(async () => {
  await act(async () => root.unmount())
  box.remove()
  setBoardPrefs({ voice: '' })
  vi.unstubAllGlobals()
})
const show = async (ready: boolean, voice: string): Promise<{ label: string | undefined; locked: boolean[]; hint: string | null | undefined }> => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ ok: true, ready })))
  setBoardPrefs({ voice })
  await act(async () => { root.render(<VoicePick locale="zh" />) })
  const group = [...box.querySelectorAll('optgroup')].at(-1)
  return { label: group?.label, locked: [...(group?.querySelectorAll('option') ?? [])].map((one) => one.disabled), hint: box.querySelector('small')?.textContent }
}

it('没填 API Key：选不了，写明要先填；以前选过的，直接看到提示', async () => {
  const fresh = await show(false, '')
  expect(fresh).toMatchObject({ label: 'DeepSeek 语音（要先填 API Key）', locked: [true, true] })
  expect((await show(false, 'deepseek:stella')).hint).toContain('还没有 DeepSeek 的 API Key')
})
it('填了 API Key：和原来一样能选，写明从余额里扣', async () => {
  const ready = await show(true, 'deepseek:stella')
  expect(ready).toMatchObject({ label: 'DeepSeek 语音（用你的余额）', locked: [false, false] })
  expect(ready.hint).toContain('余额')
})

it('列出三组本地免费音色（edge-tts / NeuTTS / MOSS / Qwen3），不填 API Key 也能选', async () => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ ok: true, ready: false })))
  setBoardPrefs({ voice: '' })
  await act(async () => { root.render(<VoicePick locale="zh" />) })
  const groups = [...box.querySelectorAll('optgroup')].map((one) => one.label)
  expect(groups).toEqual(['电脑自带（免费）', 'edge-tts（免费·联网）', 'NeuTTS 本地离线（免费）', 'MOSS-TTS-Nano 本地离线（免费）', 'Qwen3-TTS 本地离线（免费）', 'DeepSeek 语音（要先填 API Key）'])
  const values = [...box.querySelectorAll('option')].map((one) => one.value)
  expect(values).toContain('edge:xiaoxiao')
  expect(values).toContain('neutts:mei')
  expect(values).toContain('moss:xiaoyu')
  expect(values).toContain('qwen3:vivian')
  expect([...box.querySelectorAll('optgroup')].slice(1, 5).flatMap((one) => [...one.querySelectorAll('option')]).every((one) => !one.disabled)).toBe(true)
})
