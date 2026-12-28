/**
 * 对话流内 `tool.call.toolview` 卡片组件：`tutor_ask`、`tutor_judge` 与 `tutor_blueprint`。
 *
 * - 当方案 D（`uiConversation` + `conversation.chat.node` 的 `dtutor-question` 对话行）激活时，
 *   `tutor_ask` 的 toolview 仅显示一行简短摘要，避免与对话行里的完整卡片重复；
 *   若宿主未提供 `uiConversation`，则退回在此处渲染完整互动问题卡。
 * - `tutor_judge` 的 toolview 保持展示本地化判定徽章、知识点名称与判定依据。
 * - `tutor_blueprint` 同样按方案 D（`dtutor-blueprint` 对话行）处理：对话行激活时 toolview
 *   只显示一行摘要（失败调用仍保留本地化说明，避免重试残留到主对话流）；拿不到 `uiConversation`
 *   时退回在此处渲染完整大纲卡片并支持打开白板。
 */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'
import { useEffect } from 'react'

import type { ProbeKind } from '../../model/schema.js'
import { refreshGoal, useGoalState } from '../goal-store.js'
import { STYLES } from '../styles.js'
import {
  askToolSummaryLabel, countLabel, durationLabel, fill, kindLabel, useText, verdictLabel,
} from '../text.js'
import { BlueprintCardBody, blueprintCountsText } from './blueprint-card.js'
import { useBlueprintRowActive } from './blueprint-row.js'
import { VERDICT_STATUS } from './concept-card.js'
import { QuestionCardBody, useQuestionRowActive } from './question-row.js'
import { RichText } from './rich-text.js'
import {
  extractJudgeConceptIds,
  isProbeKind,
  isVerdict,
  matchStoredProbe,
  parseToolProps,
  readBlueprintCard,
  resolveConceptLabels,
  stringArray,
} from './toolview-helpers.js'
import { Style } from '../ui/style.js'

