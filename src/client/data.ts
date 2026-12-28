/**
 * 诊断阶段的写操作：开始学习、回答问题、结束诊断。成功后用返回的 view 更新共享 store（`goal-store.ts`）。
 * 大纲的写操作在 `data-blueprint.ts`。
 */
import type { GoalView } from '../model/derive.js'
import type { IntakeField, Locale } from '../model/schema.js'
import { updateView } from './goal-store.js'
import { post, request } from './request.js'

/** 写操作返回最新 GoalView；会唤醒导师的操作另带 prompted / promptReason。 */
export interface PromptedViewResponse {
  readonly ok: true
  readonly view: GoalView
  readonly prompted: boolean
  readonly promptReason?: string
}
export type StartResponse = PromptedViewResponse
export type AnswerResponse = PromptedViewResponse
export type EndDiagnosisResponse = PromptedViewResponse

export async function startGoal(input: {
  readonly sessionId: string
  readonly goal: string
  readonly locale: Locale
  readonly intake?: Partial<Record<Exclude<IntakeField, 'goal'>, string>>
}): Promise<StartResponse> {
  const res = await request<StartResponse>('/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      sessionId: input.sessionId,
      goal: input.goal,
      locale: input.locale,
      ...input.intake,
    }),
  })
  updateView(input.sessionId, res.view, res.prompted)
  return res
}

export async function answerProbe(input: {
  readonly sessionId: string
  readonly probeId: string
  readonly text?: string
  readonly option?: number
  readonly keepalive?: boolean
}): Promise<AnswerResponse> {
  const res = await request<AnswerResponse>('/probes/answer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    ...(input.keepalive === undefined ? {} : { keepalive: input.keepalive }),
    body: JSON.stringify({
      sessionId: input.sessionId,
      probeId: input.probeId,
      ...(input.text === undefined ? {} : { text: input.text }),
      ...(input.option === undefined ? {} : { option: input.option }),
    }),
  })
  updateView(input.sessionId, res.view, res.prompted)
  return res
}

/** 导师中途停了，再叫一次。 */
export async function nudgeTutor(sessionId: string): Promise<PromptedViewResponse> {
  const res = await post<PromptedViewResponse>('/nudge', { sessionId })
  updateView(sessionId, res.view, res.prompted)
  return res
}

export async function endDiagnosis(sessionId: string): Promise<EndDiagnosisResponse> {
  const res = await request<EndDiagnosisResponse>('/diagnosis/end', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId }),
  })
  updateView(sessionId, res.view, res.prompted)
  return res
}
