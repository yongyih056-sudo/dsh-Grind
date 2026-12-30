/**
 * 主页问一次有没有新版。更新时 DSH 会把这个插件停掉再起来，这一页跟着没了，中间也问不到。
 * 所以点了更新就在 `sessionStorage` 记一笔，新起来的那一份看到了，就自己回到「学习」把结果说出来。
 */
import { useCallback, useEffect, useState } from 'react'

import type { UpdateView } from '../../model/update.js'
import { post, request } from '../request.js'

const EVERY_MS = 1500
/** 插件重载时可能收不到回话。到时给手动核对步骤，不猜安装结果。 */
const LIMIT_MS = 6 * 60_000
const KEY = 'yongyih056.dsh-grind.updating'

/** 点更新之前是哪一版。没在更新、或者记了太久，就没有。 */
export function updatingFrom(): string | null {
  try {
    const { from, at } = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as { from?: string; at?: number }
    return from !== undefined && Date.now() - (at ?? 0) < LIMIT_MS ? from : null
  } catch { return null }
}
function note(from: string | null): void {
  try { if (from === null) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, JSON.stringify({ from, at: Date.now() })) } catch { /* 存不了就不自己回来 */ }
}

export function useUpdate(): { readonly view: UpdateView | null; readonly phase: UpdateView['phase'] | 'done' | 'unknown'; start(): Promise<void> } {
  const [view, setView] = useState<UpdateView | null>(null)
  const [from, setFrom] = useState(updatingFrom)
  const [unknown, setUnknown] = useState(false)
  const [starting, setStarting] = useState(false)
  const running = starting || view?.phase === 'running' || (view === null && from !== null)
  useEffect(() => {
    if (unknown || starting) return undefined
    let here = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const limit = running ? setTimeout(() => {
      here = false
      note(null)
      setUnknown(true)
    }, LIMIT_MS) : undefined
    const look = async (): Promise<void> => {
      try {
        const next = await request<UpdateView>('/update', undefined, 'study')
        if (!here) return
        setView(next)
        if (next.phase !== 'running') { note(null); return }
      } catch { /* 更新时接口会暂时消失 */ }
      if (here && running) timer = setTimeout(() => void look(), EVERY_MS)
    }
    void look()
    return () => { here = false; clearTimeout(timer); clearTimeout(limit) }
  }, [running, unknown, starting])
  const start = useCallback(async () => {
    if (running || !view?.able) return
    note(view.current)
    setFrom(view.current)
    setStarting(true)
    try {
      const next = await post<UpdateView>('/update', {}, 'study')
      setView(next)
      if (next.phase !== 'running') note(null)
    } catch { setView(null) } // 插件可能先重载了，再问宿主
    finally { setStarting(false) }
  }, [view, running])
  const done = view?.phase === 'idle' && from !== null && view.current !== from
  return { view, phase: unknown ? 'unknown' : done ? 'done' : running ? 'running' : view?.phase ?? 'idle', start }
}
