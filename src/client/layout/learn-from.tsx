/**
 * 从 DSH 别的地方过来学：普通对话里每段回答下面一个「拿去学」，右边看文件时一个「学这份」。
 *
 * 点了只是带着材料回到主页，学什么、怎么学还是学习者自己定，按了「开始」才真的开始。
 */
import type { ReactNode } from 'react'
import { useRef } from 'react'

import type { ChatSnapshotLike } from '../host-types.js'
import { readable } from '../book/tray.js'
import { learnBook, learnFrom, useStudy } from '../study/state.js'
import { useStudyText } from '../study/text.js'
import { Icon } from '../ui/icons.js'
import { LEARN_STYLES } from '../ui/styles.js'
import { Style } from '../ui/style.js'

/** 太长的回答只带前面这些字，和宿主端的上限一致。 */
const TEXT_MAX = 12_000
const TITLE_MAX = 60

type Node = ReturnType<NonNullable<ChatSnapshotLike['nodes']>['get']>
interface Tail { readonly closing?: { readonly finalNode?: { readonly messageId?: unknown }; readonly blocks?: readonly { readonly kind?: string; readonly text?: string }[] } | null }
interface Asked { readonly content?: readonly { readonly type?: string; readonly text?: string }[] }

const firstLine = (text: string): string => (text.split('\n').map((line) => line.replace(/^[#>*\-\s]+|[*`]+/g, '').trim()).find(Boolean) ?? '').slice(0, TITLE_MAX)

/** 那段回答的原文，和它前面学习者问的那句。 */
export function replyOf(chat: ChatSnapshotLike | null, messageId: string): { readonly name: string; readonly text: string } | null {
  const order = chat?.order ?? []
  const nodeAt = (index: number): Node => chat?.nodes?.get(order[index] ?? '')
  const at = order.findIndex((_, i) => nodeAt(i)?.kind === 'turn-tail' && (nodeAt(i)?.data as Tail | undefined)?.closing?.finalNode?.messageId === messageId)
  const text = ((nodeAt(at)?.data as Tail | undefined)?.closing?.blocks ?? []).flatMap(({ kind, text: words }) => (kind === 'text' && words ? [words] : [])).join('').trim()
  if (at < 0 || !text) return null
  for (let i = at - 1; i >= 0; i -= 1) {
    if (nodeAt(i)?.kind !== 'user') continue
    const asked = firstLine(((nodeAt(i)?.data as Asked | undefined)?.content ?? []).flatMap(({ type, text: words }) => (type === 'text' && words ? [words] : [])).join('\n'))
    return { name: asked || firstLine(text), text: text.slice(0, TEXT_MAX) }
  }
  return { name: firstLine(text), text: text.slice(0, TEXT_MAX) }
}

export function LearnFromReply({ sessionId, messageId, useChat }: { readonly sessionId?: string; readonly messageId: string; readonly useChat?: ((selector: (chat: ChatSnapshotLike) => null) => unknown) | undefined }): ReactNode {
  const copy = useStudyText()
  const { topics } = useStudy()
  const chat = useRef<ChatSnapshotLike | null>(null)
  // 只留着最新的一份，点的时候才去找，不跟着对话的每个字重画
  useChat?.((snapshot) => { chat.current = snapshot; return null })
  // 已经是学习对话的，不用再拿去学
  if (!useChat || topics[sessionId ?? '']) return null
  const go = (): void => {
    const reply = replyOf(chat.current, messageId)
    if (reply) learnFrom({ kind: 'chat', ...reply }, reply.name)
  }
  return <span className="dt2-learn"><Style css={LEARN_STYLES} /><button type="button" data-dt2-action="learn-reply" aria-label={copy.learnReply} title={copy.learnReply} onClick={go}><Icon name="board" size={16} /></button></span>
}

export function LearnFromFile({ absolutePath }: { readonly absolutePath: string }): ReactNode {
  const copy = useStudyText()
  const name = absolutePath.split(/[\\/]/).filter(Boolean).at(-1) ?? absolutePath
  const go = (): void => (readable(name) ? learnBook(absolutePath, name) : learnFrom({ kind: 'file', name, path: absolutePath }, name.replace(/\.[^.]+$/, '')))
  return <span className="dt2-learn"><Style css={LEARN_STYLES} /><button type="button" data-dt2-action="learn-file" title={copy.learnFileHint} onClick={go}><Icon name="board" size={16} />{copy.learnFile}</button></span>
}
