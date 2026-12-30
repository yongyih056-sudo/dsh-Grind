/**
 * 坐标平面：箭头长出来、首尾相接、整个平面跟着矩阵变形。
 * 讲完以后箭头可以自己拖，由别的箭头拼出来的那支会跟着动，组合的系数也能调。
 */
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useMemo, useRef, useState } from 'react'

import { plainMath } from '../../../model/lecture/ink.js'
import { piecesOf } from '../../../model/lecture/labels.js'
import { Label } from '../../ui/label.js'
import { Line } from '../../ui/words.js'
import { det, gridLines, IDENTITY, apply, layoutPlane, num, passedOver, resolve, startOf, step, tailOf, tipOf, turnOf } from '../../../model/lecture/plane.js'
import type { Arrow, Mat, PlaneLayout, PlaneState, Vec } from '../../../model/lecture/plane.js'
import { tex } from '../../ui/tex.js'
import { spot } from '../circle/spots.js'
import { domId } from '../fold.js'
import type { Item } from '../fold.js'
import type { LecturePlayer } from '../player.js'
import { useText } from '../text.js'
import { areaOf, dotArea, hits } from './plot-names.js'
import { follow } from './drag.js'
import { clamp01, ease, useProgress } from './progress.js'

const TONES = 6
const matrixTex = ([a, b, c, d]: Mat): string => `\\begin{pmatrix}${num(a)}&${num(b)}\\\\${num(c)}&${num(d)}\\end{pmatrix}`

/** 箭头：杆和尖一起画，太短时尖也跟着缩小。 */
function shaft(a: Vec, b: Vec): { line: string; head: string } {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const length = Math.hypot(dx, dy) || 1
  const size = Math.min(13, length * 0.6)
  const [ux, uy] = [dx / length, dy / length]
  const [bx, by] = [b.x - ux * size, b.y - uy * size]
  const wide = size * 0.42
  return { line: `M${a.x} ${a.y}L${bx + ux} ${by + uy}`, head: `M${b.x} ${b.y}L${bx - uy * wide} ${by + ux * wide}L${bx + uy * wide} ${by - ux * wide}Z` }
}

interface Caption { readonly label: string; readonly text: string; readonly hidden: boolean; readonly place?: Vec }

/** 拖宽后各列会挤到一起。按原顺序找离点近的空位，避免盖住别的读数和点。 */
function captions(arrows: readonly Arrow[], layout: PlaneLayout): Caption[] {
  const { toX, toY, width, height } = layout
  const points = arrows.map(arrow => {
    const tip = tipOf(arrows, arrow)
    return { x: toX(tip.x), y: toY(tip.y) }
  })
  const taken = points.map(dotArea)
  return arrows.map((arrow, i) => {
    const label = plainMath(arrow.label ?? arrow.name)
    // 两个点停在同一处，名字合成一份。
    const point = arrow.as === 'point'
    const same = point ? arrows.filter(({ as, x, y }) => as === 'point' && Math.abs(x - arrow.x) + Math.abs(y - arrow.y) < 1e-6) : [arrow]
    const hidden = same.at(-1) !== arrow
    const others = hidden ? '' : same.slice(0, -1).map(one => `${plainMath(one.label ?? one.name)}：`).join('')
    const text = others + (piecesOf(label).some((piece) => piece.shift === 0 && piece.text.includes('(')) ? label : `${label} (${num(arrow.x)}, ${num(arrow.y)})`)
    if (!point || hidden) return { label, text, hidden }
    const { x, y } = points[i]!
    const half = areaOf(0, 0, 'start', text).right / 2
    const options = [[half + 11, -6], [0, 25], [0, -16], [-half - 11, -6], [half + 11, 24], [-half - 11, 24], [0, 39], [0, -35]] as const
    const choices = options.map(([dx, dy]) => {
      const place = { x: Math.max(6 + half, Math.min(width - 6 - half, x + dx)), y: Math.max(16, Math.min(height - 8, y + dy)) }
      const box = areaOf(place.x, place.y, 'middle', text)
      const axis = box.top < toY(0) + 19 && box.bottom > toY(0)
      return { place, box, cost: 10 * hits(box, taken) + Number(axis) }
    })
    const best = choices.reduce((a, b) => b.cost < a.cost ? b : a)
    taken.push({ ...best.box, top: best.box.top - 3, bottom: best.box.bottom + 3 })
    return { label, text, hidden, place: best.place }
  })
}

