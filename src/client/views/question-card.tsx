/**
 * 完整互动提问卡主体：供方案 D（`conversation.chat.node`）与 `tool.call.toolview` 退路共用。
 *
 * - 题目、选项与已作答状态均以 `useGoalState(sessionId)` 返回的服务端记录为准。
 * - 点击选项后若服务端返回 `prompted: false`，向学习者展示 `copy.notPromptedNote`。
 */
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'

import type { ProbeKind } from '../../model/schema.js'
import { answerProbe } from '../data.js'
import { refreshGoal, useGoalState } from '../goal-store.js'
import { STYLES } from '../styles.js'
import { fieldLabel, kindLabel, useText } from '../text.js'
import { Choice } from '../ui/answer.js'
import { TutorFace } from '../ui/tutor.js'
import { RichText } from './rich-text.js'
import { matchStoredProbe, resolveConceptLabels } from './toolview-helpers.js'
import { Style } from '../ui/style.js'

export interface QuestionCardBodyProps {
  readonly sessionId: string | undefined
  readonly source: 'turn-row' | 'toolview'
  readonly phase: string
  readonly probeId?: string
  readonly kind?: ProbeKind
  readonly question?: string
  readonly options?: readonly string[]
  readonly conceptIds?: readonly string[]
}

/** 完整互动提问卡（供 `conversation.chat.node` 主路径与 `tool.call.toolview` 退路共用）。 */
export function QuestionCardBody(props: QuestionCardBodyProps): ReactNode {
  const copy = useText()
  const { sessionId, source, phase } = props
  const goalState = useGoalState(sessionId)

  const [submitting, setSubmitting] = useState(false)
  const [chosenIndex, setChosenIndex] = useState<number | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const stored = matchStoredProbe(goalState.view?.probes, props.probeId, props.question)
  const probeId = props.probeId ?? stored?.id
  const question = props.question ?? stored?.question
  const kind = props.kind ?? stored?.kind
  const options = props.options ?? stored?.options
  const conceptIds = props.conceptIds ?? stored?.conceptIds
  const conceptLabels = conceptIds ? resolveConceptLabels(conceptIds, goalState.view?.concepts) : undefined

  useEffect(() => {
    if (sessionId) void refreshGoal(sessionId)
  }, [sessionId, phase, props.probeId])

  const answered = stored?.answer
  const picked = answered?.option ?? chosenIndex
  const diagnosing = goalState.view?.phase === 'diagnosing'
  const canClickOptions =
    diagnosing &&
    Boolean(sessionId) &&
    Boolean(probeId) &&
    answered === undefined &&
    chosenIndex === null &&
    !submitting

  const handleOptionClick = async (index: number, optionText: string): Promise<void> => {
    if (!sessionId || !probeId || submitting) return
    setSubmitting(true)
    setSubmitError(null)
    setNotice(null)
    try {
      const res = await answerProbe({ sessionId, probeId, option: index, text: optionText })
      setChosenIndex(index)
      if (!res.prompted) setNotice(copy.notPromptedNote)
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : copy.askSubmitError)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="dt2-toolcard"
      data-dt2-question-card={source}
      {...(source === 'toolview' ? { 'data-dt2-toolview': 'tutor_ask' } : {})}
      data-dt2-probe-id={probeId ?? ''}
      data-dt2-tool-phase={phase}
    >
      <Style css={STYLES} />
      <div className="dt2-card-head">
        <TutorFace size={24} mood={question ? 'calm' : 'think'} />
        <strong>{copy.askCardTitle}</strong>
        <div className="dt2-row">
          {kind && <span className="dt2-badge">{kindLabel(copy, kind)}</span>}
          {answered && (
            <span className="dt2-badge dt2-status-shown">
              {copy.askAnswered} · {answered.via === 'card' ? copy.viaCard : copy.viaChat}
            </span>
          )}
        </div>
      </div>

      {conceptLabels && conceptLabels.length > 0 && (
        <div className="dt2-muted">{conceptLabels.join(' · ')}</div>
      )}

      {question ? (
        <div data-dt2-question=""><RichText text={question} /></div>
      ) : (
        <div className="dt2-muted">{copy.askPreparing}</div>
      )}

      {options && options.length > 0 && (
        <div className="dt2-options">
          {options.map((opt, idx) => (
            <Choice
              key={`${probeId ?? 'ask'}-opt-${idx}`}
              index={idx}
              chosen={idx === picked}
              disabled={!canClickOptions}
              data-dt2-option={idx}
              onPick={() => { void handleOptionClick(idx, opt) }}
            >
              <RichText text={opt} />
            </Choice>
          ))}
        </div>
      )}

      {answered !== undefined ? (
        <div className="dt2-stack">
          {/* 选中的那一项已经标出来了，不用再把同一句话写一遍 */}
          {options?.[picked ?? -1] === undefined && (
            <p className="dt2-quote"><strong>{fieldLabel(copy, copy.yourAnswerLabel)}</strong> {answered.text}</p>
          )}
          {answered.truncated && <p className="dt2-muted">{copy.answerTruncated}</p>}
        </div>
      ) : diagnosing ? (
        <p className="dt2-muted">{copy.askWaiting}</p>
      ) : null}

      {submitError !== null && <p className="dt2-error" role="alert">{submitError}</p>}
      {notice !== null && <p className="dt2-muted" role="status" data-dt2-not-prompted="">{notice}</p>}
    </div>
  )
}
