import { beamError, beamState, peakLabel, scanTime, type Beam } from '../../../model/lecture/labs/statics.js'
import { clamp, fmt } from '../../../model/lecture/labs/lab-kit.js'
import { Arrow, Drag, Guide, PlaceOnAxis, Tag, blue, faint, ink, muted, paper, seq, spot, teal, useMark, warm, waitingForMark, type SceneProps } from './paper.js'
import { Label, Tap, Threshold } from './step-paper.js'

function field(compact:boolean) {
  const w=compact?400:640,h=compact?400:320,left=compact?43:62
  return { w,h,left,right:w-left,width:w-2*left,deck:compact?117:96,top:compact?222:177 }
}
type Layout = ReturnType<typeof field>

// 铰支与滚支保留各自的轮廓，横梁只作剖面示意，不用弯曲的形状冒充挠度。
function Bearing({x,y,roller}:{x:number;y:number;roller:boolean}){
  return <g transform={`translate(${x} ${y})`} stroke={ink} strokeWidth={1.8}>
    <path d="M0 2L-16 19H16Z" fill={paper}/>
    <path d="M0 2L-16 19H16Z" fill={blue} fillOpacity=".17" stroke="none"/>
    <circle r={4.2} fill={paper}/>
    {roller&&[-10,10].map(n=><circle key={n} cx={n} cy={23} r={4} fill={paper}/>)}
    <g transform={`translate(0 ${roller?27:19})`}>
      <path d="M-22 0h44"/>
      {seq(7).map(i=><path key={i} d={`M${i*6-17} 1l-4 5`} strokeWidth={1.2}/>)}
    </g>
  </g>
}

type Sheet = {s:Beam;f:Layout;v:SceneProps}
function Arms({s,f,zh}:{s:Beam;f:Layout;zh:boolean}){
  const {left,deck:y,width,w}=f,pos=s.loads[0]!.x
  if(s.loads.length>1||pos===0||pos===s.L)
    return <Tag x={w/2} y={y+36} color={muted} size={17}>{fmt(s.L)} m</Tag>
  const split=left+width*pos/s.L
  return <g {...spot('load-arms',(zh?'载荷离 A ':'Load from A ')+fmt(pos)+' m · '+(zh?'离 B ':'from B ')+fmt(s.L-pos)+' m')}>
    {[[left,split,pos],[split,left+width,s.L-pos]].map(([a,b,d],i)=>{
      const lo=a!,hi=b!
      return hi-lo>53&&<g key={i}>
        <path d={`M${lo} ${y-24}v8m0-4H${hi}m0-4v8`} stroke={muted} fill="none" strokeWidth={1.35}/>
        <Label x={(lo+hi)/2} y={y-28} width={hi-lo-8} text={fmt(d!)+' m'} size={17} tone={muted}/>
      </g>
    })}
  </g>
}

