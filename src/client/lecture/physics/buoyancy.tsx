import { useContext } from 'react'
import type { ReactNode } from 'react'
import { buoyancyAt, tank } from '../../../model/lecture/physics/fluids.js'
import { digits } from '../../../model/lecture/physics/controls.js'
import { decimal } from '../../../model/lecture/physics/registry.js'
import type { SceneProps } from '../../../model/lecture/physics/types.js'
import { spot } from '../circle/spots.js'
import { PlaceOnAxis, Position } from '../experiment/position.js'
import { Skin } from '../experiment/art.js'
import { Arrow } from './marks.js'
import { Drag } from './drag.js'
import { Glass, Liquid, Marker, blue, gold, green, ink, muted, paper, range, teal, tint, warm } from './fluids-glass.js'

function Block({ uid, x, y, w, h, wet, metal }: {
  uid: string; x: number; y: number; w: number; h: number; wet: number; metal: boolean
}): ReactNode {
  const base = metal ? muted : gold, grain = tint(base, 48, ink)
  return <g transform={`translate(${x - w / 2} ${y - h / 2})`}>
    <defs>
      <linearGradient id={uid + '-face'} x1="0" y1="0" x2=".4" y2="1">
        <stop stopColor={tint(base, 27)} />
        <stop offset=".56" stopColor={tint(base, 46)} />
        <stop offset="1" stopColor={tint(base, 66)} />
      </linearGradient>
      <pattern id={uid + '-wood'} width={106} height={53} patternUnits="userSpaceOnUse">
        <g stroke={grain} strokeWidth={1.1} fill="none">
          <path d="M0 5q21 3 43 0t63 0M0 13c12-1 14 1 22-2s34-3 49 2 26 .5 35 0M0 22c23-1 21-10 44-9s16 13 62 9M0 34q20-1 26-3c25-8 37 10 80 3M0 43q17 3 40-2t66 2" />
          <path d="M19 23q16-11 28-5t22 8Q59 29 43 25T19 23ZM1 49q13 2 29-1m31-2 19 2M61 8q21 3 30 1" />
          <ellipse cx={37} cy={21} rx={5} ry={1.8} fill={grain} />
        </g>
      </pattern>
      <pattern id={uid + '-wet'} width={9} height={9} patternUnits="userSpaceOnUse">
        <path d="M0 9L9 0" stroke={blue} strokeWidth={1.7} opacity=".58" />
      </pattern>
    </defs>
    <rect y={3} x={2} width={w} height={h} rx={4} fill={ink} opacity=".13" />
    <Skin name={metal ? 'physics/mass' : 'physics/block'} x={0} y={0} w={w} h={h}>
      <rect width={w} height={h} rx={3} fill={`url(#${uid}-face)`} />
      {!metal && <rect width={w} height={h} rx={3} fill={`url(#${uid}-wood)`} opacity=".72" />}
      {!metal && <g transform={`translate(${w - 8} 2)`}>
        <path d={`M-1 0H6V${h - 4}H-1Z`} stroke={grain} strokeWidth={1} fill={tint(gold, 62)} />
        {range(Math.floor((h - 6) / 7)).map(i => <path key={i} d={`M0 ${i * 7 + 6}l5-5`} stroke={grain} strokeWidth={1.25} opacity=".85" />)}
      </g>}
      {metal && <g>
        <path d={`M4 ${h * .6}L${w * .55} 3h${w * .28}L4 ${h * .86}ZM${w * .55} ${h - 4}L${w - 4} ${h * .6}V${h * .7}L${w * .7} ${h - 4}Z`} fill={paper} opacity=".35" />
        {[7, w - 7].map(a => [7, h - 7].map(b => <g key={a + '-' + b} transform={`translate(${a} ${b})`}>
          <circle r={2.6} fill={paper} stroke={muted} strokeWidth={1.2} /><path d="M-1 1L1-1" stroke={ink} />
        </g>))}
      </g>}
      <path d={`M2 ${h - 5}V3H${w - 5}`} fill="none" stroke={paper} strokeWidth={2.4} opacity=".72" />
      <path d={`M4 ${h - 3}H${w - 3}V5`} fill="none" stroke={grain} strokeWidth={3.4} opacity=".65" />
    </Skin>
    <rect y={h - wet} width={w} height={wet} fill={tint(teal, 80)} opacity=".26" />
    <rect y={h - wet} width={w} height={wet} fill={`url(#${uid}-wet)`} />
    <rect width={w} height={h} rx={3} fill="none" stroke="var(--lab-print)" strokeWidth={1.2} />
    {wet < h && <path d={`M-8 ${h - wet}h${w + 16}`} stroke={teal} strokeWidth={2.4} />}
  </g>
}

