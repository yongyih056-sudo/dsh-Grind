// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { Backdrop, GlassSwitch, resetGlassForTests, solidity } from '../src/client/ui/glass.js'
import { edgeAt } from '../src/client/ui/lens.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
const page = (): HTMLElement => document.querySelector<HTMLElement>('[data-dt2-root]')!
const press = (which: 'on' | 'off') => act(async () => document.querySelector<HTMLElement>(`[data-dt2-glass="${which}"]`)!.click())
/** jsdom 不会算变量，这里替它往上找。选了实底时，我们自己的样式会在这一页上把底色改回实的。 */
const BASE = '--dsw-alias-bg-base'
const baseAt = (at: Element | null): string => (!at ? '#fff' : at instanceof HTMLElement && at.dataset.dt2Back === 'solid' ? '#fff' : (at as HTMLElement).style.getPropertyValue(BASE) || baseAt(at.parentElement))
const real = globalThis.getComputedStyle
beforeEach(() => {
  localStorage.clear()
  resetGlassForTests()
  globalThis.getComputedStyle = ((at: HTMLElement) => {
    const said = at.style.backgroundColor.startsWith('var(') ? baseAt(at) : at.style.backgroundColor
    return { backgroundColor: said === 'transparent' ? 'rgba(0, 0, 0, 0)' : 'rgb(255, 255, 255)', getPropertyValue: () => baseAt(at) }
  }) as unknown as typeof getComputedStyle
  root = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(async () => {
  await act(async () => root.unmount())
  globalThis.getComputedStyle = real
  document.body.replaceChildren()
  document.body.removeAttribute('style')
})
const show = () => act(async () => root.render(<div data-dt2-root=""><Backdrop /><GlassSwitch locale="zh" /></div>))
/** 壁纸插件在 body 上改了变量，等下一帧看过。 */
const wallpaper = (on: boolean) => act(async () => {
  document.body.style.setProperty(BASE, on ? 'transparent' : '')
  await new Promise((done) => setTimeout(done, 40))
})

it('浏览器写颜色的几种写法都认得出有多实', () => {
  expect(solidity('rgb(255, 255, 255)')).toBe(1)
  expect(solidity('rgba(0, 0, 0, 0)')).toBe(0)
  expect(solidity('color(srgb 1 1 1 / 0.4)')).toBe(0.4)
  expect(solidity('oklch(0.9 0.1 20 / 35%)')).toBe(0.35)
})

it('没装壁纸、也没选过的人，和原来一模一样', async () => {
  await show()
  expect(page().dataset.dt2Back).toBeUndefined()
  expect(document.querySelector('style')).toBeNull()
  expect(document.querySelector('[data-dt2-glass="off"]')?.getAttribute('aria-pressed')).toBe('true')
})

it('没选过时跟着壁纸走：打开就换成玻璃，关掉就换回来', async () => {
  await show()
  await wallpaper(true)
  expect(page().dataset.dt2Back).toBe('glass')
  expect(page().hasAttribute('data-dt2-wall')).toBe(true)
  await wallpaper(false)
  expect(page().dataset.dt2Back).toBeUndefined()
})

it('选过就听他的：有壁纸也能要实底，没壁纸也能要玻璃，下次打开还是这样', async () => {
  await show()
  await wallpaper(true)
  await press('off')
  expect(page().dataset.dt2Back).toBe('solid')
  expect(localStorage.getItem('dsh-diagnostic-tutor:glass')).toBe('solid')
  // DSH 外层随便动一下，不能把自己铺的底当成壁纸关了
  await act(async () => { document.body.dataset.any = '1'; await new Promise((done) => setTimeout(done, 40)) })
  expect(page().dataset.dt2Back).toBe('solid')
  await wallpaper(false)
  expect(page().dataset.dt2Back).toBeUndefined()
  await press('on')
  expect(page().dataset.dt2Back).toBe('glass')
  resetGlassForTests()
  await wallpaper(false)
  expect(page().dataset.dt2Back).toBe('glass')
})

it('玻璃的边朝最近的那条边折，中间不折', () => {
  expect(edgeAt(2, 50, 200, 100, 20)).toMatchObject({ nx: -1, ny: 0, deep: 2 })
  expect(edgeAt(100, 97, 200, 100, 20)).toMatchObject({ nx: 0, ny: 1, deep: 3 })
  const corner = edgeAt(195, 5, 200, 100, 20)
  expect(corner.nx).toBeGreaterThan(0)
  expect(corner.ny).toBeLessThan(0)
  expect(edgeAt(100, 50, 200, 100, 20).deep).toBe(50)
})
