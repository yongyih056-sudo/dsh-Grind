/**
 * 一块板书：整块先排好版，字都藏着，再一个个显示，所以写的时候不会跳行。
 * 逐字显示直接改 DOM 的 class，不让 React 每一帧重画几百个字。
 */
import type { ReactNode } from 'react'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { findSnippet, parseInk, unitsOf, weightOf } from '../../../model/lecture/ink.js'
import type { Block, Unit } from '../../../model/lecture/ink.js'
import type { CrossAction, MarkAction, NoteStyle } from '../../../model/lecture/types.js'
import { Icon } from '../../ui/icons.js'
import type { IconName } from '../../ui/icons.js'
import { tex } from '../../ui/tex.js'
import type { At, Item } from '../fold.js'
import type { LecturePlayer } from '../player.js'
import { useText } from '../text.js'
import { Aside, asidesOf } from './aside.js'
import { ease, progressAt, useProgress } from './progress.js'

/** `shown`：不用等着写出来，一开始就在。 */
export function UnitView({ unit, index, shown }: { readonly unit: Unit; readonly index: number; readonly shown?: boolean }): ReactNode {
  if (unit.kind === 'math') return <span data-u={index} className={shown ? 'dt2-wb-math dt2-wb-on' : 'dt2-wb-math'} dangerouslySetInnerHTML={{ __html: tex(unit.tex, unit.display) }} />
  if (unit.ch === '\n') return <span data-u={index}><br /></span>
  return <span data-u={index} className={shown ? 'dt2-wb-on' : unit.code ? 'dt2-wb-code' : unit.bold ? 'dt2-wb-bold' : undefined}>{unit.ch}</span>
}

/** 圈边上的一句：接在第几个字所在的那一行底下。 */
interface Beside { readonly mark: At<MarkAction>; readonly from: number; readonly no: number }
/** 文字内容不变就不重画，已经显示出来的字才不会被 React 改回去。 */
const Ink = memo(function Ink({ blocks, asides, player }: { readonly blocks: readonly Block[]; readonly asides: readonly Beside[]; readonly player: LecturePlayer }): ReactNode {
  let index = 0
  return blocks.map((block, at) => {
    const first = index
    const units = block.units.map((unit) => <UnitView key={index} unit={unit} index={index++} />)
    return (
      <div key={at} className={`dt2-wb-line dt2-wb-line-${block.kind}`}>
        {block.marker !== undefined && <span className="dt2-wb-marker" data-u={first}>{block.marker}</span>}
        <div className="dt2-wb-line-body">{units}{asides.filter(({ from }) => from >= first && from < first + block.units.length).map(({ mark, from, no }) => <Aside key={no} mark={mark} under={`[data-u="${from}"]`} no={no} player={player} />)}</div>
      </div>
    )
  })
})

export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** 被标记的字在卡片里的位置，换行时每行一个框。 */
function measure(root: HTMLElement, from: number, to: number): Box[] {
  const origin = root.getBoundingClientRect()
  const lines: { l: number; t: number; r: number; b: number }[] = []
  for (const el of root.querySelectorAll<HTMLElement>('.dt2-wb-line-body [data-u]')) {
    const index = Number(el.dataset.u)
    if (index < from || index > to) continue
    const rect = el.getBoundingClientRect()
    if (rect.width === 0) continue
    const line = lines.at(-1)
    const middle = (rect.top + rect.bottom) / 2
    if (line && middle > line.t && middle < line.b && rect.left >= line.l) {
      line.r = Math.max(line.r, rect.right)
      line.t = Math.min(line.t, rect.top)
      line.b = Math.max(line.b, rect.bottom)
    } else lines.push({ l: rect.left, t: rect.top, r: rect.right, b: rect.bottom })
  }
  return lines.map(({ l, t, r, b }) => ({ x: l - origin.left, y: t - origin.top, w: r - l, h: b - t }))
}