type Floating = ReturnType<typeof buoyancyAt>

// 微小的支持力或阻力不能写成 0.00 N。
const newtons = (v: number) => (Math.abs(v) >= 1000 ? digits(Math.abs(v), 5) : Math.abs(v) < .01 ? decimal(Math.abs(v)) : Math.abs(v).toFixed(2)) + ' N'

/** 运动中共用一把力的尺。极轻的物块漂稳后，若两支等长箭头都小得看不见，就一起放大。 */
function Forces({ s, zh, compact, x, y, width, focus }: {
  s: Floating; zh: boolean; compact: boolean; x: number; y: number; width: number; focus: string | undefined
}): ReactNode {
  const enlarge = s.settled && !s.resting && s.fullLift > 4 * s.weight
  const unit = enlarge ? 30 / s.weight : (compact ? 67 : 60) / Math.max(s.fullLift, s.weight)
  const spacing = compact ? 52 : 46
  // 避开上面的状态和玻璃边沿，细引线仍指向各自的箭头。
  const labels = compact ? Math.min(264, Math.max(152, y)) : Math.min(193, Math.max(126, y))
  const third = s.resting ? s.support : s.resistance
  const extra = s.resting ? third > 1e-10 : Math.abs(third) >= .005
  const forces = [
    { key: 'lift', label: zh ? '浮力' : 'Buoyancy', value: s.lift, color: blue, line: -1 },
    { key: 'weight', label: zh ? '重力' : 'Weight', value: -s.weight, color: warm, line: 1 },
    ...(extra ? [{ key: s.resting ? 'support' : 'drag', label: s.resting ? (zh ? '支持力' : 'Support') : (zh ? '阻力' : 'Drag'), value: third, color: s.resting ? green : ink, line: 0 }] : []),
  ]
  return <g transform={`translate(${x} ${y})`}>
    {forces.map(({ key, label, value, color, line }) => {
      const length = -unit * value
      const start = line ? 0 : -Math.min(19, width * .34)
      const amount = newtons(value)
      const direction = !value ? '' : value > 0 ? (zh ? '向上' : 'up') : (zh ? '向下' : 'down')
      const part = spot('lab-force-' + key, `${label} ${amount} ${direction}`)
      const show = focus ? focus === key : !(key === 'weight' && !s.resting && s.settled)
      const dx = width / 2 + (compact ? 18 : 30), dy = labels - y + line * spacing
      return <g key={key} {...part} data-force={key}>
        <path d={`M${start} ${length * .72}L${dx - 12} ${dy}h6`} stroke={color} fill="none" opacity=".58" strokeWidth="1.35" strokeDasharray="3 4" />
        <path d={`M${start} 0V${length}`} stroke={paper} strokeWidth="6.5" />
        <Arrow x1={start} y1={0} x2={start} y2={length} color={color} width={4.1} />
        <text x={dx} y={dy + (show ? -2 : 5)} fill={color} fontWeight={show ? 680 : 530} fontSize={compact ? 17 : 19}>{label}{value !== 0 && Math.abs(length) < 9 && (value > 0 ? ' ↑' : ' ↓')}
          {show && <tspan x={dx} y={dy + 19} fill={ink} fontWeight={600}>{amount}</tspan>}
        </text>
      </g>
    })}
    {enlarge && <text x={0} y={(compact ? 386 : 307) - y} fontSize={16} textAnchor="middle" fill={muted}>
      {zh ? '两支力箭头已同比放大' : 'Both force arrows magnified equally'}
    </text>}
    <circle r={4.6} fill={ink} stroke={paper} strokeWidth={1.6} />
  </g>
}

function status(s: Floating, zh: boolean): string {
  if (s.resting) return zh ? '沉底' : 'On the grate'
  if (s.density === s.liquid && s.settled) return zh ? '悬浮' : 'Suspended'
  if (s.settled) return zh ? '漂浮' : 'Floating'
  return s.speed < 0 || (s.speed === 0 && s.lift > s.weight) ? (zh ? '上浮' : 'Rising') : (zh ? '下沉' : 'Sinking')
}

