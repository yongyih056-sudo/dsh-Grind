/** 函数图上的点：在曲线上的顺着线滑，离开线的上下左右都能去。一张图上可以同时摆几个，各有各的名字。 */
import type { KeyboardEvent, PointerEvent, ReactNode, RefObject } from 'react'

import { plainMath } from '../../../model/lecture/ink.js'
import { Label } from '../../ui/label.js'
import { dropAt, freeRange, plotNumber, slopeAt, tidyStep } from '../../../model/lecture/layout.js'
import type { PlotLayout, Pt } from '../../../model/lecture/layout.js'
import type { PlotAction, PointAction } from '../../../model/lecture/types.js'
import { spot as named } from '../circle/spots.js'
import type { At } from '../fold.js'
import type { LecturePlayer } from '../player.js'
import { useText } from '../text.js'
import { follow } from './drag.js'
import { areaOf, crossed, dotArea, hits } from './plot-names.js'
import type { Anchor, Area } from './plot-names.js'
import { ease, useProgress } from './progress.js'

interface Spot { readonly dx: number; readonly dy: number; readonly anchor: Anchor }
/** 同一个点先后去过的地方。没起名的都算同一个点。 */
export interface Track { readonly name: string; readonly moves: readonly At<PointAction>[]; readonly last: At<PointAction> }
/** 学习者自己拖到的地方。导师再动这个点时作废。 */
export interface Held extends Pt { readonly key: number }

export function tracksOf(points: readonly At<PointAction>[]): Track[] {
  const byName = new Map<string, At<PointAction>[]>()
  for (const point of points) byName.set(point.action.name ?? '', [...(byName.get(point.action.name ?? '') ?? []), point])
  return [...byName].map(([name, moves]) => ({ name, moves, last: moves.at(-1)! }))
}
/** 这个点算不算在曲线上：没写 y 的当然在；写了 y、但和曲线在该处的高度在图上差不到 2 像素的也在（模型常给线上点顺手写 y）。 */
export const onCurve = (plot: PlotLayout, { x, y }: Pick<PointAction, 'x' | 'y'>): boolean => {
  if (y === undefined) return true
  const line = plot.fn(x)
  return Number.isFinite(line) && Math.abs(plot.toY(y) - plot.toY(line)) < 2
}
export const isFree = (plot: PlotLayout, { last }: Track): boolean => !onCurve(plot, last.action)
const placeOf = (plot: PlotLayout, { x, y }: PointAction): Pt => ({ x, y: y ?? plot.fn(x) })

export const short = plotNumber
/** 高低留在框里。 */
const inside = ({ frame, toY }: PlotLayout, y: number): number => Math.min(frame.bottom, Math.max(frame.top, toY(y)))
const spotOf = (plot: PlotLayout, at: Pt): Pt => ({ x: plot.toX(at.x), y: inside(plot, at.y) })
/** 这几个点停下来以后各占哪块地方，连同右上方写标签的位置。 */
export const dotRooms = (plot: PlotLayout, points: readonly PointAction[]): Area[] => points.map((point) => { const own = dotArea(spotOf(plot, placeOf(plot, point))); return { ...own, right: own.right + 60, top: own.top - 14 } })
/** 自己拖开以后，导师给那个位置起的名字就不对了，只写坐标。 */
const readAt = (plot: PlotLayout, at: Pt) => [short(at.x, plot.xSpan), short(at.y, plot.yMax - plot.yMin)]
const captionOf = (plot: PlotLayout, { last }: Track, at: Pt, held: boolean): string =>
  `${last.action.label && !held ? `${plainMath(last.action.label)}  ` : ''}(${readAt(plot, at).join(', ')})`

const SPOTS: readonly Spot[] = [
  { dx: 12, dy: -10, anchor: 'start' }, { dx: -12, dy: -10, anchor: 'end' }, { dx: 0, dy: -18, anchor: 'middle' },
  { dx: 0, dy: -44, anchor: 'middle' }, { dx: 12, dy: 22, anchor: 'start' }, { dx: -12, dy: 22, anchor: 'end' },
  { dx: 0, dy: 25, anchor: 'middle' },
]
const labelArea = (at: Pt, { dx, dy, anchor }: Spot, text: string): Area => areaOf(at.x + dx, at.y + dy, anchor, text)