/** 划掉：从字的中间横着拉一笔，手一抖稍微有点斜。 */
const strikePath = ({ x, y, w, h }: Box): string => `M${x - 4} ${y + h * 0.6}q${w * 0.28} ${-h * 0.14} ${w * 0.52} ${-h * 0.04}T${x + w + 5} ${y + h * 0.48}`

/** 手画的圈：绕一圈多一点，半径慢慢变，首尾不完全接上。 */
export function loopPath({ x, y, w, h }: Box): string {
  const [cx, cy, rx, ry] = [x + w / 2, y + h / 2, w / 2 + 5, h / 2 + 3]
  const points = Array.from({ length: 45 }, (_, i) => {
    const angle = -2.2 + (i / 44) * Math.PI * 2.14
    const drift = 1 + 0.035 * Math.sin(i * 0.61 + w) + (i / 44) * 0.05
    return `${(cx + Math.cos(angle) * rx * drift).toFixed(1)} ${(cy + Math.sin(angle) * ry * drift).toFixed(1)}`
  })
  return `M${points.join('L')}`
}

/** 书页上正讲着的那一处：不管导师圈的还是划的，底下都涂亮。`edge`：页边空白的地方，在那儿竖一条，走神回来一眼找得到。 */
export function Lit({ boxes, edge }: { readonly boxes: readonly Box[]; readonly edge?: number | undefined }): ReactNode {
  if (boxes.length === 0) return null
  const [top, bottom] = [Math.min(...boxes.map(({ y }) => y)), Math.max(...boxes.map(({ y, h }) => y + h))]
  return <g className="dt2-wb-lit">{boxes.map(({ x, y, w, h }, i) => <rect key={i} x={x - 3} y={y - 2} width={w + 6} height={h + 4} rx={4} />)}{edge !== undefined && <path d={`M${edge} ${top}V${bottom}`} />}</g>
}

/** `lit`：书页上最新的一处。 */
export function Mark({ mark, boxes, player, lit = false, edge }: { readonly mark: At<MarkAction | CrossAction>; readonly boxes: readonly Box[]; readonly player: LecturePlayer; readonly lit?: boolean; readonly edge?: number }): ReactNode {
  const p = ease(useProgress(player, mark.beat))
  if (p === 0) return null
  const drawn = boxes.map((box, i) => {
    const part = Math.min(1, Math.max(0, p * boxes.length - i))
    if (mark.action.type === 'cross') return <path key={i} className="dt2-wb-stroke" d={strikePath(box)} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - part} />
    if (mark.action.area) return <rect key={i} className="dt2-wb-area" x={box.x} y={box.y} width={box.w} height={box.h} rx={6} opacity={part} />
    if (mark.action.style === 'highlight') return <rect key={i} className="dt2-wb-hl" x={box.x - 2} y={box.y} width={(box.w + 4) * part} height={box.h} rx={3} />
    const d = mark.action.style === 'circle' ? loopPath(box) : `M${box.x - 1} ${box.y + box.h + 1}q${box.w / 2} 3 ${box.w + 2} -0.5`
    return <path key={i} className="dt2-wb-stroke" d={d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - part} />
  })
  return lit ? <><Lit boxes={boxes} edge={edge} />{drawn}</> : drawn
}

const STICKERS: Record<NoteStyle, IconName> = { key: 'spark', example: 'edit', careful: 'alert' }

