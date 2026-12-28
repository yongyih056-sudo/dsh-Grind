/** 换你来讲：下课时问一声要不要讲，讲完看导师逐句标的。讲的时候那一块在 `tell.tsx`。 */
import type { ReactNode } from 'react'

import { countHeard, gapsOf, piecesOf } from '../../../model/lecture/retell.js'
import type { Gap } from '../../../model/lecture/retell.js'
import { shownOf } from '../../../model/lecture/said.js'
import { Icon } from '../../ui/icons.js'
import { Line } from '../../ui/words.js'
import { useLocale, useText } from '../text.js'
import type { RetellSide } from './retell-state.js'
import { Tell } from './tell.js'
import { Head, Said } from './told.js'

/** 结尾卡上的那一块。讲不讲由学习者定；讲过的，说得出最近那一遍的样子。 */
export function RetellOffer({ side, main = false }: { readonly side: RetellSide; /** 这是学习者自己选的学法，按钮摆在最前面。 */ readonly main?: boolean }): ReactNode {
  const copy = useText()
  const zh = useLocale() === 'zh'
  const { open, last, declined, rounds } = side
  const start = <button type="button" className={main ? 'dt2-btn dt2-btn-accent' : 'dt2-btn'} data-dt2-wb-act="retell" onClick={side.start}><Icon name="chat" size={16} />{copy.retellStart}</button>
  if (declined && !open && !last) return <p className="dt2-wb-muted dt2-wb-retell-no">{copy.retellNoted}<button type="button" className="dt2-btn-link" data-dt2-wb-act="retell" onClick={side.start}>{copy.retellStart}</button></p>
  const facts = last && countHeard(last)
  const pending = facts?.unreviewed?.length ?? 0
  const summary = !facts ? copy.retellWhy : !pending ? copy.retellDone(rounds, facts.right, facts.left)
    : zh ? `最近一遍有 ${pending} 句未核对完整。打开标注查看，或再讲一遍。`
      : `Some lines were not reviewed in full (${pending}). See the marks or explain it again.`
  return (
    <div className="dt2-wb-retell" data-dt2-wb-retell={open ? 'wait' : last ? 'heard' : 'offer'}>
      <h4>{copy.retell}<small>{copy.feynman}</small></h4>
      <p>{open ? copy.retellListening : summary}</p>
      <div className="dt2-row">
        {open ? <button type="button" className="dt2-btn" data-dt2-wb-act="retell-show" onClick={side.show}>{copy.retellBack}</button>
          : last ? <><button type="button" className="dt2-btn" data-dt2-wb-act="retell-show" onClick={side.show}><Icon name="eye" size={16} />{copy.retellSee}</button><button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-wb-act="retell-again" onClick={side.again}>{copy.retellAgain}</button></>
            : <>{start}<button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-wb-act="retell-no" onClick={side.decline}>{copy.retellNo}</button></>}
      </div>
    </div>
  )
}

/** 没讲清的一处：其实是怎样，点一下回去听导师当时怎么讲的。 */
function GapNote({ side, gap }: { readonly side: RetellSide; readonly gap: Gap }): ReactNode {
  const copy = useText()
  const hearing = side.hearing?.id === gap.id
  return (
    <div className="dt2-wb-lack" data-dt2-wb-gap={gap.heard} data-now={side.picked === gap.id ? '' : undefined}>
      <p><b>{copy.heardKinds[gap.heard]}</b>{gap.heard === 'missed' && <strong><Line text={gap.what} /></strong>}<Line text={gap.note} /></p>
      {gap.shown && <button type="button" className="dt2-btn-link" data-dt2-wb-act="gap-hear" aria-pressed={hearing} onClick={() => side.hear(gap)}><Icon name={hearing ? 'sound' : 'refresh'} size={14} />{copy.heardLook}</button>}
    </div>
  )
}

