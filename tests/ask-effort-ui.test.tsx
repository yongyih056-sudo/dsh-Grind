// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { httpApi } from '../src/client/lecture/api.js'
import { setBoardPrefs } from '../src/client/lecture/prefs.js'
import { Stage } from '../src/client/lecture/views/stage.js'
import { setLocale } from '../src/client/text.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const EFFORTS = [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }]
const VIEW = {
  lecture: { sessionId: 's', topic: '极限', locale: 'zh', createdAt: '2026-12-28T00:00:00.000Z' },
  segments: [{ id: 's1', seq: 1, kind: 'lesson', title: '极限', steps: [{ say: '看这里', do: { type: 'write', id: 'n', text: '越来越近' } }, { say: '就这样' }] }],
}
let root: Root
let sent: Record<string, unknown>[]
let efforts: unknown
const find = <T extends HTMLElement>(selector: string): T | null => document.querySelector<T>(selector)
const press = (selector: string): Promise<void> => act(async () => { find(selector)!.click(); await new Promise((done) => { setTimeout(done, 0) }) })

beforeEach(async () => {
  setLocale('zh')
  sent = []
  efforts = { ok: true, now: 'High', efforts: EFFORTS }
  Element.prototype.scrollTo = () => {}
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/question')) sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
    return new Response(JSON.stringify(url.includes('/efforts') ? efforts : { ok: true, view: VIEW, tutorRunning: false }), { headers: { 'content-type': 'application/json' } })
  }))
})
afterEach(async () => { await act(async () => root.unmount()); setBoardPrefs({ effort: '' }); vi.unstubAllGlobals(); document.body.innerHTML = '' })
const open = async (): Promise<void> => {
  const host = document.createElement('div')
  document.body.append(host)
  const api = httpApi('s')
  await act(async () => { root = createRoot(host); root.render(<Stage api={api} />); await new Promise((done) => { setTimeout(done, 0) }) })
  await press('[data-dt2-wb-act="play"]')
  await press('[data-dt2-wb-act="interrupt"]')
}
const pick = (): HTMLSelectElement | null => find<HTMLSelectElement>('[data-dt2-wb-effort]')

it('举手时能选推理等级，跟着问题一起送出去；选过的下次还在', async () => {
  await open()
  expect([...pick()!.options].map(({ text }) => text)).toEqual(['和上课一样（High）', 'Low', 'High', 'Max'])
  await act(async () => { pick()!.value = 'max'; pick()!.dispatchEvent(new Event('change', { bubbles: true })) })
  await press('[data-dt2-wb-way="举个例子"]')
  expect(sent.at(-1)).toMatchObject({ effort: 'max' })
  expect(JSON.parse(localStorage.getItem('dsh-diagnostic-tutor:board')!)).toMatchObject({ effort: 'max' })
})

it('没选就不带；模型不分档就不摆出来，照样能问', async () => {
  efforts = { ok: true, efforts: [] }
  await open()
  expect(pick()).toBeNull()
  await press('[data-dt2-wb-way="举个例子"]')
  expect(sent).toHaveLength(1)
  expect(sent[0]).not.toHaveProperty('effort')
})

it('以前选的那一档，现在这个模型没有：显示「和上课一样」', async () => {
  setBoardPrefs({ effort: 'ultra' })
  await open()
  expect(pick()!.value).toBe('')
})
