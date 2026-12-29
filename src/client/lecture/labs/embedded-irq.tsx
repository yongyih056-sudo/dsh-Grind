import {irq,irqFrame,irqScale,irqStatus} from '../../../model/lecture/labs/embedded-irq.js'
import {Arrow,Drag,Guide,Pin,PlaceOnAxis,Tag,useMark,waitingForMark,seq,spot,ink,muted,blue,teal,warm,faint,type SceneProps} from './paper.js'
import {Label,Tap} from './step-paper.js'
import {space} from './plot-paper.js'

type State=ReturnType<typeof irq>
type Scale={X:(t:number)=>number;dx:number;n:number}

function eventLines(a:State,zh:boolean,hide:boolean){
  const request=zh?`第 ${a.request} 拍末请求`:`Request at end of ${a.request}`
  const boundary=zh?`第 ${a.boundary} 拍末指令结束`:`Instruction ends at ${a.boundary}`
  if(hide)return [zh?'每格一拍，右边线是拍末':'The right edge of each cell ends the tick',zh?'在上方拍号上做标记':'Mark a number in the tick row']
  if(a.accept===null)return [zh?'还缺能响应的指令边界':'Missing instruction boundary',
    zh?`补出第 ${a.ready} 拍末或之后的首个边界`:`Set the first boundary at or after ${a.ready}`]
  if(!a.accepted)return [request+' · '+boundary,
    a.masked?zh?`屏蔽到第 ${a.unmask} 拍末，挂起请求会保留`:`Masked until the end of ${a.unmask}. Requests persist.`:
      a.pending&&a.time>=a.boundary?zh?`继续等到第 ${a.accept} 拍末的指令边界`:`Waiting for the boundary at the end of ${a.accept}`:
      a.pending?zh?'请求已到，等待指令结束':'Wait for this instruction to finish':
        zh?'CPU 在指令边界检查请求':'The CPU samples requests at boundaries']
  const entry=zh?`${a.request} 拍末请求 · ${a.accept} 拍末响应`:`Request at end of ${a.request} · Accept at end of ${a.accept}`
  if(a.returned)return [zh?`处理占 ${a.service} 拍 · 第 ${a.back} 拍末返回`:`ISR for ${a.service} ${a.service===1?'tick':'ticks'} · Return at end of ${a.back}`,
    zh?`第 ${a.resume} 拍执行主程序下一条指令`:`Tick ${a.resume} starts the next main instruction`]
  return [entry,zh?`第 ${a.first} 拍开始执行处理程序`:`The handler starts in tick ${a.first}`]
}

// 请求、屏蔽、两条执行轨共用格子的右边界。未走到的时刻只给条件。
function Tracks({axis,a,zh,hide,y1,y2,shade}:{axis:Scale;a:State;zh:boolean;hide:boolean;y1:number;y2:number;shade:string}){
  const {X,n}=axis,x=X(a.request),gate=X(a.unmask),lo=X(0),right=X(n)
  const arrived=!hide&&a.arrived,up=X(Math.min(a.time,a.accept??a.end))
  const unknown=zh?'等待请求':'Await request',pending=zh?'挂起':'Pending'
  const request=zh?`第 ${a.request} 拍末请求`:`Request at end of tick ${a.request}`
  const mask=a.unmask?zh?`第 ${a.unmask} 拍末解除屏蔽`:`Unmask at end of tick ${a.unmask}`:zh?'一直未屏蔽':'Never masked'
  const v=(px:number)=>(px-lo)/axis.dx
  return <g>
    <g {...spot('pending',!arrived?unknown:a.pending?pending:zh?'已响应':'Accepted')}>
      <Guide x={lo} y={y1+10} u={right} v={y1+10} dash={false} color={faint}/>
      {arrived&&<path d={`M${x} ${y1+10}v-24H${up}v24Z`} fill={warm} opacity=".13"/>}
      {arrived&&<path d={`M${x} ${y1+10}v-24H${up}${a.accepted?'v24':''}`} stroke={warm} strokeWidth={2.8} fill="none"/>}
      {arrived&&up-x>(zh?53:74)&&<Label x={(x+up)/2} y={y1+4} width={up-x-10} text={pending} size={16} tone={warm}/>}
    </g>
    <Pin x={x} y={y1+10} id="request" word={request} color={warm} r={6.5} outline={!arrived}/>
    <g {...spot('mask',mask)}>
      <Guide x={lo} y={y2} u={right} v={y2} dash={false} color={faint}/>
      {a.unmask>0&&<g>
        <rect x={lo} y={y2-13} width={gate-lo} height={26} fill={`url(#${shade})`}/>
        <path d={`M${lo} ${y2-12}H${gate}v24H${lo}`} fill="none" stroke={muted} strokeWidth={1.7}/>
        {gate-lo>106&&<Label x={(lo+gate)/2} y={y2+5.5} width={gate-lo-10} size={16}
          text={zh?`第 ${a.unmask} 拍末解除`:`Until end of ${a.unmask}`}/>}
      </g>}
      {right-gate>92&&<Tag x={gate+17} y={y2+6} anchor="start" color={teal} size={16}>{zh?'未屏蔽':'Open'}</Tag>}
    </g>
    <Pin x={gate} y={y2} id="unmask" word={mask} color={teal} r={6.5} outline={a.unmask>0&&(a.masked||hide)}/>
    {!hide&&<>
      <Drag cx={x} cy={y1+10} r={18} control="request" at="end" fixed value={v} label={zh?'请求拍末':'Request tick end'}/>
      <Drag cx={gate} cy={y2} r={18} control="unmask" at="end" fixed value={v} label={zh?'解除屏蔽':'Unmask'}/>
    </>}
  </g>
}

