// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { ModelButton } from '../src/client/study/model.js'
import { setLocale } from '../src/client/text.js'
import type { ModelChoices, OwnModel } from '../src/model/own-model.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const K3: OwnModel = { provider: 'kimi', model: 'k3', name: 'Kimi K3' }
const CHOICES: ModelChoices = {
  own: null, gone: false, dsh: { name: 'Flash' },
  groups: [
    { id: 'ds', name: 'DeepSeek', models: [{ id: 'flash', name: 'Flash', efforts: [] }] },
    { id: 'kimi', name: 'Kimi', models: [{ id: 'k3', name: 'Kimi K3', efforts: [{ id: 'high', name: 'High' }, { id: 'max', name: 'Max' }] }] },
  ],
}
let choices: ModelChoices | null
let own: OwnModel | null
let posted: unknown[]
let refuse: string | undefined
const root = { current: createRoot(document.createElement('div')) }

beforeEach(async () => {
  setLocale('zh');
  [choices, own, posted, refuse] = [CHOICES, null, [], undefined]
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { own: OwnModel | null }
      posted.push(body.own)
      if (refuse) return Response.json({ ok: false, error: { code: refuse } }, { status: 409 })
      own = body.own && { ...body.own, name: body.own.model === 'k3' ? 'Kimi K3' : 'Flash' }
      return Response.json({ ok: true, own })
    }
    if (url.endsWith('/choices')) return choices ? Response.json({ ok: true, ...choices, own }) : Response.json({ ok: false }, { status: 500 })
    return Response.json({ ok: true, own })
  }))
  root.current = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(async () => { await act(async () => root.current.unmount()); document.body.replaceChildren(); vi.unstubAllGlobals() })

const $ = <T extends HTMLElement>(selector: string): T => { const el = document.querySelector<T>(selector); if (!el) throw new Error(`no ${selector}`); return el }
const show = () => act(async () => root.current.render(<ModelButton />))
const open = () => act(async () => $('[data-dt2-action="model"]').click())
const choose = (name: string, value: string) => act(async () => {
  const select = $<HTMLSelectElement>(`[data-dt2-input="${name}"]`)
  select.value = value
  select.dispatchEvent(new Event('change', { bubbles: true }))
})
const at = (provider: string, model: string): string => JSON.stringify([provider, model])

it('选一个就存上，再选档位；换模型时档位回到默认；能改回跟着 DSH', async () => {
  await show()
  expect($('[data-dt2-action="model"]').textContent).toBe('模型：跟着 DSH')
  await open()
  expect($<HTMLSelectElement>('[data-dt2-input="model"]').selectedOptions[0]!.textContent).toBe('跟着 DSH（现在是 Flash）')
  expect(document.querySelector('[data-dt2-input="effort"]')).toBeNull()

  await choose('model', at('kimi', 'k3'))
  await choose('effort', 'max')
  expect($('[role="status"]').textContent).toBe('已经换好了。')
  expect($('[data-dt2-action="model"]').textContent).toBe('模型：Kimi K3')
  await choose('model', at('ds', 'flash'))
  await choose('model', '')
  expect(posted).toEqual([{ provider: 'kimi', model: 'k3' }, { provider: 'kimi', model: 'k3', reasoningEffort: 'max' }, { provider: 'ds', model: 'flash' }, null])
  expect($('[data-dt2-action="model"]').textContent).toBe('模型：跟着 DSH')
})

it('选过的用不了了，写明是哪一个，让他换', async () => {
  own = { ...K3, provider: 'left' }
  choices = { ...CHOICES, gone: true }
  await show()
  await open()
  expect($<HTMLSelectElement>('[data-dt2-input="model"]').selectedOptions[0]!.textContent).toBe('Kimi K3（现在用不了）')
  expect($('[role="status"]').textContent).toContain('请换一个')
  await choose('model', at('ds', 'flash'))
  expect($('[role="status"]').textContent).toBe('已经换好了。')
})

it('没读到、没存上都说出来，能再试', async () => {
  choices = null
  await show()
  await open()
  expect($('[role="status"]').textContent).toBe('没读到有哪些模型。')
  choices = CHOICES
  await act(async () => $('.dt2-model > .dt2-btn').click())
  refuse = 'internal'
  await choose('model', at('kimi', 'k3'))
  expect($('[role="status"]').textContent).toBe('没存上，请再选一次。')
  expect($<HTMLSelectElement>('[data-dt2-input="model"]').value).toBe('')
})
