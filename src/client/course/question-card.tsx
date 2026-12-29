/** 一道选择题：选一项，马上看对错和原因，点了才往下走。小测和今日回顾都用它。 */
import type { ReactNode } from 'react'

import type { QuizItem } from '../../model/course/types.js'
import { pointsByPlace } from '../../model/options.js'
import { Choice } from '../ui/answer.js'
import { TutorFace } from '../ui/tutor.js'
import { Line, Words } from '../ui/words.js'
import { useChoiceKeys } from './parts.js'
import { useCourseText } from './text.js'

/**
 * 解析里拿 A、B、C 指选项时，接在解析下面。以前出的题，字母对不上现在的顺序了：照实说一句，免得以为自己看错了。
 * 对得上、可选项没摆在旁边的（小测结果、错题、小抄），把几个选项连字母一起列出来。
 */
/** 交完以后，一题的两行答案：先说你选的，再说对的。前面都写着字，不能只靠颜色分。 */
export function Answers({ of }: { readonly of: QuizItem }): ReactNode {
  const copy = useCourseText()
  const chose = typeof of.chosen === 'number' ? of.options[of.chosen] : undefined
  return (
    <>
      {of.chosen !== of.right && (chose === undefined ? <p className="dt2-muted">{copy.unsure}</p> : <p className="dt2-cq-answer" data-mark="wrong"><small>{copy.youChose}</small><Line text={chose} /></p>)}
      <p className="dt2-cq-answer" data-mark="right"><small>{copy.answerIs}</small><b><Line text={of.options[of.right ?? 0] ?? ''} /></b></p>
    </>
  )
}

export function Astray({ of }: { readonly of: Pick<QuizItem, 'astray' | 'why'> & { readonly options?: readonly string[] | undefined } }): ReactNode {
  const copy = useCourseText()
  if (of.astray) return <p className="dt2-muted dt2-astray" data-dt2-astray="">{copy.astray}</p>
  if (!of.options || !pointsByPlace(of.why ?? '', of.options.length)) return null
  return <p className="dt2-muted dt2-lettered" data-dt2-lettered="">{of.options.map((option, i) => <span key={option}><b>{String.fromCharCode(65 + i)}</b> <Line text={option} /></span>)}</p>
}

export interface QuestionCardProps {
  readonly item: QuizItem
  readonly at: number
  readonly total: number
  readonly busy: boolean
  readonly failed: boolean
  readonly onPick: (choice: number | null) => void
  readonly onNext: () => void
  /** 放在进度右边：这题从哪儿来。 */
  readonly from?: ReactNode
  /** 答完以后，接在原因下面。 */
  readonly after?: ReactNode
}

export function QuestionCard({ item, at, total, busy, failed, onPick, onNext, from, after }: QuestionCardProps): ReactNode {
  const copy = useCourseText()
  const answered = item.right !== undefined
  const right = answered && item.chosen === item.right
  useChoiceKeys(item.options.length, !answered && !busy, onPick)
  return (
    <div className="dt2-quiz-card" data-dt2-quiz-item={at} data-answered={answered}>
      <div className="dt2-grill-top">
        <span className="dt2-grill-dots" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} data-on={i <= at ? '' : undefined} />)}</span>
        <span>{copy.counter(at + 1, total)}</span>
        {from}
      </div>
      <h2 className="dt2-grill-q"><Words text={item.question} /></h2>
      <div className="dt2-grill-options">
        {item.options.map((option, i) => (
          <Choice key={option} index={i} chosen={item.chosen === i} disabled={answered || busy} onPick={() => onPick(i)} data-mark={!answered ? undefined : i === item.right ? 'right' : i === item.chosen ? 'wrong' : 'rest'}><Words text={option} /></Choice>
        ))}
      </div>
      {!answered && <div className="dt2-grill-foot"><button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="unsure" disabled={busy} onClick={() => onPick(null)}>{copy.unsure}</button></div>}
      {answered && (
        <div className="dt2-verdict" data-right={right} role="status">
          <TutorFace size={34} mood={right ? 'talk' : 'calm'} />
          <div>
            <p className="dt2-verdict-title">{right ? copy.right : item.chosen === null ? copy.unsureLine : copy.wrong}</p>
            <Words text={item.why ?? ''} />
            <Astray of={{ astray: item.astray }} />
            {after}
          </div>
          <button type="button" className="dt2-btn dt2-btn-accent" autoFocus data-dt2-action="next-question" onClick={onNext}>{at + 1 < total ? copy.nextQuestion : copy.seeResult}</button>
        </div>
      )}
      {failed && <p className="dt2-error" role="alert">{copy.failed}</p>}
    </div>
  )
}
