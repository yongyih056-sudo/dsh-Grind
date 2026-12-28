/**
 * 方案 D 共用底座：把需要脱离回合折叠的导师工具卡片注册成 `groupTree: 'turn'` 的独立对话行。
 *
 * - 供 `question-row.tsx`（`tutor_ask`）与 `blueprint-row.tsx`（`tutor_blueprint`）共用。
 * - 通过子 `ctx.inject(['uiConversation'], ...)` 可选挂接：宿主不提供 `uiConversation` 时，
 *   主插件照常启用，对应 `useActive()` 保持 `false`，由 `tool.call.toolview` 退回渲染完整卡片。
 * - 仅用 `import type` 引用 `@deepseek-ai/*`，不拉入宿主运行时。
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'
import { useSyncExternalStore } from 'react'

import type {
  ConversationEventLike,
  ConversationMatchResult,
  ConversationNodeContext,
  ConversationNodeDefinition,
  ConversationViewNode,
} from '../host-types.js'
import { asRecord, tryJsonObject } from './toolview-helpers.js'

export interface ActiveFlag {
  readonly set: (active: boolean) => void
  readonly useActive: () => boolean
}

/** 创建一组供 React 订阅的可选挂接状态标记（主插件未挂到 `uiConversation` 时保持 `false`）。 */
export function createActiveFlag(): ActiveFlag {
  let active = false
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
  const set = (next: boolean): void => {
    if (active === next) return
    active = next
    for (const listener of [...listeners]) listener()
  }
  const useActive = (): boolean =>
    useSyncExternalStore(subscribe, () => active, () => active)
  return { set, useActive }
}

export function readEventSeq(event: ConversationEventLike): number {
  return typeof event.seq === 'number' && Number.isFinite(event.seq) ? event.seq : 0
}

function nonEmptyId(value: unknown): string | undefined {
  if (typeof value === 'string' && value.length > 0) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function extractContentJson(content: unknown): Record<string, unknown> | undefined {
  if (Array.isArray(content)) {
    for (const item of content) {
      const rec = asRecord(item)
      if (rec?.type === 'text') {
        const parsed = tryJsonObject(rec.text)
        if (parsed) return parsed
      }
    }
    return undefined
  }
  return tryJsonObject(content)
}

export function extractToolResultJson(event: ConversationEventLike): Record<string, unknown> | undefined {
  const data = asRecord(event.data)
  const msg = asRecord(data?.message)
  return (
    extractContentJson(msg?.content) ??
    extractContentJson(data?.content) ??
    tryJsonObject(data?.result) ??
    tryJsonObject(data?.output)
  )
}

export function isToolResultError(
  event: ConversationEventLike,
  parsed: Record<string, unknown> | undefined,
): boolean {
  const data = asRecord(event.data)
  const msg = asRecord(data?.message)
  return data?.isError === true || msg?.isError === true || data?.ok === false || parsed?.ok === false
}

export function isToolResultUpdate(event: ConversationEventLike): boolean {
  return event.type === 'tool/result' || event.type === 'tool/ptc-dispatch'
}

/**
 * 照 rc.5 `answeredQuestionDefinition` 匹配指定工具的 start / update 事件：
 * 仅对 `toolName` 建 start Context，原生 `tool/result` 不带工具名，按 `callId` 关联已有 Context。
 */
export function matchToolCallEvent(
  event: ConversationEventLike,
  toolName: string,
): ConversationMatchResult | null {
  const data = asRecord(event.data)
  if (!data) return null
  if (event.type === 'tool/call' && data.name === toolName) {
    const callId = nonEmptyId(data.callId)
    return callId ? { id: callId, role: 'start' } : null
  }
  if (event.type === 'tool/ptc-dispatch-start' && data.name === toolName) {
    const subCallId = nonEmptyId(data.subCallId)
    return subCallId ? { id: subCallId, role: 'start' } : null
  }
  if (event.type === 'tool/ptc-dispatch' && data.name === toolName) {
    const subCallId = nonEmptyId(data.subCallId)
    return subCallId ? { id: subCallId, role: 'update' } : null
  }
  if (event.type === 'tool/result') {
    const msg = asRecord(data.message)
    const source = asRecord(msg?.source)
    const callId = nonEmptyId(source?.callId ?? data.callId)
    return callId ? { id: callId, role: 'update' } : null
  }
  return null
}

/** 生成 `groupTree: 'turn'` 对话行节点；无状态或调用失败时隐藏已显示的旧节点。 */
export function buildTurnRowViewNode<
  State extends { readonly anchorSeq: number; readonly failed?: boolean },
>(kind: string, context: ConversationNodeContext<State>): ConversationViewNode | null {
  const state = context.state
  if (!state || state.failed) {
    const current = context.current.get('chat')
    return current == null ? null : { ...current, visibility: 'hidden' }
  }
  return {
    key: context.key,
    id: context.id,
    kind,
    target: 'chat',
    anchorSeq: state.anchorSeq,
    location: context.start?.location ?? { kind: 'unresolved' },
    groupTree: 'turn',
    visibility: 'visible',
    data: state,
  }
}

/**
 * Cordis 可选挂接 `uiConversation`：
 * 注册对话行事件定义并在 `conversation.chat.node` 挂视图；卸载或宿主缺少服务时安全退回。
 */
export function mountTurnRow<State>(
  ctx: Context,
  definition: ConversationNodeDefinition<State>,
  render: (props: PropsRuntime<'conversation.chat.node'>) => ReactNode,
  setActive: (active: boolean) => void,
): void {
  ctx.inject(['uiConversation'], (convCtx) => {
    const events = convCtx.get('uiConversation')?.events
    if (!events?.register) return
    let disposeEvent: () => void
    try {
      disposeEvent = events.register(definition)
    } catch {
      return
    }
    convCtx.effect(() => disposeEvent)
    convCtx.effect(() =>
      convCtx.slots.inject('conversation.chat.node', () => {
        const disposeSlot = convCtx.slots.register(
          { name: 'conversation.chat.node', key: definition.kind },
          render,
        )
        setActive(true)
        return () => {
          setActive(false)
          disposeSlot()
        }
      }),
    )
  })
}
