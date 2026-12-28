import type {ComponentType} from 'react'
import {gasLimit,edgeChain} from '../../../model/lecture/labs/phases.js'
import {rods,softPath} from '../../../model/lecture/labs/phases-soft.js'
import {digits} from '../../../model/lecture/physics/controls.js'
import { Guide, Tag, Pin, Drag, poly, spot, blue, teal, warm, ink, muted, faint, type SceneProps } from './paper.js'
import {Label,Tap,Options} from './step-paper.js'
import {Axes,plane,space} from './plot-paper.js'
import {Doubling} from './phases-light.js'

function Gas({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=gasLimit(p,t),b=counterpart?gasLimit(counterpart,t):a
  const anchor=(density:number,initial:number,tc:number)=>density>=.125&&density<=1?Math.max(initial,1.4*tc/density**(2/3)):initial
  const high=1.03*Math.max(anchor(p.density!,a.initial,a.tc),anchor(counterpart?.density??p.density!,b.initial,b.tc)),c=Math.max(p.sound!,counterpart?.sound??0)||1
  const g=plane(w,h,0,high,0,108,{left:41,right:w*.53,top:95,bottom:120})
  const z=plane(w,h,0,c*3,0,c*2,{left:w*.58,right:24,top:95,bottom:120})
  const x=g.X(a.temp),y=g.Y(a.condensed*100)
  return <g>
    <Label x={w*.243} y={26} width={w*.47} text={'T = '+digits(a.temp,5)+' nK'} tone={blue} size={17} id="thermal"/>
    <Label x={w*.744} y={26} width={w*.478} text={'Tc = '+digits(a.tc,6)+' nK'} size={17} id="critical"/>
    <Label x={w*.249} y={65} width={w*.486} text={(zh?'凝聚 ':'Condensed ')+digits(100*a.condensed,5)+'%'} tone={blue} size={18} id="amount"/>
    <Label x={w*.746} y={65} width={w*.474} text={zh?'能量除以动量':'Energy / momentum'} size={16}/>
    <Axes g={g} xs={[0]} ys={[0,100]} y="%" x="" grid={false}/>
    <Axes g={z} xs={[0]} x="" y="E/p" grid={false}/>
    <rect x={Math.min(x,g.X(a.tc))} y={g.t} width={Math.abs(x-g.X(a.tc))} height={g.b-g.t}
      fill={a.temp<a.tc?blue:warm} opacity={.105} {...spot('band','T − Tc = '+digits(a.temp-a.tc,6)+' nK')}/>
    <Guide x={x} y={g.t} u={x} v={g.b} color={blue}/>
    <Guide x={g.l} y={y} u={x} v={y} color={blue}/>
    <Guide x={g.X(a.tc)} y={g.t} u={g.X(a.tc)} v={g.b} color={muted}/>
    {a.tc/high>.15&&<Tag x={g.X(a.tc)} y={g.b+20} color={muted} size={15}>Tc</Tag>}
    <polyline points={poly(150,f=>[g.X(high*f),g.Y(100*a.fraction(high*f))])} stroke={blue} strokeWidth={2.7} fill="none"/>
    <Pin x={x} y={y} id="current" word={digits(a.temp,6)+' nK · '+digits(a.condensed*100,6)+'%'} outline/>
    <Drag control="temp" cx={x} cy={y} fixed at="end" label={zh?'终温':'Temperature'} value={u=>Math.max(0,g.u(u))}/>
    <rect x={z.l} y={z.Y(p.sound!)} width={z.r-z.l} height={z.b-z.Y(p.sound!)} fill={teal} opacity={.1}/>
    <Guide x={z.l} u={z.r} y={z.Y(p.sound!)} v={z.Y(p.sound!)} color={teal}/>
    {[0,p.sound!].map((s,i)=><g key={i}>
      <polyline points={poly(120,f=>[z.X(f*c*3),z.Y(a.ratio(f*c*3,s))])} stroke={i?teal:warm} strokeWidth={2.5} fill="none" strokeDasharray={i?undefined:'6 4'}/>
      <Pin x={z.l} y={z.Y(s)} id={'limit'+i} word={'vL = '+s+' mm/s'} outline color={i?teal:warm} r={5}/>
    </g>)}
    <Tag x={(g.l+g.r)/2} y={g.b+42} size={16} color={muted}>T / nK</Tag>
    <Tag x={(z.l+z.r)/2} y={z.b+28} size={16} color={muted}>p/m</Tag>
    <Label x={w*.257} y={h-53} width={w*.47} text={zh?'理想气体下限 0':'Ideal limit 0'} tone={warm} id="free"/>
    <Label x={w*.75} y={h-53} width={w*.461} text={(zh?'对照下限 ':'Other limit ')+digits(p.sound!,5)} tone={teal} id="speed"/>
    <Label x={w/2} y={h-16} width={w-30} size={16} text={zh?'切换数密度  1 ↔ 0.125  × 10²⁰ m⁻³':'Toggle density  1 ↔ 0.125  × 10²⁰ m⁻³'} tone={blue}/>
    <Tap x={w/2} y={h-21} w={w*.75} h={39} label={zh?'切换数密度':'Change density'} control="density" value={p.density===1?.125:1}/>
  </g>
}

function SSH({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=edgeChain(p),dx=(w-68)/(a.n-1),X=(i:number)=>34+dx*i
  const m=Math.max(a.v,a.w,counterpart?.inner??0,counterpart?.outer??0)||1,r=Math.min(8,dx*.325),y=h*.276,base=h*.571
  const E=(v:number)=>w/2+(w*.5-42)*v/(Math.max(a.v+a.w,(counterpart?.inner??0)+(counterpart?.outer??0))||1),L=E(-a.gap/2),R=E(a.gap/2),row=h*.802
  return <g>
    <Options x={4} y={25} w={w/2} items={zh?['A 开头','B 开头']:['A first','B first']} control="swap" selected={p.swap!}/>
    <Label x={w*.756} y={25} width={w*.45} text={'A '+digits(p.inner!,4)+'　·　B '+digits(p.outer!,4)} size={16} id="hops"/>
    <Label x={w/2} y={h*.187} width={w-20} text={t>=6?(zh?'两端权重和 ':'End weight ')+digits(100*a.edge,6)+'%':(zh?'格点 ':'Sites ')+a.n} tone={blue} id="ends"/>
    {[0,a.n-1].map(i=><g key={i}>
      <rect x={X(i)-r-4} y={y-r-4} width={2*r+8} height={base-y+r+8} rx={5} fill={blue} opacity={.095}/>
      <circle cx={X(i)} cy={y} r={r+3} stroke={blue} strokeWidth={1.8} fill="none"/>
    </g>)}
    {a.links.map((e,i)=>e?<Guide key={i} x={X(i)} y={y} u={X(i+1)} v={y} width={1+5*e/m} dash={false} color={muted}/>:null)}
    {a.weights.map((v,i)=>{
      const tone=i===0||i===a.n-1?blue:teal,d=h*.231*v*2
      return <g key={i} {...spot('site'+i,(zh?'格点 ':'Site ')+(i+1)+(t>=6?' · '+digits(v*100,6)+'%':''))}>
        <circle cx={X(i)} cy={y} r={r} fill={i%2?ink:teal}/>
        {t>=6&&<rect x={X(i)-r*.87} y={base-d} width={1.74*r} height={d} rx={1.6} fill={tone}/>}
      </g>
    })}
    <Guide x={X(0)-r} y={base} u={X(a.n-1)+r} v={base} color={faint} dash={false}/>
    {t>=6&&<g {...spot('ends-share',digits(a.edge*100,5)+'%')}>
      <rect x={X(0)} y={base+8} width={w-68} height={8} fill={teal} opacity={.42}/>
      <rect x={X(0)} y={base+8} width={(w-68)*a.weights[0]!} height={8} fill={blue}/>
      <rect x={X(a.n-1)-(w-68)*a.weights[a.n-1]!} y={base+8} width={(w-68)*a.weights[a.n-1]!} height={8} fill={blue}/>
    </g>}
    {t>=2&&<g>
      <Label x={w*.5} y={h*.697} width={w-20} size={17} text={(zh?'体能隙 ':'Bulk gap ')+digits(a.gap,5)} id="gap"/>
      <rect x={L} y={row-16} width={R-L} height={32} fill={teal} opacity={.098}/>
      <Guide x={29} y={row} u={w-29} v={row} color={muted} dash={false}/>
      {[L,R].map((x,i)=><Guide key={i} x={x} y={row-18} u={x} v={row+18} color={teal}/>)}
      <Tag x={w-15} y={row+4} color={muted} size={16}>E</Tag>
    </g>}
    {t>=4&&<g>
      {E(a.positive)-E(-a.positive)<24?
        <ellipse cx={E(0)} cy={row} rx={E(a.positive)-E(0)+10} ry={12} stroke={blue} strokeWidth={1.7} fill="none"/>:
        [-a.positive,a.positive].map(e=>
          <circle key={e} cx={E(e)} cy={row} r={10} stroke={blue} strokeWidth={1.7} fill="none"/>)}
      {a.states.map((q,i)=>{
        const on=a.closest.includes(q),x=E(q.E),dy=on?16:8
        return <g key={i} {...spot('state'+i,'E = '+digits(q.E,7))}>
          <Guide x={x} y={row-dy} u={x} v={row+dy} width={on?3:1.6} dash={false} color={on?blue:ink}/>
        </g>
      })}
      <Label x={w*.325} y={h*.937} width={w*.605} text={'min |E| = '+digits(a.positive,6)} tone={blue} id="min" size={17}/>
      <Label x={w*.825} y={h*.937} width={w*.317} text={a.pair?zh?'隙内有态':'In gap':zh?'隙内无态':'None in gap'} size={16} id="in"/>
    </g>}
  </g>
}

function Soft({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),chain=p.kind===1
  const a=p.kind?softPath(p,t):null,b=counterpart?.kind===p.kind&&p.kind?softPath(counterpart!,t):a
  const rodsNow=rods(p,t),reference=(q:typeof p)=>q.kind===2&&q.radius!>=.5?softPath({...q,radius:.5},6).span:0
  const d=Math.max(a?.span??1,b?.span??1,reference(p),counterpart?.kind===p.kind?reference(counterpart!):0)
  const scale=Math.min(w*.259,h*.315)/d
  const axisX=w*.783,axisY=h*.389,rad=Math.min(w*.138,h*.152)
  const line=(phi:number)=>[axisX+rad*Math.cos(phi),axisY-rad*Math.sin(phi)] as const
  const x=w*.322,y=h*.522,X=(v:number)=>x+scale*v,Y=(v:number)=>y-scale*v,side=w*.798
  const unit=chain?'':' µm'
  return <g>
    <Options x={9} y={25} w={w-18} control="kind" selected={p.kind!} items={zh?['液晶','聚合物链','胶体']:['Nematic','Polymer','Colloid']}/>
    {a?<g>
      <circle cx={x} cy={y} r={a.rms*scale} stroke={muted} strokeWidth={1.4} fill="none" strokeDasharray="5 4"/>
      <polyline points={a.spots.map(q=>[X(q.x),Y(q.y)]).join(' ')} stroke={blue} strokeWidth={1.8} fill="none"/>
      <Guide x={x} y={y} u={X(a.rms)} v={y} color={muted} dash={false} width={2}/>
      <path d={`M${X(a.rms)} ${y-5}v10`} stroke={muted} strokeWidth={2}/>
      <Guide x={x} y={y} u={X(a.end.x)} v={Y(a.end.y)} color={warm} width={2.3}/>
      <Pin x={x} y={y} id="seed" word={zh?'起点':'Start'} color={ink} r={4}/>
      <Pin x={X(a.end.x)} y={Y(a.end.y)} id="endpoint" word={digits(a.distance,6)+unit} color={warm}/>
      <Label x={side} y={h*.236} width={w*.38} text={chain?'N = '+a.i:'t = '+digits(a.time,5)+' s'} size={18} id="N"/>
      {!chain&&<Label x={side} y={h*.355} width={w*.37} text={'D '+digits(a.D,4)+' µm²/s'} size={16} id="D"/>}
      <Label x={side} y={h*.491} width={w*.37} text={zh?'本次距离':'This distance'} size={16} tone={warm}/>
      <Label x={side} y={h*.574} width={w*.37} text={digits(a.distance,6)+unit} tone={warm} id="sample"/>
      <Label x={side} y={h*.715} width={w*.37} text={zh?'均方根':'RMS'} size={16} tone={muted}/>
      <Label x={side} y={h*.806} width={w*.374} text={digits(a.rms,6)+unit} id="rms"/>
      <Label x={w/2} y={h-15} width={w-20} text={(zh?'换一次抽样':'Change draw')+(chain?zh?'  ·  长度按 1 个链段计':'  ·  distances in bonds':'')} tone={blue} size={17}/>
      <Tap x={w/2} y={h-22} w={w*.71} h={40} control="seed" value={(p.seed!+1)%4294967296} label={zh?'换抽样':'New seed'}/>
    </g>:<g>
      {rodsNow.bars.map((q,i)=><g key={i} transform={`translate(${24+q.x*(w*.57-28)} ${66+q.y*(h-196)}) rotate(${q.angle*180/Math.PI})`}>
        <path d="M-13 0H13" stroke={teal} strokeWidth={4.5} strokeLinecap="round"/>
        <circle cx={11} r={2.4} fill={ink}/>
      </g>)}
      <g {...spot('director',zh?'二倍角向量和的平均值':'Mean doubled-angle vector')}>
        <circle cx={axisX} cy={axisY} r={rad} fill="none" stroke={faint}/>
        {rodsNow.bars.map(({angle},i)=>{
          const [u,v]=line(2*angle)
          return <g key={i}>
            <Guide x={axisX} y={axisY} u={u} v={v} color={faint} dash={false}/>
            <circle cx={u} cy={v} r={2.1} fill={teal}/>
          </g>
        })}
        <Guide x={axisX} y={axisY} u={axisX+rad*rodsNow.S} v={axisY} color={blue} width={4} dash={false}/>
        <circle cx={axisX+rad*rodsNow.S} cy={axisY} r={4} fill={blue}/>
        <Label x={axisX} y={axisY+rad+22} width={w*.369} size={16} text={zh?'二倍角 2θ':'Double angle 2θ'}/>
      </g>
      <Label x={w*.266} y={h-72} width={w*.5} text={'S₂ = '+digits(rodsNow.S,6)} id="order" tone={teal}/>
      <Label x={w*.767} y={h-72} width={w*.42} text={zh?'全部掉头 ↻':'Reverse ↻'} tone={blue}/>
      <Tap x={w*.766} y={h-77} w={w*.38} h={42} control="reverse" value={1-p.reverse!} label={zh?'全部掉头':'Reverse rods'}/>
      <Guide x={77} y={h-30} u={w-77} v={h-30} color={muted} dash={false}/>
      <Tag x={39} y={h-24} size={15} color={muted}>{zh?'分散':'Spread'}</Tag>
      <Tag x={w-39} y={h-24} size={15} color={muted}>{zh?'平行':'Aligned'}</Tag>
      <Pin x={77+(w-154)*p.align!} y={h-30} id="align" word={String(p.align)} outline/>
      <Drag cx={77+(w-154)*p.align!} cy={h-30} control="align" label={zh?'取向集中程度':'Alignment'} value={u=>(u-77)/(w-154)}/>
    </g>}
  </g>
}
export const views:Record<string,ComponentType<SceneProps>>={condensation:Gas,edgestates:SSH,softmatter:Soft,doubling:Doubling}
