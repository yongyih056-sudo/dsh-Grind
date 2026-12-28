import {domainState,cooling} from '../../../model/lecture/labs/detectors-materials.js'
import {digits} from '../../../model/lecture/physics/controls.js'
import { Guide, Tag, Pin, Drag, poly, spot, seq, blue, teal, warm, ink, muted, type SceneProps } from './paper.js'
import {Label,Tap,Options} from './step-paper.js'
import {Axes,plane,space} from './plot-paper.js'

export function Domains({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=domainState(p,t),max=Math.max(p.peak!,counterpart?.peak??0)||1
  const g=plane(w,h,-max*1.09,max*1.09,-1.1,1.1,{left:w*.477,right:22,top:70,bottom:112}),{X,Y}=g
  const sx=w*.064,sy=(g.b-g.t)/6
  const U=(i:number)=>36+((i%4)+.5)*sx,V=(i:number)=>g.t+(.5+Math.floor(i/4))*sy
  const path=[0,1,0,-1,0,1],tx=(s:number)=>28+(w-56)*s/5,ty=(v:number)=>h-55-14*v,step=Math.min(4,Math.floor(t))
  return <g>
    <Label x={w*.245} y={27} width={w*.47} text={'H = '+digits(a.H,5)+' A/m'} size={18} id="H"/>
    <Label x={w*.744} y={27} width={w*.47} text={'M/Mₛ = '+digits(a.M,6)} tone={teal} id="M"/>
    <Label x={w*.219} y={g.t-12} width={w*.37} text={'↑ '+a.positive+'　·　↓ '+(24-a.positive)} size={17} id="signs"/>
    {a.thresholds.map((threshold,j)=>{
      const v=a.spins[2*j]!,other=a.spins[2*j+1]!,x=U(2*j),y=V(2*j)
      if(v!==other)return null
      return <rect key={j} x={x-sx*.46} y={y-sy*.45} width={sx*1.92} height={sy*.9}
        fill="none" rx={6} stroke={v>0?blue:warm} strokeWidth={2} {...spot('pair'+j,'±'+digits(threshold,5)+' A/m')}/>
    })}
    {a.spins.map((v,i)=>{
      const x=U(i),y=V(i),c=v>0?blue:warm
      return <g key={i} {...spot('dom'+i,(v>0?'↑ ':'↓ ')+(zh?'门槛 ':'Threshold ')+digits(a.thresholds[i>>1]!,5)+' A/m')}>
        <rect x={x-sx*.46} y={y-sy*.46} width={sx*.92} height={sy*.92} rx={5} fill={c} opacity={.109}/>
        <path d="M0 8V-8M-5-3L0-8L5-3" stroke={c} strokeWidth={2.4} strokeLinecap="round" fill="none"
          transform={`translate(${x} ${y}) scale(1 ${v})`}/>
      </g>
    })}
    <Axes g={g} xs={[-max,max]} ys={[-1,1]} x="H" y="M/Mₛ"/>
    <polyline points={a.history.map(v=>[X(v.H),Y(v.M)]).join(' ')} stroke={teal} strokeWidth={2.8} fill="none"/>
    {[0,2,4].map(i=>{
      if(i>t)return null
      const m=domainState(p,i).M,cy=Y(m),tone=i===0?ink:m>0?blue:warm
      return <g key={i} {...spot('memory'+i,'H = 0 · M/Mₛ = '+digits(m,5))}>
        <Guide x={X(0)-14} y={cy} u={X(0)+14} v={cy} color={tone} dash={false} width={3}/>
        <circle cx={X(0)} cy={cy} r={4} fill={tone}/>
        <Guide x={tx(i)} u={tx(i)} y={ty(0)} v={ty(0)-m*19} color={tone} width={4} dash={false}/>
      </g>
    })}
    <Pin x={X(a.H)} y={Y(a.M)} outline id="here" word={digits(a.H,6)+' A/m · '+digits(a.M,6)}/>
    <Label x={w*.206} y={g.b+21} width={w*.39} text={(zh?'同向对数 ':'Aligned pairs ')+a.thresholds.filter((_,j)=>a.spins[2*j]===a.spins[2*j+1]).length+'/12'} size={16} tone={muted}/>
    <polyline points={path.map((v,i)=>[tx(i),ty(p.peak?v:0)]).join(' ')} stroke={muted} strokeWidth={1.7} fill="none"/>
    {path.map((v,i)=>{
      const x=tx(i),y=ty(p.peak?v:0),label=!p.peak?'0':['0','+','0','−','0','+'][i]!
      return <g key={i}>
        <circle cx={x} cy={y} r={3} fill={ink}/>
        <Tag x={x} y={h-6} size={15} color={muted}>{label}</Tag>
        <Tap x={x} y={h-17} w={50} h={34} control="time" value={i} label={'H = '+digits(v*p.peak!,4)+' A/m · '+i}/>
      </g>
    })}
    <Pin x={tx(t)} y={ty(p.peak?a.H/p.peak!:0)} r={7} outline id="sweep" word={(zh?'外场历程 ':'Field history ')+step+' → '+(step+1)}/>
    <Drag control="time" r={21} cx={tx(t)} cy={ty(p.peak?a.H/p.peak!:0)} label={zh?'拖外场历程':'Scrub field history'} value={u=>5*(u-28)/(w-56)}/>
  </g>
}
export function Meissner({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=cooling(p,t),d=a.d,level=p.applied!,top=Math.max(level,counterpart?.applied??0)||1
  const edge=Math.max(d,counterpart?.half??0)
  const g=plane(w,h,-edge,edge,0,top*1.13,{left:56,right:30,top:108,bottom:96}),{X,Y}=g
  const state=a.superconducting?zh?'超导':'Meissner':a.perfect?zh?'磁通保持':'Frozen flux':zh?'正常态':'Normal'
  const tx=28+t/6*(w-56),threshold=p.ideal?p.tc!:a.threshold
  const when=a.crossing===null?null:a.crossing/6
  return <g>
    <Options x={13} y={25} w={w-26} control="ideal" selected={p.ideal!} items={zh?['超导平板','理想导体']:['Superconductor','Perfect conductor']} at="keep"/>
    <Label x={w*.254} y={64} width={w*.47} text={'T = '+digits(a.T,5)+' K'} id="temp" tone={blue} size={17}/>
    <Label x={w*.746} y={64} width={w*.47} text={state} id="state" tone={a.superconducting?teal:ink} size={17}/>
    <rect x={X(-d)} y={g.t} width={X(d)-X(-d)} height={g.b-g.t} fill={blue} fillOpacity={.045}/>
    <polygon points={X(-d)+','+Y(0)+' '+poly(260,f=>{
      const v=d*Math.sin((f-.5)*Math.PI)
      return [X(v),Y(a.profile(v))]
    })+' '+X(d)+','+Y(0)} fill={teal} fillOpacity={.18}/>
    {seq(13).map(i=>{
      const q=d*(i-6)/6
      return <g key={i}>
        <Guide x={X(q)} y={Y(level)} u={X(q)} v={Y(a.profile(q))} color={muted}/>
        <Guide x={X(q)} y={Y(a.profile(q))} u={X(q)} v={Y(0)} color={teal} dash={false} width={2}/>
      </g>
    })}
    <Axes g={g} xs={[-d,0,d]} ys={[0,top]} x="" y="" grid={false}/>
    <Label x={w/2} y={91} width={w-30} text={(zh?'中心场比 ':'B(0) / Bc(0) = ')+digits(a.center,6)} tone={teal} size={17} id="center"/>
    <Guide x={X(-d)} y={Y(level)} u={X(d)} v={Y(level)} color={muted}/>
    <polyline points={poly(260,f=>{
      const v=d*Math.sin((f-.5)*Math.PI)
      return [X(v),Y(a.profile(v))]
    })} fill="none" stroke={teal} strokeWidth={3}/>
    <Pin x={X(0)} y={Y(a.center)} color={teal} id="probe" word={'B(0)/Bc(0) = '+digits(a.center,7)}/>
    <Label x={w/2} y={h-48} width={w-18} text={'x / λ₀　·　B / Bc(0)　·　'+(zh?'外场 ':'Applied ')+digits(level,4)} size={16} tone={muted}/>
    <Guide x={28} y={h-25} u={w-28} v={h-25} color={muted} dash={false}/>
    {when!==null&&when<=1&&when>=0&&<path d={`M${28+when*(w-56)} ${h-35}v20`} stroke={warm} strokeWidth={2} {...spot('Tc',digits(threshold,5)+' K')}/>}
    <Pin x={tx} y={h-25} id="cool" outline word={digits(a.T,6)+' K'}/>
    <Drag cx={tx} cy={h-25} control="time" label={zh?'冷却过程':'Cooling'} value={u=>6*(u-28)/(w-56)}/>
  </g>
}
