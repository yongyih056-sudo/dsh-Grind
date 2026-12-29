/** 函数图像：曲线从左往右画出来，点沿着曲线滑，可以带着切线、涂出一块面积。讲完以后点可以自己拖。 */
import type { ReactNode } from 'react'
import { useMemo, useRef, useState } from 'react'

import { plainMath } from '../../../model/lecture/ink.js'
import { Label } from '../../ui/label.js'
import { layoutPlot, slopeAt } from '../../../model/lecture/layout.js'
import type { PlotLayout, Pt } from '../../../model/lecture/layout.js'
import type { AreaAction } from '../../../model/lecture/types.js'
import { axis, spot as named } from '../circle/spots.js'
import type { At, Item } from '../fold.js'
import type { LecturePlayer } from '../player.js'
import { useText } from '../text.js'
import { blankDraft, DrawLayer, MineLayer, TurnBar, TurnNote, useTrying } from './guess.js'
import type { Turn } from './guess.js'
import { dotRooms, isFree, onCurve, placeLabels, PlotDot, short, tracksOf } from './plot-dot.js'
import type { Held } from './plot-dot.js'
import { endName, titleName } from './plot-names.js'
import { ease, useProgress } from './progress.js'

/** 断开的地方抬笔，`part` 是画到了几成。 */
function pathOf(points: readonly (Pt | null)[], part: number): string {
  let path = ''
  let down = false
  for (const point of points.slice(0, Math.ceil(part * points.length))) {
    if (point) path += `${down ? 'L' : 'M'}${+point.x.toFixed(6)} ${+point.y.toFixed(6)}`
    down = point !== null
  }
  return path
}

function Curve({ points, tone, label, beat, player, plot }: { readonly points: readonly (Pt | null)[]; readonly tone: number; readonly label: string; readonly beat: number; readonly player: LecturePlayer; readonly plot: PlotLayout }): ReactNode {
  const { spots } = useText()
  const p = useProgress(player, beat)
  const name = endName(plot, points, plainMath(label))
  return (
    <g className={`dt2-tone-${tone}`}>
      <path className="dt2-wb-curve dt2-wb-curve-more" data-curve={plainMath(label)} d={pathOf(points, p)} />
      {name && p === 1 && <text className="dt2-wb-vec-label" {...named(`c${beat}`, spots.quote(plainMath(label)))} x={name.x} y={name.y} textAnchor={name.anchor}><Label text={plainMath(label)} /></text>}
    </g>
  )
}

function Area({ area, player, plot }: { readonly area: At<AreaAction>; readonly player: LecturePlayer; readonly plot: PlotLayout }): ReactNode {
  const { spots } = useText()
  const p = ease(useProgress(player, area.beat))
  const { from, to, label } = area.action
  if (p === 0) return null
  const inside = (y: number): number => Math.min(plot.frame.bottom, Math.max(plot.frame.top, y))
  const floor = inside(plot.toY(0))
  const edge = from + (to - from) * p
  const tops = Array.from({ length: 61 }, (_, i) => {
    const x = from + ((edge - from) * i) / 60
    const y = plot.fn(x)
    return `${plot.toX(x).toFixed(1)} ${(Number.isFinite(y) ? inside(plot.toY(y)) : floor).toFixed(1)}`
  })
  const middle = (from + to) / 2
  const top = inside(plot.toY(plot.fn(middle)))
  // 涂色的地方太矮，字就写到曲线外面
  const labelY = Math.abs(floor - top) < 34 ? Math.min(top, floor) - 12 : (floor + top) / 2 + 5
  const name = named(`a${area.beat}`, spots.area(label && plainMath(label)))
  return (
    <g>
      <path className="dt2-wb-area" {...name} data-spot-kind="weak" d={`M${plot.toX(from)} ${floor}L${tops.join('L')}L${plot.toX(edge)} ${floor}Z`} />
      {label && p === 1 && <text className="dt2-wb-area-label" {...name} x={plot.toX(middle)} y={labelY}><Label text={plainMath(label)} /></text>}
    </g>
  )
}