function ArrowView({ arrow, arrows, layout, caption, tone, show, onGrab, onKey }: {
  readonly caption: Caption
  readonly arrow: Arrow; readonly arrows: readonly Arrow[]; readonly layout: PlaneLayout; readonly tone: number; readonly show: number
  readonly onGrab: ((event: PointerEvent) => void) | undefined; readonly onKey: (event: KeyboardEvent) => void
}): ReactNode {
  const { spots } = useText()
  const tail = tailOf(arrows, arrow)
  const tip = { x: tail.x + arrow.x * show, y: tail.y + arrow.y * show }
  const [a, b] = [{ x: layout.toX(tail.x), y: layout.toY(tail.y) }, { x: layout.toX(tip.x), y: layout.toY(tip.y) }]
  const point = arrow.as === 'point'
  const { line, head } = shaft(a, b)
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const { label, text, hidden, place } = caption
  const name = point ? spots.point(text) : spots.arrow(text)
  // 接在别人尖上的，字写在箭头中间旁边；从原点出发的，字写在尖的外面
  const middle = arrow.from !== undefined && !point
  // 更长的一支从它身上穿过去，字挪到尖的旁边
  const beside = passedOver(arrows, arrow)
  const [ux, uy] = length < 1 ? [0, -1] : [(b.x - a.x) / length, (b.y - a.y) / length]
  // 差不多平着的箭头，字抬到上面去，不压在轴线上
  const lift = !middle && !beside && !point && Math.abs(uy) < 0.2 ? -13 : 0
  const wide = Array.from(text).reduce((sum, ch) => sum + (/[\u2e80-\uffef]/.test(ch) ? 13.5 : 7.4), 0)
  const at = beside ? { x: b.x - uy * 13, y: b.y + ux * 15 } : middle ? { x: (a.x + b.x) / 2 - uy * 14, y: (a.y + b.y) / 2 + ux * 14 } : { x: b.x + ux * 12, y: b.y + lift + uy * 14 }
  const side = middle || beside ? -uy : ux
  const anchor = side > 0.35 ? 'start' : side < -0.35 ? 'end' : 'middle'
  // 贴着边写不下时往里收
  const left = anchor === 'start' ? at.x : anchor === 'end' ? at.x - wide : at.x - wide / 2
  const x = at.x + Math.max(0, 6 - left) - Math.max(0, left + wide - (layout.width - 6))
  return (
    <g className={`dt2-tone-${tone}`} data-vector={arrow.name}>
      {length > 1 && !point && <><path className="dt2-wb-vec" {...spot(`v${arrow.name}`, name, 'line')} d={line} /><path className="dt2-wb-vec-head" d={head} /></>}
      {(point || length <= 1) && show > 0 && <circle className="dt2-wb-vec-head" {...spot(`v${arrow.name}`, name)} cx={b.x} cy={b.y} r={5.5 * show} />}
      {show === 1 && !hidden && <text className="dt2-wb-vec-label" {...spot(`v${arrow.name}`, name)} x={place?.x ?? x} y={place?.y ?? Math.min(layout.height - 8, Math.max(14, at.y + 5))} textAnchor={place ? 'middle' : anchor}><Label text={text} /></text>}
      {onGrab && <circle className="dt2-wb-grab" cx={b.x} cy={b.y} r={15} tabIndex={0} role="slider" aria-label={label} aria-valuemin={-100} aria-valuemax={100} aria-valuenow={arrow.x} aria-valuetext={`${num(arrow.x)}, ${num(arrow.y)}`} onPointerDown={onGrab} onKeyDown={onKey} />}
    </g>
  )
}