function Girder({s,f,v,hidden}:{hidden:boolean}&Sheet){
  const {left,right,width,w,deck:y}=f,{zh,compact,paired,counterpart}=v
  const grain=v.uid+'-grain',at=(a:number)=>left+a/s.L*width
  const ratio=(compact?72:55)/Math.max(s.total,counterpart?counterpart.load!+counterpart.second!:0)
  const loadX=s.loads.map(({x})=>at(x))
  const labelGap=compact?172:212, safeGap=Math.min(labelGap,w/2-12)
  const mid=clamp((loadX[0]!+(loadX[1]??loadX[0]!))/2,safeGap+5,w-safeGap-5)
  const crowded=loadX.length>1 && Math.abs(loadX[0]!-loadX[1]!)<labelGap
  const rise=compact?94:78
  return <>
    <defs><pattern id={grain} width={4} height={4} patternUnits="userSpaceOnUse">
      <circle cx={1} cy={1} r={.9} fill={ink} opacity=".48"/><circle cx={3} cy={3} r={.7} fill={ink} opacity=".28"/>
    </pattern></defs>
    <g {...spot('span',zh?`A 至 B 的跨度为 ${fmt(s.L)} m`:`Support spacing ${fmt(s.L)} m`)}>
      <rect x={left-7} y={y-10} width={width+14} height={18} rx={2} fill={paper}/>
      <rect x={left-7} y={y-10} width={width+14} height={18} rx={2} fill={blue} fillOpacity=".19" stroke={ink} strokeWidth={2}/>
      <rect x={left-6} y={y} width={width+12} height={6} fill={`url(#${grain})`}/>
      <path d={`M${left-5} ${y-6}h${width+10}`} stroke={paper} strokeWidth={2}/>
      {seq(11).map(i=><path key={i} d={`M${left+i*width/10} ${y+7}v${i%5?-4:-8}`} stroke={ink}/>)}
      <Bearing x={left} y={y+9} roller={false}/><Bearing x={right} y={y+9} roller/>
      <Arms f={f} s={s} zh={zh}/>
      {s.loads.length===1&&s.loads[0]!.x>0&&s.loads[0]!.x<s.L&&<Tag x={w/2} y={y+33} color={muted} size={17}>{'A — B   '+fmt(s.L)} m</Tag>}
    </g>
    {s.loads.map(({x,f:force},i)=>{
      const u=at(x),end=y-11,start=end-ratio*force
      const index=loadX[0]!<=loadX[1]!?i:1-i
      const handle=crowded ? mid+(index-.5)*safeGap : clamp(u,86,w-86)
      const word=s.loads.length===1&&Math.min(u-left,right-u)>72 ? fmt(force)+' kN' : fmt(force)+' kN   x = '+fmt(x)+' m'
      const target=zh?`载荷 ${i+1} 向下 ${fmt(force)} kN，距 A ${fmt(x)} m`:`Load ${i+1}, ${fmt(force)} kN down at ${fmt(x)} m from A`
      const color=i?teal:warm
      return <g key={i} {...spot('point-load-'+i,target)}>
        <Label x={handle} y={y-rise} width={compact?167:204} text={word} tone={color} strong size={compact?18:20}/>
        <path d={`M${handle} ${y-rise+9}L${u} ${start}`} fill="none" stroke={color} strokeWidth={1.6} strokeDasharray="2 4"/>
        <Arrow x1={u} y1={start} x2={u} y2={end} color={color} width={4}/>
        {v.trying&&<g fill={paper} stroke={color} strokeWidth={2.2}>
          <rect x={handle-16} y={y-rise+5} width={32} height={16} rx={8}/>
          <path d={`M${handle-5} ${y-rise+10}l-3 3 3 3m10-6l3 3 -3 3`} fill="none"/>
        </g>}
        <Drag control={i?'b':'a'} cx={handle} cy={y-rise+12} label={target} r={27} fixed
          value={n=>clamp(x+(n-handle)/width*s.L,0,s.L)}/>
      </g>
    })}
    {[left,right].map((u,i)=>{
      const val=i?s.B:s.A,name=i?'B':'A',color=i?teal:blue
      const title=hidden?name:`${name}  ${fmt(val)} kN`
      return <g key={name} {...spot('support-'+name,hidden?name:(zh?'向上的支反力 ':'Upward reaction ')+title)}>
        {!hidden&&<Arrow x1={u} y1={y+10+ratio*val} x2={u} y2={y+10} color={color} width={4}/>}
        <Label x={i?w-(compact?83:125):(compact?83:125)} y={y+(compact?87:69)}
          tone={color} size={paired?17:19} text={title} width={compact?144:194} strong/>
      </g>
    })}
  </>
}

function Balance({f,v,s}:{f:Layout;v:SceneProps;s:Beam}){
  const mark=useMark(),waiting=waitingForMark(mark)
  const {left,right,width,top,w}=f, {zh}=v
  const y=top+(v.compact?74:47)
  const map=(n:number)=>left+width*n/s.total
  const share=mark?.value, explanation=s.A===s.B ? (zh?'合力在跨中，两端平分。':'The resultant is at midspan. The reactions match.')
    : s.A>s.B ? (zh?'合力靠近 A，A 承担得多。':'The resultant is closer to A. A carries more.')
    : (zh?'合力靠近 B，B 承担得多。':'The resultant is closer to B. B carries more.')
  return <g>
    <Label x={w/2} y={top+17} text={zh?'A 的支反力  /  kN':'Reaction at A  /  kN'} width={w-28} size={18} tone={waiting?ink:muted}/>
    <Guide x={left} y={y} u={right} v={y} color={faint} width={8} dash={false}/>
    {seq(11).map(i=><Guide key={i} x={map(s.total*i/10)} u={map(s.total*i/10)} y={y-6} v={y+6}
      color={muted} width={i%5?1:2} dash={false}/>)}
    {!waiting&&<>
      <Guide x={left} u={map(s.A)} y={y} v={y} color={blue} width={8} dash={false}/>
      <circle cx={map(s.A)} cy={y} r={8} fill={blue} stroke={paper} strokeWidth={2}/>
    </>}
    {[0,.5,1].map(n=><Tag key={n} x={map(s.total*n)} y={y+29} size={16} color={muted}>{fmt(s.total*n)}</Tag>)}
    {share!==undefined&&<g {...spot('your-mark',(zh?'你的预测 ':'Your estimate ')+fmt(share)+' kN')}>
      <path d={`M${map(share)} ${y-20}v39`} stroke={warm} strokeWidth={3.5} strokeDasharray="4 4"/>
      <circle cx={map(share)} cy={y} r={12} fill="none" stroke={warm} strokeWidth={2} strokeDasharray="4 4"/>
    </g>}
    <PlaceOnAxis x={left-16} y={y-26} width={width+32} height={56} zero={left} unit={width/s.total}/>
    <Label x={w/2} y={v.compact?358:282} width={w-28} text={waiting?
      (zh?'左端是铰支座，右端是滚动支座。':'The pin is at A. The roller is at B.'):explanation} id="why" size={18} tone={waiting?muted:ink}/>
  </g>
}