export function PlotCard({ item, player, width, turn }: { readonly item: Extract<Item, { kind: 'plot' }>; readonly player: LecturePlayer; readonly width: number; readonly turn: Turn }): ReactNode {
  const copy = useText()
  const { action, points: moves, curves, areas, planned } = item
  // 已经画上的在前，这一段里还会加的先算进高低。先后不变，接到下一段颜色也就不变
  const others = useMemo(() => { const drawn = curves.map((curve) => curve.action); return [...drawn, ...planned.filter((one) => one.type === 'curve').filter((curve) => !drawn.includes(curve))] }, [planned, curves.length])
  const marks = useMemo(() => [...planned, ...moves.map((move) => move.action)].filter(one => one.type === 'point'), [planned, moves])
  const asked = turn.waiting || turn.guess !== undefined
  const plot = useMemo(() => layoutPlot(action, width, others.map(({ fn }) => fn), asked,
    marks.flatMap(p => p.y === undefined ? [] : [p.y]), marks.flatMap(p => p.y === undefined ? [p.x] : [])), [action, width, others, asked, marks])
  const drawn = useProgress(player, item.beat)
  const settled = useProgress(player, moves.at(-1)?.beat ?? -1) === 1
  const { frame } = plot
  const svg = useRef<SVGSVGElement | null>(null)
  const tracks = useMemo(() => tracksOf(moves), [moves, moves.length])
  const [mine, setMine] = useState<Readonly<Record<string, Held>>>({})
  const held = Object.fromEntries(tracks.flatMap(({ name, moves: { length } }) => (mine[name]?.key === length ? [[name, mine[name]]] : [])))
  // 这一段里会加的线和点先都算上，讲到一半名字不会自己跳走
  const { title, names } = useMemo(() => {
    const ends = others.flatMap((curve, i) => endName(plot, plot.extra[i]?.points ?? [], plainMath(curve.label ?? curve.fn))?.area ?? [])
    const dots = dotRooms(plot, marks)
    const own = action.label ? titleName(plot, plainMath(action.label), [...ends, ...dots], asked) : undefined
    return { title: own, names: [...ends, ...(own ? [own.area] : [])] }
  }, [plot, others, marks, action, asked])
  const spots = placeLabels(plot, tracks, held, names)
  // 只用已经出现的点，避免拖动时提前泄露后续步骤。
  const stops = [action.xMin, action.xMax, ...moves.filter(({ action: p }) => onCurve(plot, p)).map(({ action: p }) => p.x)]
  if (action.xMin < 0 && action.xMax > 0) stops.push(0)

  const [trying, start] = useTrying(turn)
  const blank = useMemo(() => blankDraft(plot.fn(action.xMin)), [plot, action])
  const [draft, setDraft] = useState(blank)

  const live = moves.length > 0 && drawn === 1 && settled
  const sloped = tracks.find((track) => track.last.action.tangent && !isFree(plot, track))
  const slope = sloped && slopeAt(plot.fn, held[sloped.name]?.x ?? sloped.last.action.x, action.xMax - action.xMin)

  return (
    <div className="dt2-wb-figure">
      <svg ref={svg} className="dt2-wb-paper" {...axis(action.xMin, action.xMax, frame.left / plot.width, frame.right / plot.width)} width={plot.width} height={plot.height} role="group" aria-label={plainMath(action.label ?? (turn.waiting ? copy.drawLabel : action.fn))}>
        {plot.yTicks.map((tick) => (
          <g key={`y${tick}`}><path className={tick === 0 ? 'dt2-wb-axis' : 'dt2-wb-grid'} d={`M${frame.left} ${plot.toY(tick)}H${frame.right}`} /><text className="dt2-wb-tick" {...named(`y${tick}`, copy.spots.tick(false, String(tick)), 'weak')} x={frame.left - 8} y={plot.toY(tick) + 4} textAnchor="end">{tick}</text></g>
        ))}
        {plot.xTicks.map((tick) => (
          <g key={`x${tick}`}><path className={tick === 0 ? 'dt2-wb-axis' : 'dt2-wb-grid'} d={`M${plot.toX(tick)} ${frame.top}V${frame.bottom}`} /><text className="dt2-wb-tick" {...named(`t${tick}`, copy.spots.tick(true, String(tick)), 'weak')} x={plot.toX(tick)} y={frame.bottom + 18} textAnchor="middle">{tick}</text></g>
        ))}
        {action.yLabel && <text className="dt2-wb-axis-name" {...named('yname', copy.spots.quote(plainMath(action.yLabel)), 'weak')} x={6} y={16}><Label text={plainMath(action.yLabel)} /></text>}
        {action.xLabel && <text className="dt2-wb-axis-name" {...named('xname', copy.spots.quote(plainMath(action.xLabel)), 'weak')} x={frame.right} y={plot.height - 8} textAnchor="end"><Label text={plainMath(action.xLabel)} /></text>}
        {areas.map((area) => <Area key={area.beat} area={area} player={player} plot={plot} />)}
        {curves.map(({ action: curve, beat }) => { const at = others.indexOf(curve); return <Curve key={beat} points={plot.extra[at]?.points ?? []} tone={(at % 3) + 1} label={curve.label ?? curve.fn} beat={beat} player={player} plot={plot} /> })}
        {turn.guess && <MineLayer plot={plot} action={action} guess={turn.guess} part={drawn} label={copy.mineDrawn} />}
        <path className="dt2-wb-curve" data-curve={curves.length > 0 && action.label ? plainMath(action.label) : ''} d={pathOf(plot.points, drawn)} />
        {turn.waiting && <DrawLayer plot={plot} action={action} svg={svg} draft={draft} live={turn.live && trying} onChange={setDraft} />}
        {action.label && title && (drawn === 1 || turn.waiting) && <text className="dt2-wb-plot-label" {...named('title', copy.spots.quote(plainMath(action.label)))} x={title.x} y={title.y} textAnchor={title.anchor}><Label text={plainMath(action.label)} /></text>}
        {tracks.map((track, i) => <PlotDot key={track.name} track={track} stops={stops} spot={spots[i]!} held={held[track.name]} onHold={(at) => setMine((now) => ({ ...now, [track.name]: { ...at, key: track.moves.length } }))} action={action} plot={plot} player={player} svg={svg} drawn={drawn} />)}
      </svg>
      <TurnBar invite={action.guess} turn={turn} trying={trying} ready={draft.every((y) => y !== null)} touched={draft.some((y, i) => i > 0 && y !== null)} onStart={start} onReset={() => setDraft(blank)} onReveal={() => turn.decide(draft.map((y) => y ?? 0))} />
      {drawn === 1 && <TurnNote action={action} turn={turn} label={copy.mineDrawn} />}
      {live && (
        <div className="dt2-wb-play">
          {slope !== undefined && Number.isFinite(slope) && <b>{copy.slope(short(slope))}</b>}
          <span>{tracks.some((track) => isFree(plot, track)) ? copy.dragFree : copy.dragHint}</span>
          {Object.keys(held).length > 0 && <button type="button" className="dt2-btn-link" onClick={() => setMine({})}>{copy.dragReset}</button>}
        </div>
      )}
    </div>
  )
}
