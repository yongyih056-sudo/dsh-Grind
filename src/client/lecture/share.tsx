/** 「存成文件」：把一节课做成一个网页文件，不装 DSH 的人双击就能听。 */
import type { ReactNode } from 'react'
import { useState } from 'react'

import { coverData } from '../ui/cover.js'
import { Icon } from '../ui/icons.js'
import { useText } from './text.js'

/** 图片多的课要多等一会儿。 */
const WAIT_MS = 30_000
/** 文件名里不能有的字符换成空格，太长就截短。 */
export const fileName = (title: string): string => `${title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 60) || 'lesson'}.html`

async function pageOf(key: string, topic: string): Promise<Blob> {
  const cover = await coverData(topic)
  const reply = await fetch('/diagnostic-tutor/share/lesson', {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(WAIT_MS),
    body: JSON.stringify({ key, ...(cover ? { cover } : {}) }),
  })
  if (!reply.ok) throw new Error(`HTTP ${reply.status}`)
  return new Blob([await reply.arrayBuffer()], { type: 'text/html' })
}

/** `lessonKey`：哪一堂课；`title`：课名，也是文件名。 */
export function ShareButton({ lessonKey, title }: { readonly lessonKey: string; readonly title: string }): ReactNode {
  const copy = useText()
  const [state, setState] = useState<'idle' | 'busy' | 'made' | 'failed'>('idle')
  const save = async (): Promise<void> => {
    setState('busy')
    try {
      const href = URL.createObjectURL(await pageOf(lessonKey, title))
      Object.assign(document.createElement('a'), { href, download: fileName(title) }).click()
      // 浏览器取走之前不能收回
      setTimeout(() => URL.revokeObjectURL(href), 60_000)
      setState('made')
    } catch { setState('failed') }
  }
  return (
    <span className="dt2-wb-share" data-dt2-share={state}>
      <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-wb-act="share" title={copy.shareHint} disabled={state === 'busy'} onClick={() => { void save() }}><Icon name="file" size={16} />{state === 'busy' ? copy.sharing : copy.share}</button>
      {state === 'made' && <small role="status">{copy.shareMade}</small>}
      {state === 'failed' && <small role="alert">{copy.shareFailed}</small>}
    </span>
  )
}