/** 一把尺只量物块中心的高度。箭头、排液量、浮沉状态都等到预测结束再讲。 */
function WaterMark({ s, x, y, w, h, surface, zh, compact }: {
  s: Floating; x: number; y: number; w: number; h: number; surface: number; zh: boolean; compact: boolean
}) {
  const marker = useContext(Position)
  const unit = -h / 10, left = compact ? 86 : 169, right = compact ? 333 : 493
  const value = marker?.value ?? (marker?.phase === 'place' ? marker.axis.start : undefined)
  const chosen = value === undefined ? undefined : surface + unit * value
  const end = marker?.phase === 'done'
  const stamp = zh ? '你标的' : 'Yours'
  return <g>
    <g transform={`translate(${left} ${surface})`} fill={muted} fontSize={compact ? 17 : 18}>
      <path d={`M0 ${unit * 5}V${-unit * 18}`} stroke={ink} strokeWidth={1.7} />
      <text x={21} y={unit * 5 + 6} textAnchor="start">cm</text>
      {range(24).map(i => {
        const n = 5 - i, major = n % 5 === 0 || n === -18
        return <g key={n} transform={`translate(0 ${unit * n})`}>
          <path d={major ? 'M-5 0H12' : 'M0 0h5'} stroke={n ? muted : teal} strokeWidth={major ? 2 : 1.3} />
          {major && <text x={-11} y={6} fill={n ? muted : teal} textAnchor="end">{n > 0 ? '+' + n : n}</text>}
        </g>
      })}
    </g>
    <path d={`M${left + 13} ${y}H${x}`} stroke={blue} strokeWidth={1.9} strokeDasharray="4 4" />
    <circle cx={x} cy={y} r={5.3} fill={blue} stroke={paper} strokeWidth={2} />
    {chosen !== undefined && <g data-student-mark={value} {...spot('lab-my-mark', marker!.describe(value!))}>
      <rect x={x - w / 2 - 3} y={chosen - h / 2 - 3} width={w + 6} height={h + 6} rx={6}
        fill={warm} fillOpacity=".05" stroke={paper} strokeWidth={4.7} strokeDasharray="7 5" />
      <rect x={x - w / 2 - 3} y={chosen - h / 2 - 3} width={w + 6} height={h + 6} rx={6}
        fill="none" stroke={warm} strokeWidth={2.45} strokeDasharray="7 5" />
      <path d={`M${left + 13} ${chosen}H${right + 7}`} stroke={warm} strokeWidth={1.75} strokeDasharray="4 5" />
      <circle cx={x} cy={chosen} r={8.6} fill="none" stroke={warm} strokeWidth={2.6} />
      {marker?.value !== undefined && <text fill={warm} x={right - 1} y={chosen - 9} fontWeight={620} textAnchor="middle">
        {stamp}
      </text>}
      {end && Math.abs(chosen - y) > 8 &&
        <path d={`M${right - 55} ${chosen}h12m-6 0V${y}m-6 0h12`} stroke={warm} strokeWidth={2.2} fill="none" />}
    </g>}
    {!marker && <text x={right} y={y + 6} fill={blue} textAnchor="middle">{decimal(-s.depth * 100)} cm</text>}
    <PlaceOnAxis x={left - 37} y={surface - h} width={right - left + 87} height={h * 3.3} vertical zero={surface} unit={unit} />
  </g>
}

