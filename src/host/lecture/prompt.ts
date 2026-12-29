/** 只在正上着课的会话里加讲课协议和当前进度；叫醒导师也在这里。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { SystemPrompt } from '@deepseek-ai/dsh-system-prompt'

import { stateSummary } from '../../model/lecture/guide.js'
import type { LectureView } from '../../model/lecture/types.js'
import { demosFor } from './demos.js'
import type { Desk, Waits } from './desk.js'
import type { AskEfforts } from './effort.js'
import { LECTURE_PROTOCOL } from './protocol.js'
import type { LectureStore } from './store.js'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap { 'whiteboard-lecture': { readonly kind: 'whiteboard-lecture' } }
}

export function registerPrompt(
  systemPrompt: Pick<SystemPrompt, 'section' | 'context'>, store: LectureStore, isActive: (sessionId: string) => boolean = () => true,
): () => void {
  const viewOf = (assembly: { agent?: { id?: unknown } | undefined }): LectureView | undefined => {
    const id = String(assembly.agent?.id ?? '')
    return isActive(id) ? store.view(id) : undefined
  }
  const disposeSection = systemPrompt.section({
    name: 'whiteboard-lecture:protocol', order: 660, interpolate: false,
    text: (assembly) => (viewOf(assembly) ? LECTURE_PROTOCOL : ''),
  })
  const disposeContext = systemPrompt.context({
    name: 'whiteboard-lecture:state', order: 260, interpolate: false,
    text: (assembly) => { const view = viewOf(assembly); return view ? stateSummary(view, undefined, false) + demosFor(view, undefined, undefined) : '' },
  })
  return () => { disposeContext(); disposeSection() }
}

export interface WakeResult { readonly prompted: boolean; readonly reason?: string }

export const isRunning = (ctx: Context, sessionId: string): boolean => ctx.get('agents')?.get(sessionId as never)?.status === 'running'

/** 学习者正干等着这件事：举手、写了回答、刚点开一节课。不写就是不急，比如请导师提前备下一段。 */
export type { Waits }
/**
 * `steer`：导师闲着就开始，正忙就在它下一步插进去。
 * 光插进去不够：它手头那一段要整个写完才算一步，学习者举了手也得干等。所以他等着的事来了，手头只是提前备课的，先停下（`desk` 分得清）。
 * 它正忙的是另一种模式的事时改用 `followup`，等那一轮结束、换成讲课规则以后再说。
 */
export function wake(ctx: Context, sessionId: string, text: string, { midTurn = true, waits, desk, efforts }: { readonly midTurn?: boolean; readonly waits?: Waits | undefined; readonly desk?: Desk; readonly efforts?: AskEfforts | undefined } = {}): WakeResult {
  const agent = ctx.get('agents')?.get(sessionId as never)
  if (!agent) return { prompted: false, reason: 'no-live-agent' }
  // 上一问已经答完了、等级还没换回来的（比如中途关过 DSH），先换回来
  efforts?.settle(sessionId)
  const message = createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'whiteboard-lecture' } })
  const yields = waits !== undefined && desk?.wait(sessionId, waits) === true
  if (midTurn && yields && agent.status === 'running') {
    desk!.stopped(sessionId)
    // 排着队的别的话都留着。停稳以后，宿主自己接着做新来的这件
    agent.cancel({ kind: 'user' }, { keepInbox: true })
  }
  if (midTurn) agent.steer(message)
  else agent.followup(message)
  return { prompted: true }
}
