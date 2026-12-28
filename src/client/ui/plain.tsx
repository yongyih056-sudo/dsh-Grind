/** 简约模式：不要鲸鱼娘和小鲸鱼，只留封面。选了就一直这样，几处界面一起变。 */
import type { ReactNode } from 'react'
import { useSyncExternalStore } from 'react'

const KEY = 'dsh-diagnostic-tutor:plain'
let plain: boolean | undefined
const listeners = new Set<() => void>()
const subscribe = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const get = (): boolean => {
  if (plain === undefined) try { plain = localStorage.getItem(KEY) === '1' } catch { plain = false }
  return plain
}

export function setPlain(next: boolean): void {
  plain = next
  // 存不下来（比如无痕窗口）也没关系，这一次照样生效
  try { localStorage.setItem(KEY, next ? '1' : '0') } catch { /* 忽略 */ }
  for (const listener of [...listeners]) listener()
}
export const usePlain = (): boolean =>
  useSyncExternalStore(subscribe, get, () => false)

const COPY = {
  zh: { name: '界面', full: '有鲸鱼娘', plain: '简约', hint: '简约：不显示鲸鱼娘，课程封面留着。' },
  en: { name: 'Look', full: 'Whale girl', plain: 'Simple', hint: 'Simple hides the whale girl. Course covers stay.' },
}
export function PlainSwitch({ locale }: { readonly locale: 'zh' | 'en' }): ReactNode {
  const on = usePlain()
  const copy = COPY[locale]
  return (
    <>{copy.name}
      <div className="dt2-seg" data-at={on ? 1 : 0}>
        {([false, true] as const).map((value) => <button key={String(value)} type="button" className="dt2-seg-item" aria-pressed={on === value} data-dt2-plain={value ? 'on' : 'off'} onClick={() => setPlain(value)}>{value ? copy.plain : copy.full}</button>)}
      </div>
      <small>{copy.hint}</small>
    </>
  )
}