/** `tutor_ask` 的工具行视图：方案 D 生效时只显示一行摘要，否则退回完整提问卡。 */
export function TutorAskToolView(props: PropsRuntime<'tool.call.toolview'>): ReactNode {
  const copy = useText()
  const sessionId = props.sessionId
  const turnRowActive = useQuestionRowActive()
  const { phase, args, result } = parseToolProps(props as unknown as Record<string, unknown>)
  const goalState = useGoalState(sessionId)

  const resultProbeId = typeof result?.probeId === 'string' ? result.probeId : undefined
  const rawQuestion =
    typeof result?.question === 'string'
      ? result.question
      : typeof args?.question === 'string'
        ? args.question
        : undefined
  const stored = matchStoredProbe(goalState.view?.probes, resultProbeId, rawQuestion)
  const probeId = resultProbeId ?? stored?.id
  const seq = typeof result?.seq === 'number' ? result.seq : stored?.seq
  const question = rawQuestion ?? stored?.question
  const rawKind = result?.kind ?? args?.kind ?? stored?.kind
  const kind: ProbeKind | undefined = isProbeKind(rawKind) ? rawKind : undefined
  const options = stringArray(result?.options) ?? stringArray(args?.options) ?? stored?.options
  const conceptIds = stringArray(result?.conceptIds) ?? stringArray(args?.conceptIds) ?? stored?.conceptIds
  const conceptLabels = conceptIds ? resolveConceptLabels(conceptIds, goalState.view?.concepts) : undefined

  useEffect(() => {
    if (sessionId) void refreshGoal(sessionId)
  }, [sessionId, phase, resultProbeId])

  if (turnRowActive) {
    return (
      <div
        className="dt2-toolcard"
        data-dt2-toolview="tutor_ask"
        data-dt2-toolview-mode="summary"
        data-dt2-probe-id={probeId ?? ''}
        data-dt2-tool-phase={phase}
      >
        <Style css={STYLES} />
        <div className="dt2-card-head">
          <span>{askToolSummaryLabel(copy, seq)}</span>
          <div className="dt2-row">
            {conceptLabels && conceptLabels.length > 0 && (
              <span className="dt2-muted">{conceptLabels.join(' · ')}</span>
            )}
            {kind && <span className="dt2-badge">{kindLabel(copy, kind)}</span>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <QuestionCardBody
      sessionId={sessionId}
      source="toolview"
      phase={phase}
      {...(probeId === undefined ? {} : { probeId })}
      {...(kind === undefined ? {} : { kind })}
      {...(question === undefined ? {} : { question })}
      {...(options === undefined ? {} : { options })}
      {...(conceptIds === undefined ? {} : { conceptIds })}
    />
  )
}

/** `tutor_judge` 在对话流里的简短判断卡片，同时触发白板刷新。 */
export function TutorJudgeToolView(props: PropsRuntime<'tool.call.toolview'>): ReactNode {
  const copy = useText()
  const sessionId = props.sessionId
  const { phase, args, result } = parseToolProps(props as unknown as Record<string, unknown>)
  const goalState = useGoalState(sessionId)

  const probeId =
    typeof result?.probeId === 'string'
      ? result.probeId
      : typeof args?.probeId === 'string'
        ? args.probeId
        : ''
  const judgedProbe = matchStoredProbe(goalState.view?.probes, probeId || undefined, undefined)
  const judgment = judgedProbe?.judgment
  // 失败调用返回错误文本。即使这道题以前判过，也不能把旧判定算作本次成功。
  const storedVerdict = isVerdict(result?.storedVerdict) ? result.storedVerdict : undefined
  const verdict = result && result.ok !== false ? judgment?.verdict ?? storedVerdict : undefined
  const choiceDowngraded = verdict === 'partial' && (judgment?.choiceDowngraded || result?.choiceDowngraded === true)
  const reason = verdict ? judgment?.reason ?? (typeof args?.reason === 'string' ? args.reason : '') : ''

  const conceptIds = extractJudgeConceptIds(result, judgedProbe)
  const conceptLabels = conceptIds ? resolveConceptLabels(conceptIds, goalState.view?.concepts) : undefined

  useEffect(() => {
    if (sessionId) void refreshGoal(sessionId)
  }, [sessionId, phase, probeId, verdict])

  if (phase !== 'result') return null

  return (
    <div
      className="dt2-toolcard"
      data-dt2-toolview="tutor_judge"
      data-dt2-probe-id={probeId}
      data-dt2-verdict={verdict ?? ''}
    >
      <Style css={STYLES} />
      <div className="dt2-card-head">
        <strong>{verdict ? copy.judgeCardTitle : copy.judgeNotRecorded}</strong>
        {verdict && <span className={`dt2-badge dt2-status-${VERDICT_STATUS[verdict]}`}>{verdictLabel(copy, verdict)}</span>}
      </div>
      {conceptLabels && conceptLabels.length > 0 && (
        <div className="dt2-muted">{conceptLabels.join(' · ')}</div>
      )}
      {reason && <div className="dt2-muted"><RichText text={reason} /></div>}
      {judgedProbe?.answer?.truncated && <p className="dt2-muted">{copy.answerTruncated}</p>}
      {verdict === 'claimed' && <p className="dt2-muted">{copy.judgeDowngraded}</p>}
      {choiceDowngraded && <p className="dt2-muted">{copy.choiceDowngraded}</p>}
    </div>
  )
}

/** `tutor_blueprint` 的工具行视图：方案 D 生效时只显示一行摘要，否则退回完整大纲卡。 */
export function TutorBlueprintToolView(
  props: PropsRuntime<'tool.call.toolview'> & { readonly onOpenBoard?: () => void },
): ReactNode {
  const copy = useText()
  const { sessionId, onOpenBoard } = props
  const turnRowActive = useBlueprintRowActive()
  const { phase, args, result } = parseToolProps(props as unknown as Record<string, unknown>)
  const card = readBlueprintCard(phase, args, result)
  const rev = card.state === 'saved' ? card.rev : undefined

  useEffect(() => {
    if (turnRowActive && sessionId) void refreshGoal(sessionId)
  }, [turnRowActive, sessionId, phase, rev])

  if (turnRowActive) {
    const counts = blueprintCountsText(copy, card)
    if (card.state === 'saved') {
      const meta = [
        ...(counts === undefined ? [] : [counts]),
        ...(card.totalMinutes === undefined ? [] : [durationLabel(copy, card.totalMinutes, true)]),
        ...(card.warningCount ? [countLabel(copy.countNotes, card.warningCount)] : []),
      ].join(' · ')
      return (
        <div
          className="dt2-toolcard"
          data-dt2-toolview="tutor_blueprint"
          data-dt2-toolview-mode="summary"
          data-dt2-tool-phase={phase}
          data-dt2-blueprint-card="saved"
          data-dt2-rev={card.rev}
        >
          <Style css={STYLES} />
          <div className="dt2-card-head">
            <span>{fill(copy.bpToolSummary, { rev: card.rev })}</span>
            <div className="dt2-row">
              {meta && <span className="dt2-muted dt2-mono">{meta}</span>}
              {card.fallback && <span className="dt2-badge">{copy.author_fallback}</span>}
            </div>
          </div>
        </div>
      )
    }
    const drafting = card.state === 'drafting'
    return (
      <div
        className="dt2-toolcard"
        data-dt2-toolview="tutor_blueprint"
        data-dt2-toolview-mode="summary"
        data-dt2-tool-phase={phase}
        data-dt2-blueprint-card={card.state}
      >
        <Style css={STYLES} />
        <p className={drafting ? 'dt2-line dt2-pulse' : 'dt2-line'} role="status">
          {drafting ? copy.bpCardDrafting : copy.bpCardFailed}
          {drafting && counts !== undefined && <span className="dt2-muted dt2-mono"> · {counts}</span>}
        </p>
      </div>
    )
  }

  return (
    <BlueprintCardBody
      sessionId={sessionId}
      source="toolview"
      phase={phase}
      card={card}
      onOpenBoard={onOpenBoard}
    />
  )
}
