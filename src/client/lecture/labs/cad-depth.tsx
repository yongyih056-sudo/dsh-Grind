import { depthAt } from '../../../model/lecture/labs/cad-depth.js'
import { fmt as num } from '../../../model/lecture/labs/lab-kit.js'
import { Bore, EdgeControl, Face, Span, Stock, navy } from './cad-paper.js'
import { Guide, PlaceOnAxis, Tag, blue, faint, muted, seq, spot, teal, useMark, waitingForMark, warm, type SceneProps } from './paper.js'
import { space } from './plot-paper.js'
import { Label } from './step-paper.js'

/** Walls share the same two projected tangents as the circle in plan. A through cut
 * leaves two separate solids in section. In particular there is no closing stroke. */
function section(l:number,r:number,a:number,b:number,top:number,bottom:number,floor:number,open:boolean){
  const walls=`M${l} ${top}H${a}V${bottom}H${l}ZM${b} ${top}H${r}V${bottom}H${b}Z`
  return open?walls:`M${l} ${top}H${a}V${floor}H${b}V${top}H${r}V${bottom}H${l}Z`
}

export function BoreDepth({p,t,zh,compact,uid,trying}:SceneProps){
  const {w,h}=space(compact), mark=useMark(), wait=waitingForMark(mark)
  const s=depthAt(p,wait?4:t), unit=compact?4.3:4.65
  const mid=compact?205:320, dx=compact?88:134, first=mid-dx, last=mid+dx
  const top=compact?202:148, Y=(n:number)=>top+unit*n, bottom=Y(s.thickness)
  const plan=compact?111:88, radius=unit*5, half=unit*17.5, hh=unit*7.6
  const fixed=Y(p.depth!), grip=first-half-20, g=mark?.value
  const heading=(zh?'板厚 ':compact?'T ':'Thickness ')+num(p.initial!)+' → '+num(s.thickness)+' mm'
  const change=zh?'拖底边改变板厚':'Drag the underside'
  const setDepth=zh?'拖动改变固定切深':'Drag to change fixed depth'
  const sheet=(left:boolean)=>{
    const cx=left?first:last, l=cx-half, r=cx+half, a=cx-radius, b=cx+radius
    const depth=left?s.cut:s.through, y=Y(depth), open=!left||s.open, c=left?blue:teal
    const code=left?'A':'B', key=left?'cut':'through'
    const condition=left?(zh?'甲 · 定深 ':'Fixed ')+num(p.depth!)+' mm':(zh?'乙 · 贯穿全部':'Through all')
    const actual=(zh?'实切 ':'Cut ')+num(depth)+' mm'
    const label=open?(zh?'无底 · 已贯穿':'Open through'):(zh?'有底 ':'Floor ')+num(s.floor)+' mm'
    const path=section(l,r,a,b,top,bottom,y,open||wait)
    const letter=code+'–'+code
    return <g>
      <Label x={cx} y={compact?57:45} width={2*dx-8} text={condition} strong tone={c} size={compact?18:19} id={left?'depth':'all'}/>
      <g {...spot('plan'+code,condition+(zh?' · 俯视和剖切线 ':' · Plan and cutting plane ')+letter)}>
        <Face uid={uid} x={l} y={plan-hh} w={2*half} h={2*hh}/>
        <Bore x={cx} y={plan} r={radius} tone={c}/>
        <path d={`M${l+8} ${plan}H${r-8}`} stroke={navy} strokeDasharray="12 4 2 4" strokeWidth={1.5}/>
        {[l+12,r-12].map(x=><g key={x}>
          <path d={`M${x} ${plan}v18m-4 -7l4 7 4 -7`} stroke={navy} strokeWidth={1.8} fill="none"/>
          <Tag x={x} y={plan-7} color={navy} strong size={16}>{code}</Tag>
        </g>)}
      </g>
      {[a,b].map(x=><Guide key={x} x={x} y={plan} u={x} v={top} color={c} width={1.2}/>)}
      <Tag x={cx} y={top-(compact?23:8)} size={16} color={c} strong>{letter}</Tag>
      <g {...spot('section'+code,letter+(zh?' · 孔轴剖面':' · Axial section'))}>
        <path d={path} fill={`url(#${uid}face)`}/>
        {!wait&&!open&&<rect x={a} y={y} width={b-a} height={bottom-y} fill={teal} opacity=".34"
          {...spot('floor',label)}/>}
        <path d={path} fill={`url(#${uid}cut)`} stroke={navy} strokeWidth={1.8}/>
      </g>
      {wait?<g>
        <rect x={a+2} y={top} width={b-a-4} height={bottom-top} fill={c} opacity=".13"/>
        <path d={`M${a} ${bottom}H${b}`} stroke={muted} strokeDasharray="3 4" strokeWidth={1.5}/>
        {(!left||g===undefined)&&<Tag x={cx} y={(top+bottom)/2+6} color={muted} size={19} strong>?</Tag>}
      </g>:<>
        <g {...spot(key,condition+' · '+actual)}>
          <path d={`M${cx} ${top}V${open?bottom+6:y}`} stroke={c} strokeDasharray="9 4 2 4" strokeWidth={1.5}/>
          {open?<path d={`M${cx-5} ${bottom}l5 6 5 -6`} stroke={c} strokeWidth={2.3} fill="none"/>
            :<path d={`M${a} ${y}H${b}`} stroke={c} strokeWidth={2.6}/>}
        </g>
        {!open&&s.floor*unit>12&&<Span x={cx} y={y} len={s.floor*unit} vertical tone={navy}/>}
        <g data-answer={left&&mark?.phase==='done'?'':undefined}>
          <Label x={cx} y={h-(compact?41:32)} width={2*dx-10} size={compact?19:21} tone={c} text={label} strong id={left?'floor':'exit'}/>
          <Label x={cx} y={h-(compact?13:8)} width={2*dx-10} size={17} tone={muted} text={actual} id={key}/>
        </g>
      </>}
    </g>
  }
  return <g>
    <Stock uid={uid}/>
    <Tag x={compact?17:32} y={compact?25:20} anchor="start" size={compact&&heading.length>16?16:19} strong id="thick" word={heading}>{heading}</Tag>
    <Tag x={w-(compact?17:32)} y={compact?25:20} anchor="end" color={muted} size={17}>{zh?'俯视 ↓ 轴向剖面':'Plan ↓ Axial section'}</Tag>
    {sheet(true)}
    {sheet(false)}
    {wait?<g>
      <path d={`M${grip} ${top}V${bottom}`} stroke={navy} strokeWidth={1.5}/>
      {seq(Math.floor(s.thickness)+1).map(i=><path key={i} d={`M${grip} ${bottom-unit*i}h${i%4?5:10}`} stroke={navy}/>)}
      <Tag x={grip} y={top-8} color={navy} size={16}>{num(s.thickness)}</Tag>
      <Tag x={grip} y={bottom+20} color={navy} size={16}>0</Tag>
      <Label x={w/2} y={h-14} width={w-24} tone={blue} strong text={zh?'在左边标出底厚，若贯穿就选 0':'Mark the left floor, or 0 for an opening'}/>
    </g>:<>
      <path d={`M${first+half} ${bottom}H${last-half}`} stroke={faint} strokeDasharray="4 4" fill="none"/>
      {Math.abs(s.thickness-p.initial!)>1&&<path d={`M${first-half} ${Y(p.initial!)}H${first-radius}M${last+radius} ${Y(p.initial!)}H${last+half}`}
        stroke={muted} strokeDasharray="5 4" strokeWidth={1.7} {...spot('original',zh?'原板底面':'Original underside')}/>}
      <g {...spot('depth',(zh?'甲从顶面切入 ':'Fixed cut from the top ')+num(p.depth!)+' mm')}>
        <path d={`M${grip} ${top}V${fixed}H${first-radius}`} stroke={blue} strokeWidth={1.7} fill="none" strokeDasharray="4 4"/>
        {p.depth!>s.thickness&&<Guide x={first-radius} y={bottom} u={first-radius} v={fixed} color={blue}/>}
        {!trying&&<circle cx={grip} cy={fixed} r={4} fill={blue}/>}
      </g>
      <EdgeControl x={mid} y={bottom} reach={2*dx-21} vertical control="thickness" label={change} read={v=>(v-top)/unit} trying={!!trying}/>
      <EdgeControl x={grip} y={fixed} reach={25} vertical centered control="depth" label={setDepth} read={v=>(v-top)/unit} trying={!!trying}/>
    </>}
    {g!==undefined&&<path data-mark="" d={`M${grip} ${bottom-g*unit}H${first+radius+8}`}
      stroke={warm} strokeDasharray="5 4" strokeWidth={2.6} {...spot('guess',mark!.describe(g))}/>}
    <PlaceOnAxis x={0} y={top-19} width={mid} height={bottom-top+50} zero={bottom} unit={-unit} vertical/>
  </g>
}
