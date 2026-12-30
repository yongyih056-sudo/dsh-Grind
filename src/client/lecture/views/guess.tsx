/**
 * 先猜再讲：图还空着的时候停下来，学习者自己选「我先试试」还是「直接听」。
 * 两个按钮一样大，不劝，不打分；勾上「以后都这样」就不再问，在设置里随时能改回来。
 */
import type { KeyboardEvent, PointerEvent, ReactNode, RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'

import { GUESS_POINTS, guessXs, nailed, verdictText } from '../../../model/lecture/guess.js'
import type { GuessAction } from '../../../model/lecture/guess.js'
import type { PlotLayout } from '../../../model/lecture/layout.js'
import type { Guess, PlotAction } from '../../../model/lecture/types.js'
import { Icon } from '../../ui/icons.js'
import { TutorReaction } from '../../ui/tutor.js'
import { spot } from '../circle/spots.js'
import { setBoardPrefs, useBoardPrefs } from '../prefs.js'
import { shownOf } from '../../../model/lecture/said.js'
import { Line } from '../../ui/words.js'
import { useLocale, useText } from '../text.js'
import { follow } from './drag.js'

/** 这张图轮到学习者了没有。 */
export interface Turn {
  /** 图还空着。中间去听回答时也空着，只是先不能画。 */
  readonly waiting: boolean
  readonly live: boolean
  readonly guess: Guess | undefined
  /** 正讲到这张图。导师的反应只在这时候露面，讲到下一步就走。 */
  readonly now: boolean
  /** 差在哪那句话写出来了，别让控制条挡着。 */
  readonly onNote?: () => void
  readonly decide: (guess: Guess) => void
  /** 请导师讲讲自己哪里想错了。没有导师在的地方不给。 */
  readonly onAsk?: ((text: string) => void) | undefined
}

/** 正在动手猜。偏好是「先试试」时，不用再点一次。 */
export function useTrying(turn: Turn): readonly [trying: boolean, start: () => void] {
  const { trying } = useBoardPrefs()
  const [started, setStarted] = useState(false)
  return [turn.waiting && (started || trying === 'try'), () => setStarted(true)]
}

export function TurnBar({ invite, turn, trying, ready, touched, onStart, onReset, onReveal, children }: {
  /** 导师的那句邀请。念过就没了，所以写在图下面。 */
  readonly invite: string | undefined
  readonly turn: Turn; readonly trying: boolean
  /** 都猜完了，可以看真的。 */
  readonly ready: boolean; readonly touched: boolean
  readonly onStart: () => void; readonly onReset: () => void; readonly onReveal: () => void
  /** 怎么动手，或者几个选项：放在问题和按钮中间。 */
  readonly children?: ReactNode
}): ReactNode {
  const copy = useText()
  const [always, setAlways] = useState(false)
  if (!turn.live) return null
  if (!trying) {
    const choose = (way: 'try' | 'listen'): void => {
      if (way === 'try') onStart()
      else turn.decide(null)
      if (always) setBoardPrefs({ trying: way })
    }
    return (
      <div className="dt2-wb-turn" data-dt2-wb-turn="choose">
        <p className="dt2-wb-invite"><Line text={shownOf(invite ?? '')} /></p>
        <div className="dt2-wb-turn-ways">
          <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-wb-act="try-first" onClick={() => choose('try')}><Icon name="edit" />{copy.tryFirst}</button>
          <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-wb-act="just-listen" onClick={() => choose('listen')}><Icon name="sound" />{copy.justListen}</button>
        </div>
        <label className="dt2-wb-always"><input type="checkbox" checked={always} onChange={(event) => setAlways(event.target.checked)} />{copy.always}</label>
      </div>
    )
  }
  return (
    <div className="dt2-wb-turn" data-dt2-wb-turn="try">
      <p className="dt2-wb-invite"><Line text={shownOf(invite ?? '')} /></p>
      {children}
      <div className="dt2-wb-turn-ways">
        <button type="button" className={ready ? 'dt2-btn dt2-btn-accent' : 'dt2-btn'} data-dt2-wb-act="reveal" disabled={!ready} onClick={onReveal}>{copy.reveal}</button>
        {touched && <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-wb-act="redo-guess" onClick={onReset}>{copy.redoGuess}</button>}
        <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-wb-act="just-listen" onClick={() => turn.decide(null)}>{copy.giveUp}</button>
      </div>
    </div>
  )
}

/** 真的画出来以后，图下面留着一句：差在哪。 */
export function TurnNote({ action, turn, label }: { readonly action: GuessAction; readonly turn: Turn; readonly label: string }): ReactNode {
  const copy = useText()
  const locale = useLocale()
  const { guess, onAsk } = turn
  useEffect(() => { if (turn.now) turn.onNote?.() }, [turn.now])
  if (!guess) return null
  const what = verdictText(action, guess, locale)
  const close = nailed(action, guess)
  return (
    <div className="dt2-wb-turn dt2-wb-turn-note" data-dt2-wb-turn="done">
      {turn.now && action.type !== 'physics' && <TutorReaction kind={close ? 'right' : 'miss'} />}
      <p><b>{label}</b><Line text={what} /></p>
      {onAsk && !close && <button type="button" className="dt2-btn-link" data-dt2-wb-act="why-mine" onClick={() => onAsk(copy.askMine(what))}><Icon name="hand" size={15} />{copy.aboutMine}</button>}
    </div>
  )
}

/** 画了一半的线：还没画到的地方是 null。第一个点是给出来的。 */
export type Draft = readonly (number | null)[]
export const blankDraft = (start: number): Draft => Array.from({ length: GUESS_POINTS }, (_, i) => (i === 0 ? start : null))
const LAST = GUESS_POINTS - 1

const lineOf = (plot: PlotLayout, xs: readonly number[], ys: Draft): string =>
  ys.flatMap((y, i) => (y === null ? [] : [`${plot.toX(xs[i]!).toFixed(1)} ${Math.min(plot.frame.bottom, Math.max(plot.frame.top, plot.toY(y))).toFixed(1)}`])).map((at, i) => (i ? 'L' : 'M') + at).join('')

/** 盖在空坐标上的一层：先摆出起点；要试的话按住往右画，画过的地方再画一遍就改掉。用键盘时左右走、上下改高低。 */
export function DrawLayer({ plot, action, svg, draft, live, onChange }: {
  readonly plot: PlotLayout; readonly action: PlotAction; readonly svg: RefObject<SVGSVGElement | null>
  readonly draft: Draft; readonly live: boolean; readonly onChange: (draft: Draft) => void
}): ReactNode {
  const copy = useText()
  const { frame } = plot
  const xs = guessXs(action)
  /** 手动得快时，几次移动会赶在重画之前到，所以另外记着最新的样子。 */
  const now = useRef(draft)
  now.current = draft
  const [at, setAt] = useState(0)
  const top = (frame.top - plot.toY(0)) / (plot.toY(1) - plot.toY(0))
  const bottom = (frame.bottom - plot.toY(0)) / (plot.toY(1) - plot.toY(0))

  /** 从 `from` 连到 `to`，中间跳过的也补上。快到头了就一直连到头。 */
  const put = (from: number | null, to: number, value: number): void => {
    const next = [...now.current]
    const y = Math.min(top, Math.max(bottom, value))
    const start = from === null ? null : next[from]!
    if (from !== null && start !== null) for (let i = Math.min(from, to); i <= Math.max(from, to); i += 1) if (i > 0) next[i] = start! + ((y - start!) * (i - from)) / ((to - from) || 1)
    if (to > 0) next[to] = y
    if (to >= LAST - 2) for (let i = to + 1; i <= LAST; i += 1) next[i] = y
    now.current = next
    onChange(next)
  }
  const grab = (event: PointerEvent): void => {
    let last: number | null = null
    let first = true
    follow(event, svg, ({ x, y }) => {
      const index = Math.min(LAST, Math.max(0, Math.round((((x * plot.width) - frame.left) / (frame.right - frame.left)) * LAST)))
      // 从没画过的地方起笔，就和前面画过的接上，不会断开
      if (first && now.current[index] === null) last = now.current.findLastIndex((one) => one !== null)
      first = false
      put(last, index, (y * plot.height - plot.toY(0)) / (plot.toY(1) - plot.toY(0)))
      last = index
    })
  }
  const keys = (event: KeyboardEvent): void => {
    const [across, up] = [{ ArrowLeft: -2, ArrowRight: 2 }[event.key] ?? 0, { ArrowDown: -1, ArrowUp: 1 }[event.key] ?? 0]
    if (!across && !up) return
    event.preventDefault()
    event.stopPropagation()
    const to = Math.min(LAST, Math.max(up ? 1 : 0, at + across))
    const here = now.current[to] ?? now.current.findLast((one) => one !== null) ?? 0
    if (to > 0 && (up || now.current[to] === null)) put(up ? null : now.current.findLastIndex((one) => one !== null), to, here + (up * (top - bottom)) / 25)
    setAt(to)
  }
  const drawn = draft.filter((one) => one !== null).length
  const here = draft[at]
  return (
    <g className="dt2-wb-draw" data-live={live ? '' : undefined}>
      <path className="dt2-wb-mine" d={lineOf(plot, xs, draft)} />
      <circle className="dt2-wb-mine-dot" cx={plot.toX(xs[0]!)} cy={plot.toY(draft[0] ?? 0)} r={6.5} />
      {live && drawn === 1 && <text className="dt2-wb-draw-hint" x={(frame.left + frame.right) / 2} y={(frame.top + frame.bottom) / 2}>{copy.drawHere}</text>}
      {live && <rect x={0} y={0} width={plot.width} height={frame.bottom + 6} tabIndex={0} role="slider" aria-label={copy.drawLabel} aria-valuemin={Number(bottom.toPrecision(3))} aria-valuemax={Number(top.toPrecision(3))} aria-valuenow={here ?? 0} aria-valuetext={`x ${Number(xs[at]!.toPrecision(3))}, y ${Number((here ?? 0).toPrecision(3))}`} onPointerDown={grab} onKeyDown={keys} />}
    </g>
  )
}

/** 猜的那条线留在图上，和真的之间涂上颜色。`part`：真的画到了几成。 */
export function MineLayer({ plot, action, guess, part, label }: { readonly plot: PlotLayout; readonly action: PlotAction; readonly guess: readonly number[]; readonly part: number; readonly label: string }): ReactNode {
  const { frame, toX, toY, fn } = plot
  const xs = guessXs(action)
  const inside = (y: number): number => Math.min(frame.bottom, Math.max(frame.top, toY(y)))
  const upTo = Math.round(part * LAST)
  const real = xs.slice(0, upTo + 1).map((x) => `${toX(x).toFixed(1)} ${inside(fn(x)).toFixed(1)}`).reverse()
  // 名字写在离真的最远的地方，朝外的那一侧，不压住哪条线
  const gaps = xs.map((x, i) => (i > 4 && i < LAST - 4 ? inside(guess[i]!) - inside(fn(x)) : 0))
  const at = gaps.reduce((best, gap, i) => (Math.abs(gap) > Math.abs(gaps[best]!) ? i : best), Math.round(LAST / 2))
  const y = inside(guess[at]!) + (gaps[at]! > 0 ? 22 : -12)
  return (
    <g>
      {upTo > 0 && <path className="dt2-wb-gap" d={`${lineOf(plot, xs, guess.slice(0, upTo + 1))}L${real.join('L')}Z`} />}
      <path className="dt2-wb-mine" {...spot('mine', label, 'line')} d={lineOf(plot, xs, guess)} />
      <text className="dt2-wb-mine-label" {...spot('mine', label)} x={toX(xs[at]!)} y={Math.min(frame.bottom - 6, Math.max(frame.top + 12, y))} textAnchor="middle">{label}</text>
    </g>
  )
}