/** 每个点的标签放哪边：不挡曲线，也不压着别的点、它们的标签和曲线的名字（`names`）。按终点选，滑动时就不会跳来跳去。 */
export function placeLabels(plot: PlotLayout, tracks: readonly Track[], held: Readonly<Record<string, Held>>, names: readonly Area[] = []): Spot[] {
  const rests = tracks.map((track) => { const at = held[track.name] ?? placeOf(plot, track.last.action); return { at: spotOf(plot, at), text: captionOf(plot, track, at, track.name in held) } })
  const taken: Area[] = [...names]
  return rests.map(({ at, text }, i) => {
    const others = [...taken, ...rests.flatMap((rest, k) => (k === i ? [] : [dotArea(rest.at)]))]
    // 后画的引线会盖过前面的字。特别是三个点同高时，中间的数字可以紧靠自己下方。
    const guides = rests.flatMap(({ at: { x, y } }, k) => {
      if (k === i) return []
      const lines = [{ left: x - 2, right: x + 2, top: y, bottom: plot.frame.bottom }]
      if (isFree(plot, tracks[k]!)) lines.push({ left: plot.frame.left, right: x, top: y - 2, bottom: y + 2 })
      return lines
    })
    const cost = (spot: Spot): number => {
      const box = labelArea(at, spot, text)
      const outside = box.left < plot.frame.left || box.right > plot.frame.right || box.top < plot.frame.top - 6 || box.bottom > plot.frame.bottom
      return (outside ? 1000 : 0) + hits(box, others) * 200 + hits(box, guides) * 40 + crossed(plot, box)
    }
    const best = SPOTS.reduce((found, spot) => (cost(spot) < cost(found) ? spot : found))
    taken.push(labelArea(at, best, text))
    return best
  })
}

