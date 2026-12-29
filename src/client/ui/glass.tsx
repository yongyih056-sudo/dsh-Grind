/**
 * 背景：实底，还是液态玻璃。选了就一直这样，主页、课程页、白板一起变。
 *
 * 壁纸插件（dsh-wallpaper、dsh-wallpaper-engine、dsh-skin 都是）的做法是把 DSH 的底色变量改成透明，让后面的画露出来。
 * 我们的字没有底托着就看不清，所以每一页自己看一眼底色还在不在：没选过的人，有壁纸就用玻璃，没壁纸就是原来的样子；
 * 选了实底的，有壁纸也给一层实的底。不认插件的名字，只看颜色，换一个壁纸插件也一样管用。
 */
import type { ReactNode } from 'react'
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

import { GLASS_STYLES, SHEETS } from './glass-styles.js'
import { bendEdges } from './lens.js'

const KEY = 'dsh-diagnostic-tutor:glass'
/** 底色淡到这个份上，后面的画就看得见了。 */
const SEEN_THROUGH = 0.95
type Choice = 'glass' | 'solid' | null
let choice: Choice | undefined
let walled = false
const listeners = new Set<() => void>()
const tell = (): void => { for (const listener of [...listeners]) listener() }
const listen = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const read = (): Choice => {
  if (choice === undefined) try { const kept = localStorage.getItem(KEY); choice = kept === 'glass' || kept === 'solid' ? kept : null } catch { choice = null }
  return choice
}
const isGlass = (): boolean => (read() ?? (walled ? 'glass' : 'solid')) === 'glass'
const isWalled = (): boolean => walled

export function setGlass(next: boolean): void {
  choice = next ? 'glass' : 'solid'
  // 存不下来（比如无痕窗口）也没关系，这一次照样生效
  try { localStorage.setItem(KEY, choice) } catch { /* 忽略 */ }
  tell()
}
export function resetGlassForTests(): void { choice = undefined; walled = false; tell() }

/** 浏览器算出来的颜色有多实：`rgba(0, 0, 0, 0)`、`color(srgb 1 1 1 / 0.4)`。没写就是实的。 */
export function solidity(color: string): number {
  const said = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(color)?.[1] ?? /\/\s*([\d.]+%?)\s*\)$/.exec(color)?.[1]
  return said === undefined ? 1 : said.endsWith('%') ? Number.parseFloat(said) / 100 : Number(said)
}

/**
 * 每一页放一个，放在最前面。它量底色，把结果写在外面那一层上，样式照着变；没有壁纸时，它自己就是玻璃后面那片颜色。
 * 两样都用不上时，一条样式也不加。
 */
export function Backdrop(): ReactNode {
  const glass = useSyncExternalStore(listen, isGlass, () => false)
  const wall = useSyncExternalStore(listen, isWalled, () => false)
  const probe = useRef<HTMLElement | null>(null)
  const [page, setPage] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const at = probe.current
    if (!at) return undefined
    setPage(at.parentElement)
    // 要量的是外面给的底色。选了实底时，这一页自己会把它改回实的，量到自己就以为壁纸没了
    const outside = at.parentElement?.parentElement
    const look = (): void => {
      at.style.backgroundColor = (outside && getComputedStyle(outside).getPropertyValue('--dsw-alias-bg-base').trim()) || '#fff'
      const now = solidity(getComputedStyle(at).backgroundColor) < SEEN_THROUGH
      if (now !== walled) { walled = now; tell() }
    }
    look()
    // 壁纸随时能开能关。它改的是外面某一层的样式，也可能是往 head 里加一张样式表
    let frame = 0
    const later = (): void => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; look() }) }
    const watch = new MutationObserver(later)
    for (let up = outside; up; up = up.parentElement) watch.observe(up, { attributes: true })
    watch.observe(document.head, { childList: true })
    return () => { watch.disconnect(); cancelAnimationFrame(frame) }
  }, [])
  const back = glass ? 'glass' : wall ? 'solid' : null
  useLayoutEffect(() => {
    if (!page) return
    if (back) page.dataset.dt2Back = back
    else delete page.dataset.dt2Back
    page.toggleAttribute('data-dt2-wall', wall)
  }, [page, back, wall])
  useLayoutEffect(() => (page && glass ? bendEdges(page, SHEETS) : undefined), [page, glass])
  return (
    <>
      {back && <style>{GLASS_STYLES}</style>}
      <i ref={probe} hidden />
    </>
  )
}

const COPY = {
  zh: { name: '背景', solid: '实底', glass: '液态玻璃', hint: '装了壁纸时，玻璃能让壁纸透出来，字也看得清。' },
  en: { name: 'Background', solid: 'Solid', glass: 'Liquid glass', hint: 'With a wallpaper, glass lets it show through and keeps the text readable.' },
}
export function GlassSwitch({ locale }: { readonly locale: 'zh' | 'en' }): ReactNode {
  const on = useSyncExternalStore(listen, isGlass, () => false)
  const copy = COPY[locale]
  return (
    <>{copy.name}
      <div className="dt2-seg" data-at={on ? 1 : 0}>
        {([false, true] as const).map((value) => <button key={String(value)} type="button" className="dt2-seg-item" aria-pressed={on === value} data-dt2-glass={value ? 'on' : 'off'} onClick={() => setGlass(value)}>{value ? copy.glass : copy.solid}</button>)}
      </div>
      <small>{copy.hint}</small>
    </>
  )
}
