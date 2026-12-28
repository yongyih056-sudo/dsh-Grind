import {buildLight} from '../../../model/lecture/labs/phases-light.js'
import {digits} from '../../../model/lecture/physics/controls.js'
import { Guide, Tag, Pin, Drag, poly, spot, useMark, waitingForMark, PlaceOnAxis, blue, teal, warm, muted, faint, type SceneProps } from './paper.js'
import {Label,Tap} from './step-paper.js'
import {Axes,plane,space} from './plot-paper.js'

export function Doubling({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=buildLight(p,t),mark=useMark(),wait=waitingForMark(mark)
  const g=plane(w,h,0,a.L,0,100,{left:w*.522,right:35,top:94,bottom:108}),{X,Y}=g
  const q=Math.abs(a.q)*a.L,envelope=q>24*Math.PI
  // |A| ≤ min(1, 2/|ΔkL|)。镜头按整块晶体定标，拖动时不变焦。
  const peer=counterpart?Math.abs(counterpart.mismatch!)*counterpart.length!:q
  const zoom=wait?1:Math.max(1,Math.min(4,Math.floor(Math.min(peer,q)/2)))
  const x=w*.206,y=h*.493,r=Math.min(w*.165,h*.215),u=(v:number)=>x+r*zoom*v,v=(n:number)=>y-r*zoom*n
  const mid=a.at(Math.min(a.L/2,a.z)),zero=a.at(0)
  const parts=[zero,mid,a.now]
  const mismatch=p.mismatch===Math.PI?'π':digits(a.q,5)
  return <g>
    <Label x={w/2} y={24} width={w-18} size={17} id="input" text={'λ '+digits(p.wave!,6)+' nm　·　L '+digits(a.L,5)+' mm　·　Δk '+mismatch+' rad/mm'}/>
    <Label x={w*.219} y={61} width={w*.423} size={17} text={(zh?'复振幅':'Amplitude')+(zoom>1?' ×'+zoom:'')}/>
    <Label x={w*.747} y={61} width={w*.465} size={17} text={wait?zh?'标出口强度':'Mark exit':(zh?'相对强度 ':'Intensity ')+digits(a.now.relative,5)+'%'} id="relative" tone={blue}/>
    <Axes g={g} xs={[0,a.L]} ys={[0,50,100]} x="" y="%" grid={false}/>
    <Guide x={x-r} y={y} u={x+r} v={y} color={faint} dash={false}/>
    <Guide x={x} y={y-r} u={x} v={y+r} color={faint} dash={false}/>
    <circle cx={x} cy={y} r={r} fill="none" stroke={faint}/>
    {!wait&&<g>
      <polyline points={poly(180,f=>{
        const s=a.at(f*(a.coherence?Math.min(a.z,2*a.coherence):a.z))
        return [u(s.re),v(s.im)]
      })} stroke={teal} strokeWidth={2.6} fill="none"/>
      <Guide x={x} y={y} u={u(a.now.re)} v={v(a.now.im)} color={blue} width={2.6} dash={false}/>
      {[0,1].map(i=>{
        const start=parts[i]!,end=parts[i+1]!,sx=u(start.re),sy=v(start.im)
        const dx=u(end.re)-sx,dy=v(end.im)-sy,tone=i?warm:blue
        if(a.z<=i*a.L/2)return null
        return <g key={i} {...spot('part'+i,(i?zh?'后半段 ':'Second half ':zh?'前半段 ':'First half ')+
          digits(end.re-start.re,4)+' + i ('+digits(end.im-start.im,4)+')')}>
          <Guide x={sx} y={sy} u={sx+dx} v={sy+dy} color={tone} dash={!!i} width={2.4}/>
          {Math.hypot(dx,dy)>9&&<path d="M6 0L-4 -5V5Z" fill={tone}
            transform={`translate(${sx+dx*.65} ${sy+dy*.65}) rotate(${Math.atan2(dy,dx)*180/Math.PI})`}/>}
        </g>
      })}
      {a.z>=a.L/2&&<rect x={u(mid.re)-4} y={v(mid.im)-4} width={8} height={8} fill={teal}/>}
      <Pin x={u(a.now.re)} y={v(a.now.im)} word={'A = '+digits(a.now.re,5)+' + i ('+digits(a.now.im,5)+')'} id="sum" outline/>
      <Guide x={X(a.L/2)} y={g.t} u={X(a.L/2)} v={g.b} color={muted}/>
      <Tag x={X(a.L/2)} y={g.b+20} color={muted} size={15}>½L</Tag>
      {!envelope&&a.z>=a.L/2&&<rect x={X(a.L/2)-4} y={Y(mid.relative)-4} width={8} height={8} fill={teal}/>}
      <polyline points={poly(300,f=>{
        const z=f*a.z
        return [X(z),Y(envelope?100*Math.min((z/a.L)**2,(2/q)**2):a.at(z).relative)]
      })} fill="none" stroke={blue} strokeWidth={2.8} strokeDasharray={envelope?'6 4':undefined}/>
      <circle data-answer="" cx={X(a.z)} cy={Y(a.now.relative)} r={6} fill={blue} {...spot('answer',digits(a.now.relative,6)+'%')}/>
      <Drag cx={X(a.z)} cy={Y(a.now.relative)} label={zh?'传播距离':'Propagation'} control="time" value={k=>6*g.u(k)/a.L}/>
      <Label x={w*.212} y={h-70} width={w*.39} size={16} text={'2ω · '+digits(a.wavelength,6)+' nm'} tone={teal} id="wave"/>
      <Label x={w*.729} y={h-66} width={w*.49} size={16} text={(envelope?zh?'包络 ':'Envelope ':'')+'z '+digits(a.z,6)+' mm'} id="distance"/>
      {[0,1].map(i=>{
        const a0=parts[i]!,a1=parts[i+1]!,dx=a1.re-a0.re,dy=a0.im-a1.im
        const tone=i?warm:blue,cx=w*(.25+i*.5)
        const angle=Math.atan2(dy,dx)*180/Math.PI
        return <g key={i}>
          <Label x={cx+13} y={h-43} width={w*.35} text={i?zh?'后半段':'Second half':zh?'前半段':'First half'} tone={tone} size={16}/>
          {Math.hypot(dx,dy)>1e-10&&<path d="M-8 0H8M2 -5L8 0L2 5" fill="none" stroke={tone} strokeWidth={2.1}
            transform={`translate(${cx-w*.132} ${h-48}) rotate(${angle})`}/>}
        </g>
      })}
      {[0,Math.PI].map((n,i)=>{
        const cx=w*(.25+i*.5),name=i?'Δk = π rad/mm':zh?'完全匹配':'Matched'
        return <g key={i}><Label x={cx} y={h-19} width={w*.467} text={name} tone={a.q===n?blue:muted} strong={a.q===n} size={17}/>
          <Tap x={cx} y={h-22} w={w*.48} h={42} control="mismatch" value={n} label={name}/></g>
      })}
    </g>}
    {wait&&<Label x={w/2} y={h-49} width={w-22} text={zh?'右图横轴为晶体内距离 / mm':'Horizontal axis on right · distance / mm'} size={16} tone={muted}/>}
    {mark?.value!==undefined&&<circle data-mark="" cx={X(a.L)} cy={Y(mark.value)} r={11} stroke={warm} strokeWidth={2.6} strokeDasharray="5 3" fill="none" {...spot('guess',mark.describe(mark.value))}/>}
    <PlaceOnAxis x={g.l-10} y={g.t} width={g.r-g.l+20} height={g.b-g.t} zero={g.b} unit={-g.sy} vertical/>
  </g>
}