function Diagram({s,v,f,bending}:Sheet&{bending:boolean}){
  const {top,left,right,width,w,h}=f,{zh,compact}=v
  const y=top+(compact?(v.trying?74:94):(v.trying?53:70)),base=bending?y+(compact?(v.trying?32:42):(v.trying?21:26)):y
  const x=(pos:number)=>left+width*pos/s.L
  const other=v.counterpart?beamState(v.counterpart,0):undefined
  const unit=Math.max(...[s,other].map(q=>q?bending?q.peak:Math.max(q.A,q.B):0))||1
  const Y=(value:number)=>base-value/unit*(bending?(compact?(v.trying?74:94):(v.trying?44:60)):(compact?(v.trying?39:52):(v.trying?22:32)))
  const pts=s.corners.flatMap(q=>bending?[[x(q.x),Y(q.m)]]:[[x(q.x),Y(q.left)],[x(q.x),Y(q.right)]])
  const value=bending?s.M:s.after,X=x(s.x),label=(bending?'M':'V')+' · '+fmt(s.x)+' m'
  const reading=bending?fmt(value)+' kN·m':(s.before===s.after?'':fmt(s.before)+' → ')+fmt(value)+' kN'
  const desc=bending ? (zh?'最大弯矩在 ':'Peak at ')+peakLabel(s)+' m'+(s.M===s.peak?'':'   ·   '+fmt(s.peak)+' kN·m')
    : (zh?'同一截面，先读左侧，再读右侧。':'At each cut read the left limit, then the right.')
  return <g {...spot('section',label+' · '+reading)}>
    <Label x={w*.23} y={top+15} width={w*.41} text={label} size={18}/>
    <Label x={w*.68} y={top+15} width={w*.56} text={reading} size={19} tone={blue} strong/>
    <Guide x={left-15} u={right+15} y={base} v={base} dash={false}/>
    <path d={`M${left} ${base} L${pts.map(pt=>pt.join(',')).join(' ')} L${right} ${base}Z`} fill={blue} fillOpacity=".11"/>
    <polyline points={pts.map(a=>a.join(',')).join(' ')} fill="none" stroke={blue} strokeWidth={3.2}/>
    {bending&&<Guide x={x(s.from)} u={x(s.to)} y={Y(s.peak)} v={Y(s.peak)} color={warm} width={6} dash={false}/>}
    {s.corners.slice(1,-1).map(q=><g key={q.x}>
      <Guide x={x(q.x)} u={x(q.x)} y={f.deck+10} v={base} width={1.25} color={faint}/>
      <circle cx={x(q.x)} cy={Y(bending?q.m:q.right)} r={4.7} fill={bending&&q.m===s.peak?warm:blue}/>
    </g>)}
    <path d={`M${X} ${f.deck-14}v26M${X} ${top+27}V${base+(bending?7:compact?(v.trying?40:56):(v.trying?22:33))}`} fill="none" stroke={ink} strokeDasharray="3 4" strokeWidth={2}/>
    {!bending&&s.before!==s.after&&<circle cx={X} cy={Y(s.before)} r={6} stroke={warm} strokeWidth={2.6} fill={paper}/>}
    <circle cx={X} cy={Y(value)} r={7} fill={warm} stroke={paper} strokeWidth={2.2}/>
    <Label x={w/2} y={h-(v.trying?38:11)} width={w-12} text={desc} size={compact?16:17} id="explain" tone={muted}/>
    <Drag control="time" value={n=>scanTime*(n-left)/width} cx={X} cy={Y(value)} label={zh?'移动截面':'Move the cut'}/>
  </g>
}

function SimplySupported(v:SceneProps){
  const {p,t,zh,compact}=v,f=field(!!compact),mark=useMark()
  const issue=beamError(p,zh)[0]
  if(issue) return <Threshold w={f.w} h={f.h} label={zh?'作用点超出跨度':'Load outside span'}
    value={Math.max(p.a!,p.second?p.b!:0)} bound={p.span!} goal="below" now={issue} rule={zh?'两个支座就是梁的两端。':'Supports are the ends of this beam.'}
    adjust={zh?'减小距离，或增大跨度。':'Decrease the distance or increase the span.'}/>
  const s=beamState(p,t),mode=mark?0:['moment','peak','where'].includes(v.focus??'')?2:['before','after','cut'].includes(v.focus??'')?1:p.diagram!
  return <g data-engineering="simplebeam">
    <Girder v={v} f={f} s={s} hidden={waitingForMark(mark)}/>
    {mode===0?<Balance v={v} f={f} s={s}/>:<Diagram v={v} f={f} s={s} bending={mode===2}/>}
    {v.trying&&<g>{(zh?['支反力','剪力','弯矩']:['Reactions','Shear','Moment']).map((title,i)=>{
      const X=f.w/2+(i-1)*(compact?116:145)
      return <g key={i}>
        <Tag x={X} y={f.h-8} strong={mode===i} color={mode===i?blue:muted} size={17}>{title}</Tag>
        {mode===i&&<Guide x={X-25} u={X+25} y={f.h-2} v={f.h-2} color={blue} dash={false} width={2}/>}
        <Tap x={X} y={f.h-17} w={108} h={32} control="diagram" value={i} at="keep" label={title}/>
      </g>
    })}</g>}
  </g>
}
export const views={simplebeam:SimplySupported}