const nameOf = (arrows: readonly Arrow[], name: string): string => plainMath(arrows.find((arrow) => arrow.name === name)?.label ?? name).replace(/\s*(?<![_^])\(.*$/, '')
/** 系数被自己调过以后：坐标重新算，名字也得跟着写成新的倍数。 */
function retuned(arrows: readonly Arrow[], arrow: Arrow, by: readonly number[]): Pick<Arrow, 'combo' | 'label'> {
  const combo = arrow.combo!.map((term, i) => ({ ...term, by: by[i] ?? term.by }))
  const label = combo.filter((term) => term.by !== 0).map((term, i) => `${term.by < 0 ? '−' : i > 0 ? '+' : ''}${Math.abs(term.by) === 1 ? '' : num(Math.abs(term.by))}${nameOf(arrows, term.of)}`).join('')
  return { combo, label: label || '0' }
}

/** 学习者自己拖出来的位置，和自己调的系数。导师再动这张图时作废。 */
interface Play { readonly key: number; readonly at: Readonly<Record<string, Vec>>; readonly by: readonly number[] | undefined }

export function PlaneCard({ item, player, width }: { readonly item: Extract<Item, { kind: 'plane' }>; readonly player: LecturePlayer; readonly width: number }): ReactNode {
  const copy = useText()
  const { action, moves, planned } = item
  const drawn = useProgress(player, item.beat)
  const last = moves.at(-1)
  const progress = useProgress(player, last?.beat ?? -1)
  // 按先后走一遍，框住每一步会到的地方：先做过的，再是还没做的
  const all = useMemo(() => [...moves.map(done => done.action), ...planned.filter(move => !moves.some(done => done.action === move))], [planned, moves])
  const original = useMemo(() => layoutPlane(action, all, width), [action, all, width])
  const before = useMemo(() => moves.slice(0, -1).reduce<PlaneState>((state, move) => step(state, move.action), startOf(action)), [action, moves])
  // 匀速转角不加起止缓动，否则等时间的相位差会变小。
  const moving = last && turnOf(before, last.action) ? progress : ease(progress)
  const state = last ? step(before, last.action, moving) : before
  const svg = useRef<SVGSVGElement | null>(null)
  const [play, setPlay] = useState<Play | null>(null)
  const mine = play?.key === moves.length ? play : null
  const settled = drawn === 1 && moving === 1
  const mixed = state.arrows.findLast(({ combo }) => combo !== undefined)
  const arrows = mine ? resolve(state.arrows.map((arrow) => ({ ...arrow, ...mine.at[arrow.name], ...(arrow === mixed && mine.by ? retuned(state.arrows, arrow, mine.by) : {}) }))) : state.arrows

  const layout = mine ? layoutPlane(action, all, width, arrows) : original
  const labels = captions(arrows, layout)
  // 只吸附这次移动的增量。视窗拉大时仍沿用原步长，另一轴和起初的小数坐标都不变。
  const size = original.every / 2
  const move = (arrow: Arrow, dx: number, dy: number): void => {
    const shift = (at: number, delta: number, low: number, high: number) =>
      Math.max(Math.min(-100, at, low), Math.min(Math.max(100, at, high), at + Math.round(delta / size) * size))
    const x = shift(arrow.x, dx, original.left, original.right)
    const y = shift(arrow.y, dy, original.bottom, original.top)
    setPlay({ key: moves.length, by: mine?.by, at: { ...mine?.at, [arrow.name]: { x, y } } })
  }
  const grab = (arrow: Arrow) => (event: PointerEvent): void => {
    const box = svg.current?.getBoundingClientRect()
    if (!box?.width || !box.height) return
    // 以按下时的尺度和抓取点为准，拖出初始图框也能继续，缩放后不会反过来放大手势。
    const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height
    follow(event, svg, at => move(arrow, (at.x - x) * (layout.right - layout.left), (y - at.y) * (layout.top - layout.bottom)))
  }
  const nudge = (arrow: Arrow) => (event: KeyboardEvent): void => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key]
    if (!by) return
    event.preventDefault()
    event.stopPropagation()
    move(arrow, (by[0] ?? 0) * size, (by[1] ?? 0) * size)
  }

  const slots = arrows.length + 1
  const changed = state.grid.some((value, i) => Math.abs(value - IDENTITY[i]!) > 1e-9)
  const [e1, e2] = [apply(state.grid, { x: 1, y: 0 }), apply(state.grid, { x: 0, y: 1 })]
  const corner = (p: Vec): string => `${layout.toX(p.x)} ${layout.toY(p.y)}`
  const area = det(state.grid)
  const ticks = (from: number, to: number): number[] => { const out: number[] = []; for (let at = Math.ceil(from / layout.every) * layout.every; at <= to; at += layout.every) if (at !== 0) out.push(at); return out }
  const transform = moves.findLast(({ action: one }) => one.type === 'transform')
  const tail = (arrow: Arrow): string => corner({ x: tailOf(arrows, arrow).x + arrow.x, y: tailOf(arrows, arrow).y + arrow.y })
  /** 两支箭头加出来的，用虚线补成平行四边形。 */
  const guides = mixed && !arrows.some(({ from }) => from !== undefined) && mixed.combo?.length === 2 ? mixed.combo.map(({ of }, i) => {
    const base = arrows.find(({ name }) => name === of)
    const by = mine?.by?.[i] ?? mixed.combo![i]!.by
    return base ? { x: base.x * by, y: base.y * by } : { x: 0, y: 0 }
  }) : []
  const target = arrows.find(({ name }) => name === mixed?.name)

  return (
    <div className="dt2-wb-figure dt2-wb-plane" data-live={settled ? '' : undefined}>
      <div className="dt2-wb-plane-box" style={{ width: layout.width }}>
        <svg ref={svg} width={layout.width} height={layout.height} role="group" aria-label={plainMath(action.label ?? copy.plane)}>
          <defs><clipPath id={`dt2-wb-clip-${domId(item.at)}`}><rect width={layout.width} height={layout.height} rx={16} /></clipPath></defs>
          <g clipPath={`url(#dt2-wb-clip-${domId(item.at)})`} opacity={clamp01(drawn * 4)}>
            <rect className="dt2-wb-plane-paper" width={layout.width} height={layout.height} />
            {gridLines(layout, IDENTITY).map(({ a, b, axis }, i) => <path key={i} className={axis ? 'dt2-wb-axis' : 'dt2-wb-grid'} d={`M${corner(a)}L${corner(b)}`} />)}
            {changed && gridLines(layout, state.grid).map(({ a, b, axis }, i) => <path key={i} className={axis ? 'dt2-wb-warp dt2-wb-warp-axis' : 'dt2-wb-warp'} d={`M${corner(a)}L${corner(b)}`} />)}
            {ticks(layout.left + 0.3, layout.right - 0.3).map((at) => <text key={`x${at}`} className="dt2-wb-tick" {...spot(`t${at}`, copy.spots.tick(true, num(at)), 'weak')} x={layout.toX(at)} y={Math.min(layout.height - 5, layout.toY(0) + 15)} textAnchor="middle">{num(at)}</text>)}
            {ticks(layout.bottom + 0.3, layout.top - 0.3).map((at) => <text key={`y${at}`} className="dt2-wb-tick" {...spot(`y${at}`, copy.spots.tick(false, num(at)), 'weak')} x={Math.max(14, layout.toX(0) - 6)} y={layout.toY(at) + 4} textAnchor="end">{num(at)}</text>)}
            {action.square && <path className="dt2-wb-unit" {...spot('unit', copy.spots.unit(num(area)), 'weak')} data-flip={area < 0 ? '' : undefined} d={`M${corner({ x: 0, y: 0 })}L${corner(e1)}L${corner({ x: e1.x + e2.x, y: e1.y + e2.y })}L${corner(e2)}Z`} />}
            {guides.length === 2 && target && settled && guides.map((side, i) => <path key={i} className="dt2-wb-guide" d={`M${corner({ x: 0, y: 0 })}L${corner(side)}L${tail(target)}`} />)}
          </g>
          {action.square && drawn === 1 && <text className="dt2-wb-unit-label" {...spot('unit', copy.spots.unit(num(area)))} x={layout.toX((e1.x + e2.x) / 2)} y={layout.toY((e1.y + e2.y) / 2) + 5}>{copy.area(num(area))}</text>}
          {/* 短的画在长的上面：两支叠在一起，短的那支也看得见 */}
          {arrows.map((arrow, i) => ({ arrow, i })).sort((p, q) => Math.hypot(q.arrow.x, q.arrow.y) - Math.hypot(p.arrow.x, p.arrow.y)).map(({ arrow, i }) => {
            const show = clamp01(drawn * slots - 1 - i)
            return show > 0 && <ArrowView key={arrow.name} arrow={arrow} arrows={arrows} layout={layout} caption={labels[i]!} tone={i % TONES} show={show} onKey={nudge(arrow)} onGrab={settled && !arrow.combo ? grab(arrow) : undefined} />
          })}
        </svg>
        {transform?.action.type === 'transform' && (
          <div className="dt2-wb-badge" {...spot('matrix', copy.spots.quote(`$${matrixTex(transform.action.matrix as unknown as Mat)}$`))}>
            {transform.action.label && <span><Line text={transform.action.label} /></span>}
            <span className="dt2-math" dangerouslySetInnerHTML={{ __html: tex(matrixTex(transform.action.matrix as unknown as Mat)) }} />
          </div>
        )}
      </div>
      {settled && (mine || all.length === moves.length) && arrows.length > 0 && (
        <div className="dt2-wb-play">
          {all.length === moves.length && mixed?.combo && target && (
            <div className="dt2-wb-knobs">
              {mixed.combo.map(({ of, by }, i) => {
                const value = mine?.by?.[i] ?? by
                return (
                  <label key={of}>
                    <b>{num(value)}</b><span>× {nameOf(arrows, of)}</span>
                    <input type="range" min={Math.min(-3, by)} max={Math.max(3, by)} step={0.5} value={value} onChange={(event) => setPlay({ key: moves.length, at: mine?.at ?? {}, by: mixed.combo!.map((term, at) => (at === i ? Number(event.target.value) : mine?.by?.[at] ?? term.by)) })} />
                  </label>
                )
              })}
            </div>
          )}
          <span>{copy.dragHint}</span>
          {mine && <button type="button" className="dt2-btn-link" onClick={() => setPlay(null)}>{copy.dragReset}</button>}
        </div>
      )}
    </div>
  )
}
