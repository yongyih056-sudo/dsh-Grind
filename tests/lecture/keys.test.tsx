// @vitest-environment jsdom
/** 听课的快捷键：点一下是下一步，按住是快进；打字和拖滑块时不管。简约模式不出现鲸鱼娘。 */
import type { ReactNode } from 'react'
import { act, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { LecturePlayer } from '../../src/client/lecture/player.js'
import { useKeys } from '../../src/client/lecture/views/keys.js'
import { setPlain } from '../../src/client/ui/plain.js'
import { ThingArt } from '../../src/client/ui/things.js'
import { CheerFigure, TutorFace, TutorReaction } from '../../src/client/ui/tutor.js'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let mounted: Root | undefined
function render(node: ReactNode) {
  const container = document.body.appendChild(document.createElement('div'))
  const root = (mounted = createRoot(container))
  act(() => root.render(node))
  return { container, rerender: (next: ReactNode) => act(() => root.render(next)) }
}
const cleanup = (): void => { act(() => mounted?.unmount()); document.body.innerHTML = '' }
const fire = (at: EventTarget, event: Event): void => { act(() => { at.dispatchEvent(event) }) }
const fireEvent = {
  keyDown: (at: EventTarget, init: KeyboardEventInit) => fire(at, new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })),
  keyUp: (at: EventTarget, init: KeyboardEventInit) => fire(at, new KeyboardEvent('keyup', { bubbles: true, ...init })),
}

const view = { phase: 'playing', hasNext: true, rate: 1.25 }
const player = { getView: () => view, skip: vi.fn(), back: vi.fn(), pause: vi.fn(), setRate: vi.fn((rate: number) => { view.rate = rate }) }
const play = vi.fn()
function Desk({ blocked = false }: { readonly blocked?: boolean }) {
  const root = useRef<HTMLDivElement | null>(null)
  const { fast, press } = useKeys({ root, player: player as unknown as LecturePlayer, blocked, play, usual: useRef<number | null>(null) })
  return <div ref={root} data-fast={fast ?? undefined} {...press}><p>板书</p><input /><button type="button">按钮</button></div>
}
beforeEach(() => { vi.useFakeTimers(); Object.assign(view, { phase: 'playing', rate: 1.25 }) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); act(() => setPlain(false)) })
const wait = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms) }) }

it('点一下右键是下一步，按住是快进，松开恢复原来的语速，不会再跳一步', () => {
  render(<Desk />)
  fireEvent.keyDown(document.body, { key: 'ArrowRight' }); wait(100); fireEvent.keyUp(document.body, { key: 'ArrowRight' })
  expect([player.skip.mock.calls.length, player.setRate.mock.calls.length]).toEqual([1, 0])
  fireEvent.keyDown(document.body, { key: 'ArrowRight' }); wait(400)
  fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })
  expect(view.rate).toBe(2)
  fireEvent.keyUp(document.body, { key: 'ArrowRight' })
  expect([view.rate, player.skip.mock.calls.length]).toEqual([1.25, 1])
})
it('切走窗口也会恢复；停着的时候按住不会变快', () => {
  render(<Desk />)
  fireEvent.keyDown(document.body, { key: 'ArrowRight' }); wait(400); fire(window, new Event('blur'))
  expect(view.rate).toBe(1.25)
  view.phase = 'paused'
  fireEvent.keyDown(document.body, { key: 'ArrowRight' }); wait(400)
  expect(view.rate).toBe(1.25)
})
it('空格和左键管用；打字、焦点在按钮上、正在圈画时不管，按钮上的左右键照样管', () => {
  const { container, rerender } = render(<Desk />)
  fireEvent.keyDown(document.body, { key: ' ' }); fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
  expect([player.pause.mock.calls.length, player.back.mock.calls.length]).toEqual([1, 1])
  for (const key of [' ', 'ArrowLeft']) fireEvent.keyDown(container.querySelector('input')!, { key })
  fireEvent.keyDown(container.querySelector('button')!, { key: ' ' })
  fireEvent.keyDown(document.body, { key: 'ArrowLeft', metaKey: true })
  expect([player.pause.mock.calls.length, player.back.mock.calls.length]).toEqual([1, 1])
  fireEvent.keyDown(container.querySelector('button')!, { key: 'ArrowLeft' })
  expect(player.back).toHaveBeenCalledTimes(2)
  rerender(<Desk blocked />)
  fireEvent.keyDown(document.body, { key: ' ' })
  expect(player.pause).toHaveBeenCalledTimes(1)
})
it('鼠标点过按钮再按空格，是播放和暂停，不是又按一次那个按钮；用 Tab 走到按钮上才是按它', () => {
  const { container } = render(<><Desk /><header><button type="button">顶栏</button></header><div role="dialog"><button type="button">框里</button></div></>)
  const [inside, bar, boxed] = Array.from(container.querySelectorAll('button')) as unknown as [HTMLElement, HTMLElement, HTMLElement]
  const own = vi.fn()
  inside.addEventListener('keydown', own)
  const space = (at: Element): boolean[] => (['keydown', 'keyup'] as const).map((type) => {
    const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, key: ' ' })
    fire(at, event)
    return event.defaultPrevented
  })
  const pointAt = (at: Element) => fire(at, Object.assign(new MouseEvent('pointerdown', { bubbles: true, button: 0 }), { isPrimary: true }))
  for (const at of [inside, bar]) { pointAt(at); expect(space(at)).toEqual([true, true]) }
  expect([player.pause.mock.calls.length, own.mock.calls.length]).toEqual([2, 0])
  // 弹出来的框、正在打的字，还是它们自己的
  for (const at of [boxed, container.querySelector('input')!]) { pointAt(at); expect(space(at)).toEqual([false, false]) }
  pointAt(inside); fireEvent.keyDown(inside, { key: 'Tab' })
  expect(space(inside)).toEqual([false, false])
  expect([player.pause.mock.calls.length, own.mock.calls.length]).toEqual([2, 2])
})
it('按住板书快进；手一挪就是在选字，不快进；按钮上不算', () => {
  const { container } = render(<Desk />)
  const at = container.querySelector('p')!
  const down = (el: Element) => fire(el, Object.assign(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 }), { isPrimary: true }))
  down(at); wait(600)
  expect(view.rate).toBe(2)
  fire(window, new MouseEvent('pointerup'))
  expect(view.rate).toBe(1.25)
  down(at); fire(window, new MouseEvent('pointermove', { clientX: 40, clientY: 10 })); wait(600)
  down(container.querySelector('button')!); wait(600)
  expect(view.rate).toBe(1.25)
})
it('简约模式：头像、反应、立绘都不出现，在想的时候留个点，小图上的鲸鱼盖掉', () => {
  const { container } = render(<><TutorFace mood="talk" /><TutorFace mood="think" /><TutorReaction kind="right" /><CheerFigure turn={0} /><svg><ThingArt thing="cpu" x={0} y={0} /><ThingArt thing="sun" x={0} y={0} /></svg></>)
  expect([container.querySelectorAll('img').length > 3, container.querySelectorAll('path').length]).toEqual([true, 0])
  act(() => setPlain(true))
  expect([container.querySelectorAll('img').length, container.querySelectorAll('.dt2-thinking').length, container.querySelectorAll('path').length]).toEqual([0, 1, 1])
  expect(localStorage.getItem('dsh-diagnostic-tutor:plain')).toBe('1')
})
