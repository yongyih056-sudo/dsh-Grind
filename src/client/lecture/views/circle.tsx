/** 控制台里「圈一下就问」的那几块：入口、圈的时候说怎么圈、圈好以后问什么。 */
import type { ReactNode } from 'react'

import { AnswerRow } from '../../ui/answer.js'
import { Icon } from '../../ui/icons.js'
import { Line } from '../../ui/words.js'
import { useText } from '../text.js'

/** 手里拿着笔。没有导师在的地方不给。 */
export interface PenState {
  readonly on: boolean
  /** 圈住了什么。还没圈好是 undefined。 */
  readonly words: string | undefined
  /** 不是圈的，是直接选中的字。 */
  readonly quoted?: boolean
  /** 刚才那一笔什么都没圈到。 */
  readonly missed: boolean
  readonly start: () => void
  /** 改成打字问。 */
  readonly stop: () => void
}

/** 圈的时候，导师说的那句话换成怎么圈、圈到了什么。 */
export function CircleCaption({ pen }: { readonly pen: PenState }): ReactNode {
  const copy = useText()
  if (pen.words === undefined) return pen.missed ? copy.circleMissed : copy.circleHow
  return <>{pen.quoted ? copy.quoteGot : copy.circleGot} <span className="dt2-wb-caught" data-dt2-wb-caught=""><Line text={pen.words} /></span></>
}

export function CirclePanel({ pen, busy, onAsk, onCancel, children }: { readonly pen: PenState; readonly busy: boolean; readonly onAsk: (text: string) => Promise<void>; readonly onCancel: () => void; readonly children?: ReactNode }): ReactNode {
  const copy = useText()
  const cancel = <button type="button" className="dt2-btn dt2-btn-quiet" onClick={onCancel}>{copy.cancel}</button>
  if (pen.words === undefined) {
    return (
      <div className="dt2-wb-main" data-dt2-wb-question="circle">
        <button type="button" className="dt2-btn" data-dt2-wb-act="type-instead" onClick={pen.stop}><Icon name="edit" />{copy.circleType}</button>
        {cancel}
      </div>
    )
  }
  return (
    <div className="dt2-wb-raise" data-dt2-wb-question="circled">
      <div className="dt2-wb-ways">
        {copy.circleWays.map(([label, text]) => <button key={label} type="button" className="dt2-chip" title={text} disabled={busy} data-dt2-wb-way={label} onClick={() => { void onAsk(text) }}>{label}</button>)}
        <button type="button" className="dt2-chip dt2-wb-doubt" title={copy.circleDoubt[1]} disabled={busy} data-dt2-wb-way="doubt" onClick={() => { void onAsk(copy.circleDoubt[1]) }}><Icon name="alert" size={15} />{copy.circleDoubt[0]}</button>
      </div>
      <AnswerRow autoFocus={pen.quoted === true} placeholder={copy.circlePlaceholder} send={copy.send} disabled={busy} onSend={onAsk}>{cancel}</AnswerRow>
      {children}
      <small className="dt2-wb-again">{pen.missed ? copy.circleMissed : pen.quoted ? copy.quoteAgain : copy.circleAgain}</small>
    </div>
  )
}