function HeardBack({ side, inCourse }: { readonly side: RetellSide; readonly inCourse: boolean }): ReactNode {
  const copy = useText()
  const { last, before, gaps, hearing } = side
  if (!last) return null
  const { lines, back: { marks, hard, why, say } } = last
  const pending = countHeard(last).unreviewed ?? []
  const clear = !pending.length && !gaps.length
  const was = before ? gapsOf(before).length : 0
  // 标注的编号和 gapsOf 里的一样：第几条标注，就是第几处
  const gapOf = (index: number): Gap | undefined => gaps.find(({ id }) => id === `r${last.no}-${index}`)
  return (
    <>
      <Head side={side} mood={hearing ? 'talk' : 'calm'}>{hearing ? <><small className="dt2-wb-hearing">{copy.heardHearing}</small><Line text={hearing.saying} /></> : <Line text={shownOf(say)} />}</Head>
      <div className="dt2-wb-heard" data-dt2-wb-heard={gaps.length + pending.length}>
        {!pending.length && was > gaps.length && <p className="dt2-wb-less">{copy.heardLess(was, gaps.length)}</p>}
        <ol className="dt2-wb-told">
          {lines.map(({ text }, i) => {
            const mine = marks.flatMap((mark, index) => (mark.line === i + 1 ? [{ mark, index }] : []))
            const incomplete = pending.includes(i + 1)
            const wrong = mine.flatMap(({ index }) => gapOf(index) ?? [])
            return (
              <li key={i} data-heard={incomplete ? 'none' : wrong.length > 0 ? 'wrong' : 'right'}>
                <Icon name={wrong.length > 0 ? 'edit' : incomplete ? 'more' : 'check'} size={16} />
                <div>
                  <p title={mine.length === 0 ? copy.heardUnmarked : undefined}><Said reviewed pieces={piecesOf(text, mine.map(({ mark }) => mark))} /></p>
                  {wrong.map((gap) => <GapNote key={gap.id} side={side} gap={gap} />)}
                </div>
              </li>
            )
          })}
          {gaps.filter(({ heard }) => heard === 'missed').map((gap) => <li key={gap.id} data-heard="missed"><Icon name="plus" size={16} /><div><GapNote side={side} gap={gap} /></div></li>)}
        </ol>
        {why && <p className="dt2-wb-askback"><b>{copy.heardWhy}</b><Line text={why} /></p>}
        {clear && <p className="dt2-wb-muted">{inCourse ? copy.heardKept : copy.heardKeptBoard}</p>}
      </div>
      <div className="dt2-wb-tell-bar">
        <button type="button" className={clear && hard.length === 0 ? 'dt2-btn dt2-btn-quiet' : 'dt2-btn dt2-btn-accent'} data-dt2-wb-act="retell-again" onClick={side.again}>{copy.heardSimpler}</button>
        <button type="button" className={clear && hard.length === 0 ? 'dt2-btn dt2-btn-accent' : 'dt2-btn'} data-dt2-wb-act="retell-close" onClick={side.close}>{clear ? copy.heardClose : copy.heardHide}</button>
      </div>
    </>
  )
}

function Wait({ side }: { readonly side: RetellSide }): ReactNode {
  const copy = useText()
  return (
    <>
      <Head side={side} mood={side.lost ? 'calm' : 'think'}>{side.lost ? copy.heardLost : copy.heardWait}</Head>
      <ol className="dt2-wb-told">{side.open?.lines.map(({ text }, i) => <li key={i} data-heard="none"><Icon name="more" size={16} /><p>{text}</p></li>)}</ol>
      <div className="dt2-wb-tell-bar">
        {side.lost && <button type="button" className="dt2-btn dt2-btn-accent" data-dt2-wb-act="retell-retry" disabled={side.busy} onClick={side.retry}>{copy.heardRetry}</button>}
        <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-wb-act="retell-close" onClick={side.close}>{copy.heardHide}</button>
      </div>
    </>
  )
}

/** 白板下沿的面板，讲课的控制台先让开。`desk`：面前摆的是图和数据，不是整块白板。 */
export function RetellDock({ side, desk, inCourse }: { readonly side: RetellSide; readonly desk: boolean; readonly inCourse: boolean }): ReactNode {
  return <footer className="dt2-wb-dock dt2-wb-tell" data-dt2-wb-tell={side.stage}>{side.stage === 'tell' ? <Tell side={side} desk={desk} /> : side.stage === 'wait' ? <Wait side={side} /> : <HeardBack side={side} inCourse={inCourse} />}</footer>
}
