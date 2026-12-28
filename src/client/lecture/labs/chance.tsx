import type {ComponentType} from 'react'
import {chain} from '../../../model/lecture/labs/chance.js'
import { Guide, Arrow, Drag, Pin, spot, blue, teal, warm, muted, faint, ink, amber, type SceneProps } from './paper.js'
import {Label,extent} from './step-paper.js'
import {plane,space,clean} from './plot-paper.js'
import {Causal,Expectation} from './m17-chance.js'
import {Wiring,Domino} from './m17-relations.js'

const pct=(n:number)=>clean(100*n,5)+'%'

// 两根整条都是总体。互换的两束等宽时，总体的分界不动，仍有两束交叉。
function Steady({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=chain(p,t),N=p.steps!,max=Math.max(N,counterpart?.steps??0)
  const left=compact?81:107,right=w-29,y=compact?68:41,z=compact?112:82
  const X=(v:number)=>left+(right-left)*v
  const stay=a.a-a.flowAB,next=stay+a.flowBA,cross=a.a+a.flowBA
  const bands=[
    [0,stay,0,stay],[a.a,cross,stay,next],[stay,a.a,next,cross],[cross,1,cross,1],
  ] as const
  const colors=[blue,teal,blue,teal]
  const g=plane(w,h,0,max,0,1,{top:compact?184:155,bottom:compact?148:115,left:40,right:34})
  const levels=(v:number)=>h-(v?(compact?87:72):(compact?42:34))
  const x=g.X(a.n),v=g.Y(a.a),b=levels(a.track[a.n]!)
  // 极小的单向流量仍会改变比例。只在两束流量相对相等时标为不变。
  const eq=Math.abs(a.flowAB-a.flowBA)<=1e-12*Math.max(a.flowAB,a.flowBA)
  const msg=a.steady===null?(zh?'任意分布都平稳':'All starts stationary'):
    (zh?'平稳时 A ':'Steady A ')+pct(a.steady)
  const step=zh?'第 '+a.n+' 步':'Step '+a.n
  const change=(v:number,u:number,up:boolean)=>eq?pct(v)+(zh?' 不变':' unchanged'):
    pct(v)===pct(u)?'≈ '+pct(v)+(up?' ↑':' ↓'):pct(v)+' → '+pct(u)
  const leftText='A   '+change(a.a,next,a.flowAB<a.flowBA)
  const rightText='B   '+change(1-a.a,1-next,a.flowAB>a.flowBA)
  const split=compact?Math.max(.33,Math.min(.67,extent(leftText)/(extent(leftText)+extent(rightText)))):.54
  const details=(j:number)=>(j?'B → A   ':'A → B   ')+pct(j?1-a.a:a.a)+' × '+clean(j?p.back!:p.out!,3)+' = '+pct(j?a.flowBA:a.flowAB)
  const path=a.track.map((q,i)=>i===0?'M'+g.X(0)+' '+levels(q):'H'+g.X(i)+'V'+levels(q)).join('')
  return <g>
    {[0,1].map(j=><Label key={j} x={compact?w/2:w*(j?.75:.25)} y={compact?17+23*j:21}
      size={16} width={compact?w-20:w*.48}
      text={details(j)} tone={j?teal:blue} strong id={j?'back':'out'}/>)}
    {bands.map(([s,r,q,u],i)=>{
      const fill=colors[i]!,move=i===1||i===2
      const bow='M'+X(s)+' '+y+'H'+X(r)+'L'+X(u)+' '+z+'H'+X(q)+'Z'
      return <g key={i} {...spot('flow'+i,['A → A','B → A','A → B','B → B'][i]+' · '+pct(r-s))}>
        <path d={bow} fill={fill} fillOpacity={move?.43:.08}/>
        <rect x={X(s)} y={y-8} width={Math.max(0,X(r)-X(s))} height={16} fill={fill} fillOpacity={move?1:.4}/>
        <rect x={X(q)} y={z-8} width={Math.max(0,X(u)-X(q))} height={16} fill={fill} fillOpacity={move?1:.4}/>
        {move&&r-s>0&&<Arrow x1={X((s+r)/2)} y1={y+8} x2={X((q+u)/2)} y2={z-7} color={fill} width={2.5} dashed={i===1}/>}
      </g>
    })}
    {[a.a,next].map((ratio,j)=><g key={j}>
      <path d={'M'+X(ratio)+' '+((j?z:y)-10)+'v20'} stroke={ink} strokeWidth={2.3}/>
      <Label x={left/2} y={(j?z:y)+5} text={j?(zh?'下一步':'Next'):step} size={16} width={left-10} tone={muted}/>
    </g>)}
    <Label x={w*split/2} y={z+33} width={w*split-9} text={leftText} size={16} strong tone={blue}/>
    <Label x={w*(1+split)/2} y={z+33} width={w*(1-split)-9} text={rightText} size={16} tone={teal}/>
    <Label x={w*.24} y={g.t-16} width={w*.45} size={16} strong text={zh?'总体 · A 的比例':'Population · P(A)'} tone={blue}/>
    <Label x={w*.733} y={g.t-16} width={w*.49} text={msg} size={16} tone={muted}/>
    {[0,1].map(i=><g key={i}>
      <Guide x={g.l} y={g.Y(i)} u={g.r} v={g.Y(i)} color={faint} dash={false}/>
      <Label x={15} y={g.Y(i)+5} width={26} text={String(i)} size={15} tone={muted}/>
    </g>)}
    {a.steady!==null&&<Guide x={g.l} y={g.Y(a.steady)} u={g.r} v={g.Y(a.steady)} color={muted} width={1.8}/>}
    <polyline points={a.probs.map((q,i)=>g.X(i)+','+g.Y(q)).join(' ')} stroke={blue} strokeWidth={2.8} fill="none"/>
    <Label x={w*.24} y={levels(1)-18} width={w*.45} size={16} text={zh?'一条样本路径':'One sample path'} tone={ink}/>
    <Label x={w*.73} y={levels(1)-18} width={w*.44} size={17} text={(zh?'换边 ':'Switches ')+a.moves+(zh?' 次':'')} strong tone={warm} id="changes"/>
    {[0,1].map(i=><g key={i}>
      <Guide x={g.l} y={levels(i)} u={g.r} v={levels(i)} color={faint} dash={false}/>
      <Label x={16} y={levels(i)+5} width={28} text={i?'A':'B'} size={17} strong tone={i?blue:teal}/>
    </g>)}
    <path d={path} stroke={ink} strokeWidth={g.sx>3?2.3:1} fill="none" {...spot('track',step+' · '+(a.track[a.n]?'A':'B'),'line')}/>
    {a.track.map((q,i)=>i&&q!==a.track[i-1]&&g.sx>3?<g key={i} {...spot('path'+i,i+' · '+(q?'B → A':'A → B'))}>
      <path d={'M'+g.X(i)+' '+levels(0)+'V'+levels(1)} stroke={warm} strokeWidth={2.5}/>
      <circle cx={g.X(i)} cy={levels(q)} r={4.3} fill={warm}/>
    </g>:null)}
    {[0,max].map(i=><Label key={i} x={g.X(i)} y={h-9} text={String(i)} size={15} width={58} tone={muted}/>)}
    <Label x={w/2} y={h-9} text={zh?'步数':'Steps'} width={110} size={15} tone={muted}/>
    <Guide x={x} y={g.t} u={x} v={g.b} color={muted}/>
    <Guide x={x} y={levels(1)-6} u={x} v={levels(0)} color={muted}/>
    <Pin x={x} y={v} id="probability" word={'P(A) = '+clean(a.a,7)} color={blue} outline/>
    <circle cx={x} cy={b} r={7} fill={amber} stroke={ink} strokeWidth={2}/>
    <Drag cx={x} cy={v} control="time" value={x=>6*g.u(x)/N}/>
    <Drag cx={x} cy={b} control="time" value={x=>6*g.u(x)/N}/>
  </g>
}

export const views:Record<string,ComponentType<SceneProps>>={
  causal:Causal,expectation:Expectation,steady:Steady,mapping:Wiring,domino:Domino,
}