export function Buoyancy({ p, t, zh, uid, compact = false, focus, paired, graph }: SceneProps): ReactNode {
  const s = buoyancyAt(p, t)
  const marker = useContext(Position)
  if (paired) focus = 'depth'
  if (graph && !paired) focus = 'trace'
  const level = marker !== null || focus === 'depth'
  const surface = compact ? 143 : 110, floor = compact ? 342 : 266
  const scale = (floor - surface) / tank.bottom
  const x = compact ? 200 : 320, y = surface + s.depth * scale
  // 高度恒为 10 cm。正视图不显示前后方向，体积不同也要保留可见的抓取面积。
  const h = tank.height * scale, w = Math.min(compact ? 112 : 156, Math.max(42, h * Math.sqrt(s.litres)))
  const wet = h * s.ratio, base = y + h / 2, left = x - w / 2
  const l = compact ? 25 : 80, r = 2 * x - l
  const measured = focus === 'displaced' || !focus
  const displaced = spot('lab-displaced', `${zh ? '排液体积' : 'Displaced volume'} ${s.displaced.toFixed(2)} L`)
  const block = spot('lab-block', `${zh ? '物块' : 'Block'} ${s.litres} L · ${s.density} kg/m³` +
    (level ? '' : ` · ${zh ? '浸没' : 'submerged'} ${(s.ratio * 100).toFixed(1)}%`))
  const markY = Math.max(surface + 28, Math.min(floor - 19, base - wet / 2))
  const label = !s.settled && t === 0 ? (s.lift > s.weight ? zh ? '即将上浮' : 'Will rise' :
    s.lift < s.weight ? zh ? '即将下沉' : 'Will sink' : zh ? '平衡' : 'Balanced') : status(s, zh)
  const balance = s.resting ? (zh ? '浮力 + 支持力 = 重力' : 'Buoyancy + support = weight') : (zh ? '浮力 = 重力' : 'Buoyancy = weight')
  const head = (focus === 'balance' && s.settled) ? `${zh ? label + ' · ' : ''}${balance} = ${newtons(s.weight)}` :
    focus ? label : `${label} · ${zh ? '浸没 ' : ''}${decimal(100 * s.ratio, 1)}%${zh ? '' : ' submerged'}`
  return <g>
    {!level && <g {...spot('lab-state', head)}>
      <Marker x={x} y={25} w={Math.min(x * 2 - 36, head.length * (zh ? 15 : 10) + 20)} />
      <text x={x} y={25} textAnchor="middle" className="dt2-lab-bare" fontWeight={620} fontSize={compact ? 18 : 20}>{head}</text>
    </g>}
    <Glass l={l} r={r} top={surface - (compact ? 71 : 57)} bottom={floor + 14}>
      <Liquid id={uid + '-water'} l={l} r={r} level={surface} floor={floor + 14} />
      <g {...spot('lab-grate', zh ? '透水网架' : 'Permeable grate')} transform={`translate(${l + 8} ${floor})`} stroke={muted}>
        <path d={`M0 0H${r - l - 16}V6H0Z`} strokeWidth={1.5} fill={tint(muted, 22)} />
        {range(Math.floor((r - l - 20) / 9)).map(i => <path key={i} d={`M${4 + i * 9} 5l4-4`} strokeWidth={1.8} />)}
        <path d={`M8 7v6h7V7M${r - l - 32} 7v6h7V7`} fill={muted} />
      </g>
      {!level && measured && <g {...displaced}>
        <path d={`M${left - 2} ${base - wet}h-11v${wet}h11`} stroke={blue} fill="none" strokeWidth={2.2} />
        <g transform={`translate(${left - (compact ? 64 : 81)} ${markY})`} textAnchor="middle">
          <text y={-4} fontSize={16} fill={muted}>{zh ? '排液' : 'Displaced'}</text>
          <text y={18} fontWeight={650} fill={blue}>{decimal(s.displaced, 3)} L</text>
        </g>
      </g>}
      <g {...block}><Block uid={uid} x={x} y={y} w={w} h={h} wet={wet} metal={s.density > 1000} /></g>
    </Glass>
    {paired ? <g {...spot('lab-level', `${zh ? '中心高度' : 'Centre'} ${decimal(-100*s.depth)} cm`)}>
      <path d={`M${x} ${y}H${r - 18}`} stroke={blue} strokeWidth={3} strokeDasharray="9 7"/>
      <circle cx={x} cy={y} r={8} stroke={paper} strokeWidth={3} fill={blue} />
      <text x={x} y={43} fill={blue} fontSize={32} fontWeight={650} textAnchor="middle">{decimal(-s.depth * 100)} cm</text>
      <text x={l + 12} y={surface - 10} fill={teal} fontSize={27}>0</text>
    </g> : level ? <WaterMark {...{ s, x, y, w, h, surface, zh, compact }} /> :
      <Forces s={s} zh={zh} compact={compact} x={x} y={y} width={w} focus={focus} />}
    {!level && s.resting && <text x={x} y={floor + 44} fill={muted} fontSize={16} textAnchor="middle">{zh ? '透水网架' : 'Permeable grate'}</text>}
    {!marker && <Drag cx={x} cy={y} r={paired ? 59 : h / 2} control="centre" at="release" label={zh ? '拖到新高度再松手，液面为 0' : 'Release the block at a new height'} value={(_, py) => 100 * (surface - py) / scale} />}
  </g>
}
