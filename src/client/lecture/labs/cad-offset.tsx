import { offsetAt } from '../../../model/lecture/labs/cad-offset.js'
import { fmt as dist } from '../../../model/lecture/labs/lab-kit.js'
import { Bore, EdgeControl, Face, Span, Stock, navy } from './cad-paper.js'
import { Guide, PlaceOnAxis, Tag, blue, faint, muted, seq, spot, teal, useMark, waitingForMark, warm, type SceneProps } from './paper.js'
import { space } from './plot-paper.js'
import { Label } from './step-paper.js'

export function HoleOffset({p,t,zh,compact,uid,trying}:SceneProps){
  const {w,h}=space(compact), mark=useMark(), wait=waitingForMark(mark)
  const {width,rightX,leftX,shift,gap}=offsetAt(p,wait?0:t)
  const x=compact?26:38, step=(w-x-48)/150, X=(v:number)=>x+step*v
  const ruler=compact?62:49, a=compact?150:121, b=compact?273:218, mid=(a+b)/2
  const showStart=wait&&p.initial!==p.width
  const half=compact?33:28, end=X(width), upper=X(rightX), lower=X(leftX)
  const start=X(p.initial!), old=X(p.initial!-p.right!), r=4*step
  const R=zh?'甲':'Upper', L=zh?'乙':'Lower'
  const heading=(zh?'板宽 ':compact?'W ':'Width ')+dist(p.initial!)+' → '+dist(wait?p.width!:width)+' mm'
  const drag=zh?'拖右边同时改宽':'Drag right edge'
  const lock=(top:boolean)=>{
    const c=top?blue:teal, y=top?a:b, edge=top?end:x, cx=top?upper:lower
    const key=top?'rightX':'leftX', plate=top?R:L
    const label=top?(zh?'甲 · 右距锁定 ':'Right offset ')+dist(p.right!):(zh?'乙 · 左距锁定 ':'Left offset ')+dist(p.left!)
    const value=wait?(zh?'改后 x = ?':'New x = ?'):`x = ${dist(top?rightX:leftX)} mm`
    const line=top?y-half-11:y+half+25, dy=top?-half+8:half-8
    return <g>
      <Tag x={x} y={line} size={compact?Math.min(18,185/(label.length*.58+2)):19} strong color={c} anchor="start" id={top?'right':'left'} word={label+' mm'}>{label} mm</Tag>
      <Tag x={w-x} y={line} size={compact?18:20} anchor="end" strong color={c} id={key} word={plate+' '+value}>{value}</Tag>
      <Face uid={uid} x={x} y={y-half} w={end-x} h={half*2}/>
      {showStart&&<path d={`M${end} ${y-half}H${X(p.width!)}v${2*half}H${end}`} stroke={muted} strokeDasharray="6 5" strokeWidth={1.6} fill="none"
        {...spot('future',zh?'改宽后的板边':'Edge after resizing')}/>}
      <path d={`M${edge} ${y-half}v${2*half}`} stroke={c} strokeWidth={4}/>
      {(!wait||showStart)&&<>
        <g {...spot(top?'right':'left',label+' mm')}>
          <rect x={Math.min(edge,cx)} width={Math.abs(edge-cx)} y={y-half+1} height={2*half-2} fill={c} opacity=".13"/>
          <Span x={Math.min(edge,cx)} y={y+dy} len={Math.abs(edge-cx)} tone={c}/>
          <path d={`M${cx} ${y+dy}V${y}`} stroke={c} strokeWidth={1}/>
        </g>
        {top&&Math.abs(shift)>1&&<>
          <path d={`M${start} ${y-half}v${half*2}M${old} ${y}H${cx}`} stroke={muted} strokeWidth={1.5} strokeDasharray="5 5" fill="none"/>
          {Math.abs(old-cx)>2*r&&<circle cx={old} cy={y} r={r} stroke={muted} strokeWidth={1.4} strokeDasharray="4 4" fill="none"
            {...spot('old',zh?'甲孔心的原位置':'Original upper centre')}/>}
        </>}
        <g {...spot(key,plate+' '+(showStart?(zh?'原孔心':'original centre'):value))} data-answer={top&&mark?.phase==='done'?'':undefined}>
          <Bore x={cx} y={y} r={r} tone={c}/>
        </g>
      </>}
    </g>
  }
  const guess=mark?.value
  return <g>
    <Stock uid={uid}/>
    <Tag x={x} y={compact?24:19} size={compact&&heading.length>18?16:19} strong anchor="start" id="span" word={heading}>{heading}</Tag>
    <Tag x={w-x} y={compact?24:19} size={17} color={trying?blue:muted} anchor="end">{trying?drag:'x / mm →'}</Tag>
    <path d={`M${x} ${ruler}H${X(150)}`} stroke={navy} strokeWidth={1.45}/>
    {seq(31).map(i=><g key={i}>
      <path d={`M${X(5*i)} ${ruler}v${i%4===0?10:i%2===0?7:4}`} stroke={navy} opacity={i%4===0?1:.64}/>
      {i%4===0&&<Tag x={X(5*i)} y={ruler-6} size={16} color={muted}>{5*i}</Tag>}
    </g>)}
    <Guide x={x} y={ruler} u={x} v={b+half} color={faint} dash={false}/>
    {!wait&&<path d={`M${upper} ${ruler}v14M${upper} ${a-half-6}v6`} stroke={blue} strokeDasharray="4 3"/>}
    {lock(true)}
    {lock(false)}
    {showStart&&<Guide x={upper} y={a+r+4} u={lower} v={b-r-4} color={muted}/>}
    {!wait&&<>
      <g {...spot('gap',(zh?'两孔心横向间距 ':'Horizontal gap ')+dist(gap)+' mm')}>
        <Guide x={upper} y={a+r+4} u={upper} v={mid} color={blue}/>
        <Guide x={lower} y={b-r-4} u={lower} v={mid} color={teal}/>
        {gap>0?<Span x={Math.min(upper,lower)} y={mid} len={gap*step} tone={navy}/>
          :<circle cx={upper} cy={mid} r={4} fill={navy}/>}
      </g>
      <path d={`M${end} ${a+half}V${b-half}`} stroke={blue} strokeWidth={1.5} fill="none"/>
      <Label x={w*.26} y={h-18} width={w*.42} size={20} strong tone={blue} id="shift"
        text={(zh?'甲移动 ':'Shift ')+(shift>0?'+':'')+dist(shift)+' mm'}/>
      <Label x={w*.74} y={h-18} width={w*.42} size={20} strong id="gap"
        text={gap?(zh?'两孔相差 ':'Gap ')+dist(gap)+' mm':(zh?'两孔对齐':'Aligned')}/>
      <EdgeControl x={end} y={mid} reach={mid-a+half+12} control="width" label={drag} read={v=>(v-x)/step} trying={!!trying}/>
    </>}
    {wait&&<Label x={w/2} y={h-18} width={w-28} text={showStart?(zh?'虚线是新板边，标出甲的新孔心':'Dashed edge = new width. Mark upper x.'):(zh?'从左边量，标出甲的孔心':'Mark the upper centre from the left')} tone={blue} strong/>}
    {guess!==undefined&&<g data-mark="" {...spot('guess',mark!.describe(guess))} stroke={warm} strokeWidth={2.6} strokeDasharray="5 4" fill="none">
      <path d={`M${X(guess)} ${ruler}v14M${X(guess)} ${a-half}V${a+half}`}/>
      <circle cx={X(guess)} cy={a} r={r+4}/>
    </g>}
    <PlaceOnAxis x={x-19} y={ruler-20} width={w-x-4} height={a+half-ruler+34} zero={x} unit={step}/>
  </g>
}