function Cpu({axis,a,main,isr,zh,hide}:{axis:Scale;a:State;main:number;isr:number;zh:boolean;hide:boolean}){
  const {X,n,dx}=axis,d=14,now=hide?0:a.time
  const ends=a.ready>a.boundary&&a.next>a.boundary?[a.boundary,a.next]:[a.boundary]
  const label=zh?`当前指令到第 ${a.boundary} 拍末`:`Current instruction through tick ${a.boundary}`
  const bars=(start:number,until:number,y:number,c:string)=>{
    const x=X(start),width=X(Math.min(now,until))-x
    const last=Math.ceil(Math.min(now,until)),count=last-start
    const dense=dx<24&&last>=10&&count>1
    return width>0&&<g>
      <rect x={x} y={y-d} width={width} height={2*d} fill={c} opacity=".18"/>
      <path d={`M${x} ${y-d}h${width}M${x} ${y+d}h${width}`} stroke={c} strokeWidth={2.3}/>
      {dense?<g>
        {seq(count-1).map(i=><path key={i} d={`M${X(start+i+1)} ${y-d}v4m0 20v4`} stroke={c} strokeWidth={1.5}/>)}
        <Tag x={X((start+last)/2)} y={y+5} color={c} size={count===2?14:16} strong>{start+1}–{last}</Tag>
      </g>:seq(count).map(i=><Tag key={i} x={X(start+i+.5)} y={y+5} color={c} size={16} strong>{start+i+1}</Tag>)}
    </g>
  }
  return <g>
    {[main,isr].map(y=><Guide key={y} x={X(0)} y={y} u={X(n)} v={y} color={faint} dash={false}/>)}
    <g {...spot('main',label)}>
      <rect x={X(0)} y={main-d} width={a.boundary*dx} height={2*d} fill="none" stroke={blue} strokeWidth={1.8} strokeDasharray="4 4"/>
      {hide&&dx*a.boundary>(zh?70:99)&&<Label x={X(a.boundary/2)} y={main+5} width={a.boundary*dx-8} text={zh?'当前指令':'Instruction'} size={16} tone={blue}/>}
      {bars(0,a.accept??a.end,main,blue)}
      {ends.map(k=><path key={k} d={`M${X(k)} ${main-d-6}v${2*d+6}`} stroke={blue} strokeWidth={2.5} fill="none"/>)}
    </g>
    <Pin x={X(a.boundary)} y={main-d} id="boundary" word={label} color={blue} r={5.5}/>
    {!hide&&<Drag cx={X(a.boundary)} cy={main-d} r={18} control="boundary" at="end" fixed
      value={x=>(x-X(0))/dx} label={zh?'当前指令末':'End of instruction'}/>}
    {!hide&&a.accepted&&<g {...spot('accept',zh?`第 ${a.accept} 拍末响应`:`Accept at end of tick ${a.accept}`)}>
      <Arrow x1={X(a.accept!)} y1={main+d} x2={X(a.accept!)} y2={isr-d} color={teal} width={3.3}/>
      <g {...spot('first',zh?`第 ${a.first} 拍开始执行处理程序`:`ISR from tick ${a.first}`)}>
        {bars(a.accept!,a.back??a.first!,isr,teal)}
        {a.started&&!a.service&&<Tag x={X(a.first!)+4} y={isr+4} anchor="start" color={muted} size={19}>…</Tag>}
      </g>
    </g>}
    {!hide&&a.returned&&<g {...spot('return',zh?`第 ${a.back} 拍末返回`:`Return at end of tick ${a.back}`)}>
      <Arrow x1={X(a.back!)} y1={isr-d} x2={X(a.back!)} y2={main+d} color={blue} width={3.3}/>
      <g {...spot('resume',zh?`主程序从第 ${a.resume} 拍继续`:`Main resumes in tick ${a.resume}`)}>
        {bars(a.back!,a.resume!,main,blue)}
      </g>
    </g>}
  </g>
}
export function Irq({p,t,zh,uid,compact,pairHeight,counterpart}:SceneProps){
  const a=irq(p,t),mark=useMark(),hide=waitingForMark(mark)
  const {w,h:base}=space(compact),h=pairHeight??base
  const n=mark?irqScale(p).max:Math.max(10,a.end,counterpart?irq(counterpart,0).end:0)
  const l=zh?65:82,dx=(w-l-17)/n,X=(k:number)=>l+dx*k,axis={X,n,dx}
  const row=(h-118)/5,y=50,y1=y+row-.5*9,y2=y+2*row+3,main=y+3.22*row,isr=y+4.55*row,timeY=h-62
  const tick=zh?'拍号':'Tick',service=a.service?zh?`处理 ${a.service} 拍`:`ISR ${a.service} ${a.service===1?'tick':'ticks'}`:
    zh?'处理时长？':'ISR length?'
  const [line,why]=eventLines(a,zh,hide)
  const shade=uid+'masked',cursor=X(a.time)
  return <g>
    <defs>
      <pattern id={shade} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <path d="M 1 0V7" stroke={muted} opacity=".52" strokeWidth={1.7}/>
      </pattern>
    </defs>
    <Label x={w*.155} y={21} width={w*.30} text={hide?zh?'单中断源':'One IRQ':irqFrame(a,zh)} id="clock" strong size={18}/>
    <Label x={w*.515} y={21} width={w*.41} text={hide?zh?'无嵌套':'No nesting':irqStatus(a,zh)}
      size={18} strong tone={!hide&&a.pending?warm:!hide&&a.accepted?teal:ink} id="cpu"/>
    <Label x={w*.864} y={21} width={w*.243} text={service} size={17} tone={blue} id="service"/>
    {!mark&&<>
      <Guide x={w*.82} y={29} u={w*.91} v={29} color={blue} dash={false} width={2}/>
      <Tap x={w*.864} y={16} w={w*.24} h={31} control="service" value={a.service?0:3}
        label={a.service?zh?'清除处理时长':'Clear ISR length':zh?'处理共 3 拍':'Set ISR to 3 ticks'}/>
    </>}
    {[tick,zh?'请求':'Request',zh?'屏蔽':'Mask',zh?'主程序':'Main',zh?'处理':'ISR'].map((s,i)=>
      <Tag key={s} x={l-15} y={[y+5,y1+5,y2+5,main+5,isr+5][i]!} anchor="end" size={16}
        strong={i>=3} color={[ink,warm,ink,blue,teal][i]!}>{s}</Tag>)}
    {seq(n+1).map(k=><g key={k}>
      <Guide x={X(k)} y={y+13} u={X(k)} v={timeY-10} color={faint} dash={false} width={1}/>
      {k>0&&<>
        {!hide&&k===a.tick&&<rect x={X(k-1)+1} y={y-13} width={dx-2} height={25} rx={5} fill={blue} opacity=".16"/>}
        <Tag x={X(k-.5)} y={y+6} color={!hide&&k===a.tick?blue:ink} size={dx<23?15:17} strong={!hide&&k===a.tick}>{k}</Tag>
        {!mark&&k<=a.end&&<Tap x={X(k-.5)} y={y} w={dx} h={30} label={zh?`第 ${k} 拍内`:`Inside tick ${k}`}
          control="time" value={k-.5}/>}
      </>}
    </g>)}
    {!mark&&<Guide x={cursor} y={y+14} u={cursor} v={timeY} color={muted} width={1.5}/>}
    <Tracks axis={axis} a={a} zh={zh} hide={hide} y1={y1} y2={y2} shade={shade}/>
    <Cpu axis={axis} a={a} zh={zh} hide={hide} main={main} isr={isr}/>
    {mark?<g>
      {mark.value!==undefined&&<circle cx={X(mark.value-.5)} cy={y} r={14} stroke={warm} strokeDasharray="4 4"
        strokeWidth={2.5} fill="none" data-mark="" {...spot('guess',mark.describe(mark.value))}/>}
      {!hide&&a.first!==null&&<path d={`M${X(a.first-.5)} ${y+14}l-7 8h14Z`} fill={teal} data-answer=""/>}
      <PlaceOnAxis x={l} y={y-17} width={n*dx} height={44} zero={X(-.5)} unit={dx}/>
    </g>:<g>
      <Guide x={X(0)} y={timeY} u={X(a.end)} v={timeY} dash={false} color={faint} width={2}/>
      <Pin x={cursor} y={timeY} id="time" word={irqFrame(a,zh)} color={ink} r={6.3}/>
      <Drag cx={cursor} cy={timeY} r={17} control="time" fixed value={x=>Math.round((x-l)/dx*2)/2}/>
    </g>}
    <Label x={w/2} y={h-33} width={w-18} size={18} text={line!} tone={ink} id="events"/>
    <Label x={w/2} y={h-7} width={w-18} size={19} strong text={why!} tone={!hide&&a.accepted?teal:blue} id="reason"/>
  </g>
}