export function PlotDot({ track, stops, spot, held, onHold, action, plot, player, svg, drawn }: {
  readonly stops: readonly number[]
  readonly track: Track; readonly spot: Spot; readonly held: Held | undefined; readonly onHold: (at: Pt) => void
  readonly action: PlotAction; readonly plot: PlotLayout; readonly player: LecturePlayer; readonly svg: RefObject<SVGSVGElement | null>; readonly drawn: number
}): ReactNode {
  const copy = useText()
  const { moves, last } = track
  const sliding = ease(useProgress(player, last.beat))
  const free = isFree(plot, track)
  const { frame } = plot
  const span = action.xMax - action.xMin
  const [from, to] = [placeOf(plot, moves.at(-2)?.action ?? last.action), placeOf(plot, last.action)]
  // 两头都在线上就顺着线滑，不然直着走过去
  const along = !free && onCurve(plot, moves.at(-2)?.action ?? last.action)
  const x = sliding === 1 ? to.x : from.x + (to.x - from.x) * sliding
  const at: Pt = held ?? { x, y: along ? plot.fn(x) : from.y + (to.y - from.y) * sliding }
  const dot = { x: plot.toX(at.x), y: inside(plot, at.y) }
  const slope = last.action.tangent && !free ? slopeAt(plot.fn, at.x, span) : undefined
  const caption = captionOf(plot, track, at, held !== undefined)
  const key = track.name ? `dot-${track.name}` : 'dot'
  const live = drawn === 1 && sliding === 1

  const alongCurve = (value: number): void => {
    const onLine = Math.min(action.xMax, Math.max(action.xMin, value))
    const y = plot.fn(onLine)
    if (Number.isFinite(y)) onHold({ x: onLine, y })
  }
  const grab = (event: PointerEvent): void => {
    const box = svg.current?.getBoundingClientRect()
    if (!box?.width) return
    // 抓的是圆内某处。记住它离圆心的距离，手回到原处，点也回到原处。
    const offset = Math.max(-16, Math.min(16, (event.clientX - box.left) / box.width * plot.width - dot.x))
    follow(event, svg, (hand) => {
      const px = { x: hand.x * plot.width, y: hand.y * plot.height }
      if (free) return onHold(dropAt(action, plot, px, to))
      const value = action.xMin + ((px.x - offset - frame.left) / (frame.right - frame.left)) * span
      const size = span / 200
      const grid = to.x + Math.round((value - to.x) / size) * size
      const nearest = stops.reduce((best, v) => Math.abs(v - value) < Math.abs(best - value) ? v : best, to.x)
      alongCurve(Math.abs(nearest - value) <= size / 2 ? nearest : grid)
    })
  }
  const nudge = (event: KeyboardEvent): void => {
    const right = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    const up = !free ? 0 : event.key === 'ArrowDown' ? -1 : event.key === 'ArrowUp' ? 1 : 0
    if (!right && !up) return
    event.preventDefault()
    event.stopPropagation()
    if (!free) {
      // 把零点、题给点和边界插入原键盘刻度，正反方向经过同一组位置。
      const size = span / 50
      const index = Math.floor(right * (at.x - to.x) / size + 1e-9) + 1
      const next = to.x + right * index * size
      const stop = stops.reduce((best, v) => right * (v - at.x) > 0 && right * (v - best) < 0 ? v : best, next)
      return alongCurve(stop)
    }
    const range = freeRange(action, plot)
    const step = (value: number, by: number, [low, high]: readonly [number, number], size: number): number => (by ? Number(Math.min(high, Math.max(low, value + by * tidyStep(size / 50))).toPrecision(12)) : value)
    onHold({ x: step(at.x, right, range.x, span), y: step(at.y, up, range.y, plot.yMax - plot.yMin) })
  }
  /** 切线往两头伸出去一样长。 */
  const tangent = (): string => {
    if (slope === undefined || !Number.isFinite(slope)) return ''
    const [ux, uy] = [plot.toX(1) - plot.toX(0), (plot.toY(1) - plot.toY(0)) * slope]
    const scale = 92 / (Math.hypot(ux, uy) || 1)
    return `M${dot.x - ux * scale} ${dot.y - uy * scale}L${dot.x + ux * scale} ${dot.y + uy * scale}`
  }

  return (
    <>
      {!held && moves.slice(0, -1).map(({ action: old, beat }) => <circle key={beat} className="dt2-wb-ghost" cx={plot.toX(old.x)} cy={inside(plot, placeOf(plot, old).y)} r={4.5} />)}
      {/* 几个点叠在一竖排时，别的点引下来的虚线会压在上面。只有拖的那一圈接鼠标，才不会被挡住 */}
      <g opacity={moves.length > 1 ? 1 : sliding} pointerEvents="none" data-dot={track.name} data-at={readAt(plot, at).join(',')}>
        {slope !== undefined && <path className="dt2-wb-tangent" {...named('tangent', copy.spots.tangent(short(slope)), 'line')} d={tangent()} />}
        {/* 离开线的点，横着也引一条到纵轴，才读得出多高 */}
        <path className="dt2-wb-drop" d={`M${dot.x} ${dot.y}V${frame.bottom}${free ? `M${dot.x} ${dot.y}H${frame.left}` : ''}`} fill="none" />
        <circle className="dt2-wb-dot" {...named(key, copy.spots.point(caption))} cx={dot.x} cy={dot.y} r={6.5} />
        <text className="dt2-wb-dot-label" {...named(key, copy.spots.point(caption))} x={dot.x + spot.dx} y={Math.max(frame.top + 12, dot.y + spot.dy)} textAnchor={spot.anchor}><Label text={caption} /></text>
        {live && <circle className="dt2-wb-grab" pointerEvents="all" cx={dot.x} cy={dot.y} r={16} tabIndex={0} role="slider" aria-label={free ? copy.dragFree : copy.dragHint} aria-valuemin={free ? freeRange(action, plot).y[0] : action.xMin} aria-valuemax={free ? plot.yMax : action.xMax} aria-valuenow={free ? at.y : at.x} aria-valuetext={caption} onPointerDown={grab} onKeyDown={nudge} />}
      </g>
    </>
  )
}
