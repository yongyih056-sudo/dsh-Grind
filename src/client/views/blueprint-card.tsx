/**
 * 完整大纲卡片主体：供方案 D（`conversation.chat.node`）与 `tool.call.toolview` 退路共用。
 *
 * - 写好时显示版本、作者、规模、总时长和提示数，并提供「在白板查看」按钮；
 *   起草中和没通过检查各显示一句话，不显示英文错误原文。
 * - 卡片留在对话里，白板会继续变：学习者确认了这一版，或后面有了新版本，标题和说明跟着白板状态改。
 *   分支会话会带来别的目标的旧卡片，版本号也从 v1 数起，所以只有 `goalId` 和白板当前目标一致时才跟着改；
 *   不一致，或以前存下的结果没有 `goalId`，就一直按刚写好的样子显示。
 * - 挂载或版本到达时刷新白板缓存，让白板立刻同步最新版本。
 */
import type { ReactNode } from 'react'
import { useEffect } from 'react'

import { refreshGoal, useGoalState } from '../goal-store.js'
import { STYLES } from '../styles.js'
import { Cover } from '../ui/cover.js'
import type { Copy } from '../text.js'
import { countLabel, durationLabel, fill, outlineCountsLabel, useText } from '../text.js'
import type { BlueprintCard } from './toolview-helpers.js'
import { Style } from '../ui/style.js'

export interface BlueprintCardBodyProps {
  readonly sessionId: string | undefined
  readonly source: 'turn-row' | 'toolview'
  readonly phase: string
  readonly card: BlueprintCard
  readonly onOpenBoard?: (() => void) | undefined
}

export function blueprintCountsText(copy: Copy, card: BlueprintCard): string | undefined {
  const { moduleCount, lessonCount } = card
  return moduleCount !== undefined && moduleCount > 0 && lessonCount !== undefined
    ? outlineCountsLabel(copy, moduleCount, lessonCount)
    : undefined
}

/** 完整大纲卡片（供 `conversation.chat.node` 主路径与 `tool.call.toolview` 退路共用）。 */
export function BlueprintCardBody(props: BlueprintCardBodyProps): ReactNode {
  const copy = useText()
  const { sessionId, source, phase, card, onOpenBoard } = props
  const { view } = useGoalState(sessionId)
  const rev = card.state === 'saved' ? card.rev : undefined

  useEffect(() => {
    if (sessionId) void refreshGoal(sessionId)
  }, [sessionId, phase, rev])

  const counts = blueprintCountsText(copy, card)
  const frame = (body: ReactNode): ReactNode => (
    <div
      className="dt2-toolcard dt2-bp-card"
      data-dt2-blueprint-source={source}
      {...(source === 'toolview' ? { 'data-dt2-toolview': 'tutor_blueprint' } : {})}
      data-dt2-tool-phase={phase}
      data-dt2-blueprint-card={card.state}
      data-dt2-rev={rev}
    >
      <Style css={STYLES} />
      {body}
    </div>
  )

  if (card.state !== 'saved') {
    const drafting = card.state === 'drafting'
    return frame(
      <p className={drafting ? 'dt2-line dt2-pulse' : 'dt2-line'} role="status">
        {drafting ? copy.bpCardDrafting : copy.bpCardFailed}
        {drafting && counts !== undefined && <span className="dt2-muted dt2-mono"> · {counts}</span>}
      </p>,
    )
  }

  // 白板状态读不到，或者不是同一个目标：`board` 为空，下面两项都不成立
  const sameGoal = card.goalId !== undefined && card.goalId === view?.goal.id
  const board = sameGoal ? view?.blueprint : null
  const confirmed = board?.confirmedRev === card.rev
  const latestRev = board?.latestRev ?? card.rev
  const note = confirmed
    ? copy.bpCardConfirmed
    : card.rev < latestRev ? fill(copy.bpCardOutdated, { rev: latestRev }) : copy.bpCardNote
  const title = [
    confirmed
      ? fill(copy.outlineConfirmedRev, { rev: card.rev })
      : `${card.fallback ? copy.author_fallback : copy.bpCardDraft} v${card.rev}`,
    ...(counts === undefined ? [] : [counts]),
    ...(card.totalMinutes === undefined ? [] : [durationLabel(copy, card.totalMinutes, true)]),
    ...(card.warningCount ? [countLabel(copy.countNotes, card.warningCount)] : []),
  ].join(' · ')
  return frame(
    <>
      <Cover title={view?.goal.text ?? ''} />
      <div className="dt2-bp-text">
        <p className="dt2-bp-title" data-dt2-blueprint-title="">{title}</p>
        <p className="dt2-muted">{note}</p>
      </div>
      {onOpenBoard && (
        <button type="button" className="dt2-btn" data-dt2-action="open-board" onClick={onOpenBoard}>
          {copy.viewOnBoard}
        </button>
      )}
    </>,
  )
}
