/**
 * 样式只往文档里放一份：同一段 CSS 被很多张卡片、很多个根同时用到时，
 * 引用计数到零才移除。避免每张卡片各带一份 25 KB 的样式表。
 */
import { useInsertionEffect } from 'react'

const sheets = new Map<string, { el: HTMLStyleElement; count: number }>()

export function Style({ css }: { readonly css: string }): null {
  useInsertionEffect(() => {
    if (typeof document === 'undefined') return
    let entry = sheets.get(css)
    if (!entry) {
      const el = document.createElement('style')
      el.setAttribute('data-dt2-style', '')
      el.textContent = css
      document.head.append(el)
      entry = { el, count: 0 }
      sheets.set(css, entry)
    }
    entry.count += 1
    return () => {
      const current = sheets.get(css)
      if (!current) return
      current.count -= 1
      if (current.count <= 0) {
        current.el.remove()
        sheets.delete(css)
      }
    }
  }, [css])
  return null
}
