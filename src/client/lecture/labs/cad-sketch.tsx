import { useState } from 'react'
import { sketchAt } from '../../../model/lecture/labs/cad-sketch.js'
import { fmt } from '../../../model/lecture/labs/lab-kit.js'
import { Span, navy } from './cad-paper.js'
import { Drag, Tag, blue, faint, muted, paper, spot, teal, useMark, waitingForMark, warm, type SceneProps } from './paper.js'
import { space } from './plot-paper.js'
import { Label, Options, Scale } from './step-paper.js'

function Dimension({x,y,len,mm,gap,vertical=false}:{x:number;y:number;len:number;mm:number;gap:number;vertical?:boolean}){
  const lock=len>72, label=fmt(mm)+(lock?' mm':'')
  const width=Math.min(len-12,label.length*10+(lock?20:6))
  return <g transform={`translate(${x} ${y}) rotate(${vertical?-90:0})`} {...spot(vertical?'height':'width',fmt(mm)+' mm')}>
    <path d={`M0 ${-28-gap}V-3M${len} ${-28-gap}V-3`} stroke={navy} opacity=".58"/>
    <g transform={`translate(0 ${-gap})`}>
    <Span x={0} y={-20} len={len} tone={navy}/>
    <rect x={(len-width)/2} y={-31} width={width} height={22} fill={paper}/>
    {lock&&<g transform={`translate(${(len-width)/2+8} -20)`}>
      <path d="M-3 0v-4a3 3 0 0 1 6 0v4" stroke={navy} strokeWidth={1.8} fill="none"/>
      <rect x={-5.5} y={-2} width={11} height={9} rx={1.5} fill={navy}/>
    </g>}
    <Label x={len/2+(lock?7:0)} y={-14} text={label} width={width-(lock?16:0)} tone={navy} size={16} strong/>
    </g>
  </g>
}

/** The aim follows the hand, even when projection onto the constraint stops the corner. */
function Motion({x,y,to,vertical=false,blocked}:{x:number;y:number;to:number;vertical?:boolean;blocked:boolean}){
  const d=to-(vertical?y:x), length=Math.abs(d)
  if(!length)return null
  const tone=blocked?warm:teal
  return <g transform={`translate(${x} ${y}) rotate(${(vertical?90:0)+(d<0?180:0)})`}>
    <path d={`M0 0H${length}`} stroke={paper} strokeWidth={5}/>
    <path d={`M0 0H${length}`} stroke={tone} strokeDasharray={blocked?'4 4':undefined} strokeWidth={2.7}/>
    {length>21&&(blocked?<path transform={`translate(${length/2} 0)`} d="M-5 -5L5 5M-5 5L5 -5" stroke={warm} strokeWidth={3}/>
      :<path d={`M${length-17} -5l7 5-7 5`} fill="none" stroke={tone} strokeWidth={2.8}/>)}
  </g>
}

