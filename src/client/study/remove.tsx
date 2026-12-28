/** 删掉一个主题：先问一句，删完能马上撤销；「最近删除」里还能放回来，或者彻底删掉。 */
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { useEffect, useId, useRef, useState } from 'react'

import { daysKept } from '../../model/kept.js'
import type { StudyTopic } from '../../model/study.js'
import { STYLES } from '../styles.js'
import { Icon } from '../ui/icons.js'
import { loadRecall } from './recall-state.js'
import { eraseTopic, forgetRemoved, goHome, removeTopic, restoreTopic, useStudy } from './state.js'
import { STUDY_STYLES } from './styles.js'
import { useStudyText } from './text.js'
import { Style } from '../ui/style.js'

/** 删掉的不再问，放回来的接着问：回顾要重读一次。 */
const settled = async (done: Promise<boolean>): Promise<boolean> => { const ok = await done; void loadRecall(); return ok }
const putBack = (sessionId: string): void => { void settled(restoreTopic(sessionId)) }

/** 点到外面、按 Esc 就收起来。 */
export function useDismiss(open: boolean, close: () => void): { current: HTMLDivElement | null } {
  const root = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open) return undefined
    const away = (event: PointerEvent): void => { if (!root.current?.contains(event.target as Node)) close() }
    const escape = (event: KeyboardEvent): void => { if (event.key === 'Escape') close() }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape) }
  }, [open])
  return root
}

/** 问一句再删。`forever`：已经在「最近删除」里，这次是真的没有了。 */
export function RemoveAsk({ topic, forever = false, onClose, onRemoved }: { readonly topic: StudyTopic; readonly forever?: boolean; readonly onClose: () => void; readonly onRemoved?: () => void }): ReactNode {
  const copy = useStudyText().removing
  const [state, setState] = useState<'asking' | 'busy' | 'failed'>('asking')
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => { previous?.focus?.() }
  }, [])
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); return }
    if (event.key !== 'Tab') return
    const focusable = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])]
    if (focusable.length === 0) return
    const first = focusable[0]!
    const last = focusable[focusable.length - 1]!
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
  // 上一次删除的「撤销」还摆在底下，会盖住这里的按钮
  useEffect(forgetRemoved, [])
  const go = async (): Promise<void> => {
    setState('busy')
    if (await settled((forever ? eraseTopic : removeTopic)(topic.sessionId))) { onClose(); onRemoved?.() } else setState('failed')
  }
  return (
    <div ref={box} className="dt2-remove-ask" role="alertdialog" aria-labelledby={id} data-dt2-remove-ask={forever ? 'forever' : 'bin'} onKeyDown={onKeyDown}>
      <b id={id}>{forever ? copy.askForever(topic.title) : copy.ask(topic.title)}</b>
      <p>{forever ? copy.foreverNote : copy.note(topic.mode)}</p>
      {state === 'failed' && <p className="dt2-error" role="alert">{copy.failed}</p>}
      <div className="dt2-row">
        <button type="button" className="dt2-btn dt2-btn-danger" data-dt2-action="remove-yes" disabled={state === 'busy'} onClick={() => { void go() }}>{forever ? copy.yesForever : copy.yes}</button>
        <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="remove-no" autoFocus onClick={onClose}>{copy.no}</button>
      </div>
    </div>
  )
}

/** 课程页最下面的「删除这门课」。删完回主页，那里能撤销。 */
export function RemoveHere({ topic }: { readonly topic: StudyTopic }): ReactNode {
  const copy = useStudyText().removing
  const [asking, setAsking] = useState(false)
  const root = useDismiss(asking, () => setAsking(false))
  // 问话长出来，别掉到窗口下面去
  useEffect(() => { if (asking) root.current?.scrollIntoView?.({ block: 'nearest' }) }, [asking])
  return (
    <div ref={root} className="dt2-remove">
      {asking ? <RemoveAsk topic={topic} onClose={() => setAsking(false)} onRemoved={goHome} />
        : <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="remove" onClick={() => setAsking(true)}><Icon name="trash" size={16} />{copy.here}</button>}
    </div>
  )
}

/** 「最近删除」里的一行。打不开，只能放回来或者彻底删掉。 */
export function GoneRow({ topic }: { readonly topic: StudyTopic }): ReactNode {
  const copy = useStudyText().removing
  const [asking, setAsking] = useState(false)
  const root = useDismiss(asking, () => setAsking(false))
  return (
    <li className="dt2-topic dt2-topic-gone" data-dt2-gone={topic.sessionId}>
      <span className="dt2-topic-title">{topic.title}</span>
      <small>{copy.left(Math.max(1, daysKept(topic.deletedAt ?? '')))}</small>
      <button type="button" className="dt2-btn" data-dt2-action="restore" onClick={() => putBack(topic.sessionId)}><Icon name="refresh" size={16} />{copy.back}</button>
      <div ref={root} className="dt2-row-ask">
        <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" aria-expanded={asking} aria-label={copy.foreverOf(topic.title)} title={copy.yesForever} data-dt2-action="erase" onClick={() => setAsking(!asking)}><Icon name="trash" size={16} /></button>
        {asking && <div className="dt2-menu"><RemoveAsk topic={topic} forever onClose={() => setAsking(false)} /></div>}
      </div>
    </li>
  )
}

const SHOWN_MS = 10_000
/** 刚删完，底下留一条，点一下就撤销。 */
export function JustRemoved(): ReactNode {
  const copy = useStudyText().removing
  const { removed, topics } = useStudy()
  const topic = removed === null ? undefined : topics[removed]
  useEffect(() => {
    if (removed === null) return undefined
    const timer = setTimeout(forgetRemoved, SHOWN_MS)
    return () => clearTimeout(timer)
  }, [removed])
  if (!topic?.deletedAt) return null
  return (
    <div className="dt2-removed" role="status">
      <Icon name="trash" size={16} />
      <span>{copy.done(topic.title)}</span>
      <button type="button" className="dt2-btn-link" data-dt2-action="undo-remove" onClick={() => putBack(topic.sessionId)}>{copy.undo}</button>
    </div>
  )
}

/** 从别处打开了一段对话，它那门课已经删掉了：说清楚，也能放回来。 */
export function GoneBoard({ topic }: { readonly topic: StudyTopic }): ReactNode {
  const copy = useStudyText().removing
  return (
    <div className="dt2-gone-board" data-dt2-root="gone">
      <Style css={STYLES + STUDY_STYLES} />
      <p>{copy.goneBoard(topic.title, Math.max(1, daysKept(topic.deletedAt ?? '')))}</p>
      <button type="button" className="dt2-btn" data-dt2-action="restore" onClick={() => putBack(topic.sessionId)}><Icon name="refresh" size={16} />{copy.back}</button>
    </div>
  )
}