export function WriteCard({ item, player }: { readonly item: Extract<Item, { kind: 'write' }>; readonly player: LecturePlayer }): ReactNode {
  const copy = useText()
  const root = useRef<HTMLDivElement | null>(null)
  const pen = useRef<SVGSVGElement | null>(null)
  const { text, style } = item.action
  const blocks = useMemo(() => parseInk(text), [text])
  const units = useMemo(() => unitsOf(blocks), [blocks])
  const [size, setSize] = useState(0)

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return undefined
    const byUnit: HTMLElement[][] = units.map(() => [])
    for (const span of el.querySelectorAll<HTMLElement>('[data-u]')) byUnit[Number(span.dataset.u)]?.push(span)
    // 每个字从第几份开始写。公式占好几份，写到一半时只露出左边一截
    let total = 0
    const starts = units.map((unit) => { const at = total; total += weightOf(unit); return at })
    let shown = 0
    let half: HTMLElement | undefined
    const draw = (): void => {
      const p = progressAt(player, item.beat)
      const done = p * total
      let count = p === 0 ? 0 : shown
      while (count < units.length && starts[count]! + 0.5 <= done) count += 1
      while (count > 0 && starts[count - 1]! + 0.5 > done) count -= 1
      for (; shown < count; shown += 1) for (const span of byUnit[shown] ?? []) span.classList.add('dt2-wb-on')
      for (; shown > count; shown -= 1) for (const span of byUnit[shown - 1] ?? []) span.classList.remove('dt2-wb-on')
      const tip = p > 0 && p < 1 ? byUnit[count - 1]?.at(-1) : undefined
      const weight = units[count - 1]?.kind === 'math' ? weightOf(units[count - 1]!) : 1
      const part = tip && weight > 1 ? Math.min(1, (done - starts[count - 1]!) / weight) : 1
      if (half && half !== tip) half.style.clipPath = ''
      half = tip
      if (tip) tip.style.clipPath = part < 1 ? `inset(-8px ${((1 - part) * 100).toFixed(1)}% -8px -4px)` : ''
      if (pen.current) {
        pen.current.style.display = tip ? 'block' : 'none'
        if (tip) pen.current.style.transform = `translate(${tip.offsetLeft + tip.offsetWidth * part}px, ${tip.offsetTop + tip.offsetHeight - 20}px)`
      }
    }
    draw()
    return player.onFrame(draw)
  }, [player, units, item.beat])

  // 宽度变了会重新换行，圈的位置要跟着重量
  useEffect(() => {
    const el = root.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => setSize(el.clientWidth * 10_000 + el.clientHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const [boxes, setBoxes] = useState<readonly (readonly Box[])[]>([])
  const marks = item.marks
  const markKey = marks.map(({ beat }) => beat).join()
  const asides = useMemo((): Beside[] => (
    asidesOf(marks, item.planned).flatMap((mark, no) => { const found = findSnippet(units, mark.action.snippet); return found ? [{ mark, from: found.from, no }] : [] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [markKey, units])
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    setBoxes(marks.map(({ action }) => {
      const found = findSnippet(units, action.snippet ?? '')
      return found ? measure(el, found.from, found.to) : []
    }))
    // marks 每次重算画面都是新数组，用 markKey 判断内容有没有变
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markKey, units, size])

  return (
    <div ref={root} className="dt2-wb-note" data-style={style}>
      {style && <span className="dt2-wb-sticker"><Icon name={STICKERS[style]} size={15} />{copy.stickers[style]}</span>}
      <svg className="dt2-wb-marks" aria-hidden="true">{marks.map((mark, i) => <Mark key={mark.beat} mark={mark} boxes={boxes[i] ?? []} player={player} />)}</svg>
      <Ink blocks={blocks} asides={asides} player={player} />
      <svg ref={pen} className="dt2-wb-pen" width="18" height="20" viewBox="0 0 18 20" aria-hidden="true">
        <g transform="rotate(38 1 19)">
          <path className="dt2-wb-pen-tip" d="M-1.2 19L-3 13H5L3.2 19z" />
          <path className="dt2-wb-pen-body" d="M-4 13.5V-12a2 2 0 0 1 2-2H4a2 2 0 0 1 2 2V13.5z" />
          <path className="dt2-wb-pen-cap" d="M-4-4H6V1H-4z" />
        </g>
      </svg>
    </div>
  )
}
