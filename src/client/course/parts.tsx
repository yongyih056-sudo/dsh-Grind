/** 课程里几处都用的小件：等导师、导师停下了、键盘选项。 */
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { Hero } from '../ui/hero.js'
import { visibleInterval } from '../visibility.js'
import { chooseBooks, nudge, skipIntake, useCourse } from './state.js'
import { useCourseText } from './text.js'
import type { Usual } from './text.js'

/** 导师刚被叫到时，宿主要过一小会儿才算「在忙」。停了这么久才当他真的停下了。 */
const STALL_MS = 2500
export function useStalled(): boolean {
  const { reply } = useCourse()
  const idle = reply?.tutorRunning !== true
  const [stalled, setStalled] = useState(false)
  useEffect(() => {
    if (!idle) { setStalled(false); return undefined }
    const timer = setTimeout(() => setStalled(true), STALL_MS)
    return () => clearTimeout(timer)
  }, [idle, reply?.prompted])
  return stalled || reply?.prompted === false
}

/** 等导师出题、排课。只说真知道的：在做什么、等了多久；不编进度条。停下了就给一个再叫的按钮。 */
export function Waiting({ topic, say, hint, over, onChat, children }: Usual & { readonly topic: string; readonly say: string; readonly onChat: (() => void) | undefined; readonly children?: ReactNode }): ReactNode {
  const copy = useCourseText()
  const { reply, busy, error } = useCourse()
  const stalled = useStalled()
  const [since] = useState(Date.now)
  const [now, setNow] = useState(since)
  useEffect(() => visibleInterval(() => setNow(Date.now()), 1000), [])
  const seconds = Math.floor((now - since) / 1000)
  const skip = reply?.view?.phase === 'asking' && !reply.view.asking && !!reply.view.course.basics && !reply.view.course.exam &&
    <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="skip-intake" disabled={busy} onClick={() => { void skipIntake() }}>{copy.skipIntake}</button>
  if (stalled) {
    return (
      <Hero topic={topic} say={reply?.prompted === false ? copy.noAgent : copy.stalled} data-dt2-course="stalled">
        <div className="dt2-row">
          <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-action="nudge" disabled={busy} onClick={() => { void nudge() }}>{copy.callAgain}</button>
          {skip}
          {reply?.view?.phase === 'planning' && reply.view.course.textbooks?.step === 'use' &&
            <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-action="revise-books" disabled={busy} onClick={() => void chooseBooks('revise')}>{reply.view.course.locale === 'zh' ? '重新选章节或先不用书' : 'Change chapters or skip the book'}</button>}
          {onChat && <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-wb-act="open-chat" onClick={onChat}>{copy.openChat}</button>}
        </div>
        {error && <p className="dt2-error" role="alert">{copy.failed}</p>}
      </Hero>
    )
  }
  return (
    <Hero topic={topic} say={say} building mood="think" data-dt2-course="waiting">
      <p className="dt2-wb-wait">{seconds >= 5 && <span className="dt2-wb-waited">{copy.waited(seconds)}</span>}{seconds > over ? copy.longer : hint}</p>
      {children}
      {skip}
      {skip && error && <p className="dt2-error" role="alert">{copy.failed}</p>}
    </Hero>
  )
}

/** 按 A、B、C 或 1、2、3 选。正在打字时不算。 */
export function useChoiceKeys(count: number, enabled: boolean, onPick: (index: number) => void): void {
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick })
  useEffect(() => {
    if (!enabled) return undefined
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"], button, a, [role="button"], [role="menuitem"], [role="menu"], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')) return
      // 只在题目卡片可见、焦点不在别处时响应，免得在别的面板里误答。
      const question = document.querySelector('[data-dt2-question], [data-dt2-quiz-item]')
      if (!question || question.closest('[hidden]') || question.getAttribute('aria-hidden') === 'true') return
      const active = document.activeElement
      if (active && active !== document.body && !(active instanceof HTMLElement && active.closest('[data-dt2-question], [data-dt2-quiz-item]'))) return
      const index = /^[a-e]$/i.test(event.key) ? event.key.toLowerCase().charCodeAt(0) - 97 : /^[1-5]$/.test(event.key) ? Number(event.key) - 1 : -1
      if (index < 0 || index >= count) return
      event.preventDefault()
      pick.current(index)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [count, enabled])
}