export function SketchLock({p,t,zh,compact,uid,trying}:SceneProps){
  const [focus,setFocus]=useState(false)
  const mark=useMark(), wait=waitingForMark(mark), {w,h}=space(compact)
  const s=sketchAt(p,wait?0:t), blocked=s.stopX||s.stopY
  const u=compact?2.1:2.18, ox=compact?102:111, oy=compact?240:235, edge=compact?398:417
  const X=(v:number)=>ox+v*u, Y=(v:number)=>oy-v*u
  const x=X(s.x), y=Y(s.y), tx=X(s.dx), ty=Y(s.dy)
  const width=p.width!*u, height=p.height!*u, cx=x+width/2, cy=y-height/2
  const leftGap=Math.max(0,x-tx), topGap=Math.max(0,y-ty)
  const originLabel=ox+(s.dx<0||s.dy<0&&x-ox<19?18:-16)
  const lock=p.lock!, conditions=zh?['仅定尺寸','角在 x 轴','角锁原点']:['Size only','On x-axis','At origin']
  const position=zh?['位置未锁','左下角在 x 轴上','左下角与原点重合']:['Size fixed, position unset','Lower-left corner on x-axis','Lower-left corner fixed at origin']
  const why=zh?['x 和 y 都能改变','y = 0  ·  只能左右移','x = y = 0  ·  不能平移']:['x and y can vary','y = 0  ·  x only','x = y = 0  ·  pinned']
  const point=(a:number,b:number)=>`(${fmt(a)}, ${fmt(b)}) mm`
  const target=(zh?'目标 ':'Aim ')+(wait?point(p.dx!,p.dy!):point(s.dx,s.dy))
  const actual=(zh?'实到 ':'At ')+point(s.x,s.y)
  const drag=zh?'拖整个矩形，左右调 x，上下调 y':'Drag rectangle. Left/right for x, up/down for y'
  const count=zh?'平移自由度':'Translational DOF'
  const side=compact?w/2:529, slot=compact?186:208, markW=compact?w:214
  const reachX=width/2+11, reachY=height/2+10
  return <g>
    {trying?<Options x={6} y={28} w={edge-12} selected={lock} items={conditions} control="lock"/>
      :<Label x={edge/2} y={27} width={edge-22} text={position[lock]!} strong id="lock"/>}
    <g {...spot('axes',zh?'左下角起点 O，向右为 x 正方向，向上为 y 正方向':'Corner starts at O. Positive x right, positive y up','weak')}>
      <path d={`M15 ${oy}H${edge-9}m-8 -4l8 4-8 4M${ox} ${oy+52}V52m-4 8 4-8 4 8`} stroke={muted} fill="none" strokeWidth={1.6}/>
      <Tag x={edge-11} y={oy+23} color={muted} size={17}>x</Tag>
      <Tag x={ox-15} y={54} color={muted} size={17}>y</Tag>
      <Tag x={originLabel} y={oy+22} color={muted} size={16}>O</Tag>
    </g>
    {lock===1&&<path d={`M${X(-30)} ${oy}H${X(30)}`} stroke={teal} opacity=".24" strokeWidth={10}
      {...spot('rail',zh?'左下角须留在 x 轴上':'Corner constrained to the x-axis')}/>}
    {(s.x!==0||s.y!==0)&&<rect x={ox} y={oy-height} width={width} height={height} fill="none" stroke={faint} strokeWidth={1.5}
      {...spot('start',zh?'拖动前的轮廓':'Original outline','weak')}/>}
    {blocked&&<g {...spot('aim',target)}>
      <rect x={tx} y={ty-height} width={width} height={height} fill={warm} fillOpacity=".055" stroke={warm} strokeDasharray="6 5" strokeWidth={2.1}/>
    </g>}
    <g {...spot('frame',zh?'长宽固定的矩形':'Rectangle of fixed size')}>
      <rect x={x} y={y-height} width={width} height={height} fill={blue} fillOpacity=".105" stroke={blue} strokeWidth={2.5}/>
      <path d={`M${x+width-10} ${y-height}v10h10`} stroke={blue} fill="none" strokeWidth={1.5}/>
      {[[x,y-height],[x+width,y-height],[x+width,y]].map(([a,b],i)=><circle key={i} cx={a} cy={b} r={3.5} fill={paper} stroke={blue} strokeWidth={2}/>)}
    </g>
    <Dimension x={x} y={y-height} len={width} mm={p.width!} gap={topGap}/>
    <Dimension x={x} y={y} len={height} mm={p.height!} gap={leftGap} vertical/>
    <g {...spot('aim',target)}>
      <Motion x={ox} y={oy} to={tx} blocked={s.stopX}/>
      <Motion x={tx} y={oy} to={ty} vertical blocked={s.stopY}/>
      {blocked&&<path d={`M${tx} ${ty-7}l7 7-7 7-7-7z`} stroke={warm} fill={paper} strokeWidth={2.5}/>}
    </g>
    <circle cx={ox} cy={oy} r={3.5} fill={muted}/>
    <g {...spot('corner',wait?position[lock]!:actual)}>
      {lock===2&&<rect x={ox-10} y={oy-10} width={20} height={20} rx={3} fill={paper} stroke={navy} strokeWidth={2.5}/>}
      <circle cx={x} cy={y} r={7} fill={blue} stroke={paper} strokeWidth={2}/>
    </g>
    {(trying||focus)&&!wait&&<g transform={`translate(${cx} ${cy})`} stroke={blue} fill={paper}>
      <circle r={16} strokeWidth={focus?2.5:1.5}/>
      <path d="M-10 0H10M0 -10V10M-7 -3l-3 3 3 3M7 -3l3 3-3 3M-3 -7l3-3 3 3M-3 7l3 3 3-3" strokeWidth={1.8} fill="none"/>
      {focus&&<circle r={19} strokeWidth={1.5} strokeDasharray="3 4" fill="none"/>}
    </g>}
    <Label x={compact&&!wait?101:side} y={compact?311:76} text={target} tone={blocked?warm:muted} width={wait&&compact?w-24:slot} size={18} strong id="aim"/>
    {!wait&&<Label x={compact?299:side} y={compact?311:116} text={actual} tone={blue} width={slot} size={18} strong id="corner"/>}
    {mark?<g transform={`translate(${side-markW/2} 0)`}>
      <Scale w={markW} y={compact?362:221} n={3} start={0} answer={mark.phase==='done'?s.dof:-1} word={count}/>
    </g>:<>
      <Label x={side} y={compact?346:180} text={why[lock]!} width={compact?w-26:slot} size={18} tone={navy} id="lock"/>
      <Label x={side} y={compact?h-18:234} text={zh?`${s.dof} 个平移自由度`:`${s.dof} translational DOF`} strong size={21} width={compact?w-26:slot} id="dof"/>
    </>}
    {/* Capture the whole frame, but keep keyboard focus and both axes on a single handle. */}
    <clipPath id={uid+'hit'}><rect x={-1} y={-1} width={2} height={2}/></clipPath>
    <g transform={`translate(${cx} ${cy}) scale(${reachX} ${reachY})`} clipPath={`url(#${uid}hit)`}
      onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)} opacity="0">
      <Drag control="dx" cx={0} cy={0} r={1.5} fixed at="end" label={drag} value={v=>s.x+v*reachX/u}
        vertical={{control:'dy',value:(_,v)=>s.y-v*reachY/u}}/>
    </g>
  </g>
}
