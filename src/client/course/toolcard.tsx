/** 对话里显示导师出了什么。只显示一行：题目和答案都在白板那边，不在对话里露出来。 */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'

import { resultOf } from '../lecture/views/toolcard.js'
import { STYLES } from '../lecture/styles.js'
import { TutorFace } from '../ui/tutor.js'
import { useCourseText } from './text.js'
import { Style } from '../ui/style.js'

export const COURSE_TOOLS = ['course_ask', 'course_plan', 'course_quiz'] as const

export function CourseToolCard({ tool, onOpen, ...props }: PropsRuntime<'tool.call.toolview'> & { readonly tool: (typeof COURSE_TOOLS)[number]; readonly onOpen: () => void }): ReactNode {
  const copy = useCourseText()
  const over = String(props.phase ?? '') === 'result'
  const result = resultOf(props)
  const ok = result?.ok === true
  const label = !over ? copy.cardBusy[tool] : !ok ? copy.cardFailed
    : tool === 'course_ask' ? copy.cardAsk(Number(result.questionCount)) : tool === 'course_plan' ? copy.cardPlan(Number(result.lessonCount)) : copy.cardQuiz(String(result.title ?? ''), Number(result.questionCount))
  return (
    <div className="dt2-wb-toolcard" data-dt2-coursecard={ok ? 'ok' : over ? 'rejected' : 'busy'}>
      <Style css={STYLES} />
      <TutorFace mood={over ? 'calm' : 'think'} size={24} />
      <span>{label}</span>
      {ok && <button type="button" className="dt2-btn" onClick={onOpen}>{copy.cardOpen}</button>}
    </div>
  )
}
