/** 对话里显示导师写了哪段板书。只显示一行，内容看白板。 */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'

import { Cover } from '../../ui/cover.js'
import { TutorFace } from '../../ui/tutor.js'
import { STYLES } from '../styles.js'
import { useText } from '../text.js'
import { Style } from '../../ui/style.js'

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined
function json(text: unknown): Record<string, unknown> | undefined {
  if (typeof text !== 'string' || !text.trim().startsWith('{')) return record(text)
  try { return record(JSON.parse(text)) } catch { return undefined }
}

/** 工具返回的那段 JSON。还没返回、或者不是 JSON 就没有。 */
export function resultOf({ phase, block }: { readonly [key: string]: unknown }): Record<string, unknown> | undefined {
  const content = record(block)?.content
  return String(phase ?? '') === 'result' && Array.isArray(content) ? content.map((item) => json(record(item)?.text)).find(Boolean) : undefined
}

export function ToolCard(props: PropsRuntime<'tool.call.toolview'> & { readonly onOpen: () => void }): ReactNode {
  const copy = useText()
  const phase = String(props.phase ?? '')
  const result = resultOf(props)
  let label = copy.cardBusy
  if (phase === 'result') {
    const title = String(result?.title ?? '')
    label = result?.ok !== true ? copy.cardFailed : result.correction === true ? copy.cardFix(title) : result.kind === 'answer' ? copy.cardAnswer(title) : copy.card(title)
  }
  return (
    <div className="dt2-wb-toolcard" data-dt2-wb-toolcard={result?.ok === true ? 'ok' : phase === 'result' ? 'rejected' : 'busy'}>
      <Style css={STYLES} />
      {result?.ok === true ? <Cover title={String(result.title ?? '')} /> : <TutorFace mood={phase === 'result' ? 'calm' : 'think'} size={24} />}
      <span>{label}</span>
      {result?.ok === true && <button type="button" className="dt2-btn" onClick={props.onOpen}>{copy.openBoard}</button>}
    </div>
  )
}

/** 导师听学习者讲了一遍。逐句标的在白板上看，这里只说有几处。 */
export function ListenToolCard(props: PropsRuntime<'tool.call.toolview'> & { readonly onOpen: () => void }): ReactNode {
  const copy = useText()
  const done = String(props.phase ?? '') === 'result'
  const result = resultOf(props)
  const ok = result?.ok === true
  return (
    <div className="dt2-wb-toolcard" data-dt2-wb-toolcard={ok ? 'ok' : done ? 'rejected' : 'busy'}>
      <Style css={STYLES} />
      <TutorFace mood={done ? 'calm' : 'think'} size={24} />
      <span>{ok ? copy.toolHeard(Number(result.right), Number(result.left)) : done ? copy.toolUnheard : copy.toolHearing}</span>
      {ok && <button type="button" className="dt2-btn" onClick={props.onOpen}>{copy.openBoard}</button>}
    </div>
  )
}

/** 导师去找图了。找到几张只说一声，挑中的那张在白板上看。 */
export function PictureToolCard(props: PropsRuntime<'tool.call.toolview'>): ReactNode {
  const copy = useText()
  const done = String(props.phase ?? '') === 'result'
  const found = resultOf(props)?.results
  const count = Array.isArray(found) ? found.length : 0
  return (
    <div className="dt2-wb-toolcard" data-dt2-wb-toolcard={done ? 'ok' : 'busy'}>
      <Style css={STYLES} />
      <TutorFace mood={done ? 'calm' : 'think'} size={24} />
      <span>{!done ? copy.photoSearching : count > 0 ? copy.photoFound(count) : copy.photoNone}</span>
    </div>
  )
}
