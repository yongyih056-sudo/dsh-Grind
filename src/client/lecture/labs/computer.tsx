import type { ComponentType } from 'react'
import type { SceneProps } from './paper.js'
import { Skin,ink,paper,muted,faint,blue,teal,warm,Guide,Pin,Tag,Drag,MathLine,PlaceOnAxis,seq,useMark,waitingForMark,spot } from './paper.js'
import { bubble, stack, keys, nameAt, edges, walk, links, flight } from '../../../model/lecture/labs/computer.js'
import { digits } from '../../../model/lecture/physics/controls.js'
import { fmt,tex } from '../../../model/lecture/labs/lab-kit.js'

function Sort({p,t,compact,zh,rulers}:SceneProps){
  const mark=useMark(),hidden=waitingForMark(mark)
  const a=bubble(p,t),base=compact?292:233,w=compact?400:640,dx=(w-40)/5
  const lo=Math.min(0,...a.values,...rulers?.map(c=>c.min)??[]),hi=Math.max(0,...a.values,...rulers?.map(c=>c.max)??[])
  const unit=(base-105)/(hi-lo||1),zero=base-13+lo*unit
  const X=(slot:number)=>20+(slot-.5)*dx,Y=(value:number)=>zero-value*unit
  const placed=mark?.value??1
  const done=a.count===a.total,rest=Math.abs(t-3.2)<1e-6,active=!hidden&&!done&&!rest
  const first=a.first
  return <g>
    {active&&<g>
      <path stroke={blue} strokeWidth={2} d={`M${X(a.j+1)-18} 58v-8h${dx+36}v8`} fill="none"/>
      <Tag x={w/2} y={30} color={blue} strong>{zh?`比较第 ${a.j+1}、${a.j+2} 格`:`Compare slots ${a.j+1} and ${a.j+2}`}</Tag>
    </g>}
    {(done||rest)&&<Tag x={w/2} y={34} color={teal}>{done?(zh?'从小到大':'Ascending order'):(zh?'第 1 趟结束':'First pass complete')}</Tag>}
    <Guide x={20} y={zero} u={w-20} v={zero} dash={false}/>
    {lo<0&&<Tag x={12} y={zero+5} color={muted} size={16}>0</Tag>}
    {seq(5).map(i=><g key={i}>
      <Tag x={X(i+1)} y={base+29} color={muted}>{i+1}</Tag>
      {i>=5-a.settled&&<path d={`M${X(i+1)-15} ${base+38}h30`} stroke={teal} strokeWidth={3}/>}
    </g>)}
    {keys.map((key,i)=>{
      const j=a.order.indexOf(i),h=a.values[i]!,on=active&&(j===a.j||j===a.j+1)
      const phase=on?a.phase:0,side=j===a.j?1:-1
      const x=X(j+1+side*phase),y=Y(h)-side*18*Math.sin(Math.PI*phase)
      const color=on?blue:j>=5-a.settled?teal:muted
      return <g key={key}>
        <g {...spot(key,zh?`原第 ${i+1} 格的 ${h}，第 ${j+1} 格`:`Item ${i+1} = ${h}, slot ${j+1}`)}>
          <rect x={x-dx*.29} y={Math.min(y,zero)} width={dx*.58} height={Math.max(1,Math.abs(zero-y))} rx={3} fill={color} fillOpacity={on?.27:.12} stroke={color} strokeWidth={on?2.4:1.4}/>
          <Tag x={x} y={y+(h<0?17:-10)} size={String(h).length>4?15:20} color={on?blue:ink} strong={on}>{String(h).length>7?digits(h,3):fmt(h,2)}</Tag>
          {i===first&&<path d={`M${x} ${y+(h<0?-4:4)}l-5 ${h<0?-7:7}h10z`} fill={teal}/>}
        </g>
        <Drag cx={x} cy={Y(h)} control={key} at="start" value={(_,yy)=>(zero-yy)/unit} r={23}/>
      </g>
    })}
    {mark&&(mark.value!==undefined||mark.set)&&<rect data-mark="" x={X(placed)-dx*.42} y={52} width={dx*.84} height={base-2} rx={5}
      fill="none" stroke={warm} strokeWidth={2.5} strokeDasharray="7 5" {...spot('guess',mark.describe(placed))}/>}
    {mark?.phase==='done'&&<circle data-answer="" cx={X(a.slot)} cy={base+46} r={5} fill={blue}/>}
    <Tag x={w/2} y={base+76} size={17} color={teal}>{zh?'三角记号跟着最小的数':'The triangle follows the first minimum'}</Tag>
    <PlaceOnAxis x={20} y={41} width={w-40} height={base+21} zero={X(0)} unit={dx}/>
  </g>
}
function PickLine({w,y,n,max,control,labels,start=0}:{w:number;y:number;n:number;max:number;control:string;labels?:(v:number)=>string;start?:number}){
  const grid=(w-96)/(max-start),X=(v:number)=>48+(v-start)*grid
  return <g>
    <Guide x={48} y={y} u={w-48} v={y} color={faint} dash={false} width={3}/>
    {seq(max-start+1).map(i=><g key={i}>
      <circle cx={X(i+start)} cy={y} r={3} fill={muted}/>
      {(grid>26||i%3===0||i+start===max)&&<Tag x={X(i+start)} y={y+27} color={n===i+start?blue:muted} strong={n===i+start} size={17}>{labels?labels(i+start):i+start}</Tag>}
    </g>)}
    <Pin x={X(n)} y={y} id={control} word={control+' = '+n} outline r={7}/>
    <Drag cx={X(n)} cy={y} control={control} value={x=>(x-48)/grid+start} r={21}/>
  </g>
}
function Frames({p,t,compact,zh}:SceneProps){
  const {frames,n,level,up,base,returned,resumed}=stack(p,t)
  const w=compact?400:640,x=compact?119:211,gap=compact?34:28,bottom=compact?300:238
  const right=compact?305:470
  // 最深时保留底层和最近 6 层，正在返回的那一层始终可见。
  const skipped=Math.max(0,level-7)
  const visible=Math.min(n+1,8)
  const long=String(returned??'').length>7
  return <g>
    {seq(visible).map(row=>{
      const y=bottom-row*gap
      if(skipped&&row===1)return <Tag key="skip" x={x} y={y+5} color={muted} size={16}>{zh?`… 省略 ${skipped} 层 …`:`… ${skipped} hidden …`}</Tag>
      const i=row>0&&skipped?row+skipped-1:row,on=i===level-1,call=n-i
      if(i>=level)return <rect key={i} x={x-89} width={178} y={y-gap*.42} height={gap*.87} rx={3} stroke={faint} strokeDasharray="4 5" fill="none"/>
      const tail=on&&up?(long?'↩':returned):undefined
      return <g key={i} {...spot('call'+i,`factorial(${call}) · ${call?call+' × '+(on&&up?returned:'?'):1}`)}>
        <rect x={x-89} width={178} y={y-gap*.42} height={gap*.87} rx={3} stroke={on?blue:faint} strokeWidth={1.6} fill={on?blue:muted} fillOpacity={on?.1:.04}/>
        <Tag x={x-38} y={y+6} color={on?blue:ink} size={17} strong>f({frames[i]})</Tag>
        <Tag x={x+37} y={y+6} color={on?blue:muted} size={17}>{call?`${call} × ${tail??'?'}`:'1'}</Tag>
      </g>
    })}
    <Tag x={right} y={bottom*.35-39} color={muted} size={17}>n = {n}</Tag>
    <Tag x={right} y={bottom*.35} strong color={up?teal:blue}>{up?zh?'返回':'Return':base?zh?'碰到 0':'Base case':zh?'等返回':'Waiting'}</Tag>
    <MathLine x={right} y={bottom*.35+42} w={compact?166:240}
      math={up?tex`${resumed}!=${long&&compact?'':returned}`:base?'0!=1':tex`${frames.at(-1)}!=${frames.at(-1)}\cdot ${frames.at(-1)!-1}!`} size={compact?16:18}/>
    {up&&long&&compact&&<Tag x={right} y={bottom*.35+79} size={16}>{returned}</Tag>}
    <path d={`M${x+94} ${bottom-(Math.min(8,Math.max(1,level))-1)*gap}h20`} stroke={level?blue:faint} strokeWidth={2}/>
    <PickLine w={w} y={compact?352:276} n={n} max={18} control="input"/>
  </g>
}
function Network({p,t,compact,zh}:SceneProps){
  const a=walk(p,t),w=compact?400:640,x0=compact?55:79,dx=compact?94:103
  const xy=[[0,1],[1,0],[1,2],[2,0],[2,1],[2,2],[3,1]]
  const X=(i:number)=>x0+dx*xy[i]![0]!,Y=(i:number)=>48+xy[i]![1]!*76
  const cx=compact?200:513
  const how=a.dfs?(zh?'调用栈':'Call stack'):(zh?'队列':'Queue')
  return <g>
    {edges.map(([i,j])=>{
      const active=a.parent[i]===j||a.parent[j]===i
      return <g key={i+'-'+j} {...spot('edge'+i+j,nameAt(i)+' — '+nameAt(j),'line')}>
        <Guide x={X(i)} y={Y(i)} u={X(j)} v={Y(j)} color={active?blue:muted} dash={!active} width={active?3:1.5}/>
      </g>
    })}
    {seq(7).map(i=>{
      const order=a.order.indexOf(i),on=i===a.tail,color=order>=0?blue:a.seen.has(i)?teal:muted
      return <g key={i} {...spot('vertex'+i,order>=0?nameAt(i)+(zh?' 第 ':' #')+(order+1):nameAt(i)+(a.seen.has(i)?zh?' 等候':' Queued':zh?' 未访问':' Unvisited'))}>
        <circle cx={X(i)} cy={Y(i)} r={21} fill={on?blue:paper} stroke={color} strokeWidth={order<0?1.8:2.5}/>
        <Tag x={X(i)} y={Y(i)+7} color={on?paper:color} size={20} strong>{nameAt(i)}</Tag>
        {order>=0&&<Tag x={X(i)-22} y={Y(i)-17} size={15} color={blue}>{order+1}</Tag>}
      </g>
    })}
    <Tag x={cx} y={compact?268:76} color={teal} strong>{how}</Tag>
    <Tag x={cx} y={compact?299:114} size={compact?20:17} color={ink} id="pending" word={how+' '+a.todo.map(nameAt).join(' ')}>{a.todo.map(nameAt).join('　')||(zh?'空':'Empty')}</Tag>
    <Tag x={cx} y={compact?328:166} color={muted} size={16}>{zh?'角上的数是访问次序':'Numbers show order'}</Tag>
    <PickLine w={w} y={compact?355:274} n={a.start+1} max={7} start={1} labels={v=>nameAt(v-1)} control="root"/>
  </g>
}
export const views:Record<string,ComponentType<SceneProps>>={bubble:Sort,recursion:Frames,traversal:Network}

function Pointers({p,t,zh,compact,uid}:SceneProps){
  const a=links(p,t),w=compact?400:640,x=compact?54:94,dx=w/2-x
  const X=(i:number)=>x+(i===3?a.after+.5:i)*dx,Y=(i:number)=>i===3?(compact?256:210):(compact?104:87)
  const who='ABCX',r=compact?25:28
  const action=a.order===0?3:a.after
  const changed=a.step===1?action:a.step===2?(action===3?a.after:3):-1
  const writes=[(zh?'初始指针':'Initially'),...([action,action===3?a.after:3].map(i=>i===3?`X.next ← ${who[a.after]}.next`:`${who[a.after]}.next ← X`))]
  const root=a.step<3?writes[a.step]:zh?'沿 next 走':'Follow next'
  return <g>
    <defs><marker id={uid+'arr'} refX={7} refY={4} markerWidth={9} markerHeight={8} orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L8 4L0 8Z" fill={muted}/></marker></defs>
    <Tag x={w/2} y={30} strong color={blue}>{root}</Tag>
    {a.next.map((j,i)=>{
      if(j===-1)return null
      const h=X(i),v=Y(i),u=X(j),b=Y(j),angle=Math.atan2(b-v,u-h)
      const line=i===j?`M${h+r*.6} ${v+r*.7}c95 26 95 -95 0 ${-r*1.4}`:`M${h} ${v}L${u-(r+3)*Math.cos(angle)} ${b-(r+3)*Math.sin(angle)}`
      return <path key={i} d={line} stroke={i===changed?blue:i===j?warm:muted} strokeWidth={i===changed?3.5:2}
        fill="none" strokeDasharray={a.path.includes(i)?undefined:'4 4'} markerEnd={`url(#${uid}arr)`} {...spot('pointer'+i,`${who[i]}.next → ${who[j]}`,'line')}/>
    })}
    {seq(4).map(i=>{
      const focus=i===changed||a.visited.at(-1)===i,seen=a.visited.includes(i),color=focus?blue:seen?teal:muted
      return <g key={i} {...spot('item'+i,`${who[i]}.next = ${who[a.next[i]!]??'null'}`)}>
        <circle cx={X(i)} cy={Y(i)} r={r} fill={focus?blue:paper} stroke={color} strokeDasharray={a.path.includes(i)?undefined:'5 4'} strokeWidth={2.3}/>
        <Tag x={X(i)} y={Y(i)+7} color={focus?paper:color} size={22} strong>{who[i]}</Tag>
        {a.next[i]===-1&&<Tag x={X(i)} y={Y(i)+r+21} color={muted} size={16}>null</Tag>}
      </g>
    })}
    {(a.step>=2||a.step===0)&&<Tag x={w/2} y={compact?363:299} size={18} color={a.cycle?warm:teal}>
      {a.cycle?(zh?'X 的下一项又是 X':'X points back to itself'):a.step===0?(zh?'虚线圈还没连到 A':'Dashes · unreachable from A'):(zh?'每个节点只经过 1 次':'A single path through all nodes')}
    </Tag>}
    <Drag cx={X(3)} cy={Y(3)} control="after" at="start" value={xx=>(xx-x)/dx-.5}/>
  </g>
}
function RoundTrip({p,t,compact,zh}:SceneProps){
  const w=compact?400:640,h=compact?400:320, a=flight(p,t), y=h/2-23
  const left=compact?87:116, right=w-left,len=right-left
  const timeX=42+(w-84)*a.ms/a.end
  const received=a.ms>=a.arrival,front=a.ms>=a.delay
  const phase=!p.reply&&received?(zh?'包尾到达，整包收齐':'Last bit in · packet complete'):a.ms>=a.end?(zh?'回复收完了':'Reply complete'):received?(zh?'收到请求，正在回复':'Sending the reply')
    :front?(zh?'开头到了，末尾还没到':'First bit arrived, last bit in transit'):(zh?'开头还在路上':'First bit in transit')
  return <g>
    <Tag x={w/2} y={compact?46:25} strong>{phase}</Tag>
    <g {...spot('client',zh?'请求端':'Client')}>
      <Skin name="computer/terminal" x={left-75} y={y-21.5} w={68} h={43}>
        <rect x={left-65} y={y-17} width={48} height={33} fill={faint} stroke="var(--lab-print)"/>
        <rect x={left-64} y={y+14} width={48} height={4} fill={muted}/>
      </Skin>
      <Tag x={left-42} y={y+54} color={muted} size={17}>{zh?'电脑':'Client'}</Tag>
    </g>
    <g {...spot('server',zh?'服务器':'Server')}>
      <Skin name="computer/server" x={right+20.5} y={y-32} w={37} h={64}>
        <rect x={right+24} y={y-26} width={28} height={51} fill={faint} stroke="var(--lab-print)"/>
      </Skin>
      <Tag x={right+39} y={y+54} color={muted} size={17}>{zh?'服务器':'Server'}</Tag>
    </g>
    {(p.reply?[a.forward,a.back]:[a.forward]).map((part,i)=>{
      const color=i?teal:blue,Y=p.reply?y+(i?18:-18):y,label=i?zh?'回复':'Reply':zh?'请求':'Request'
      const X=(f:number)=>i?right-f*len:left+f*len
      return <g key={i} {...spot('travel'+i,`${label} · ${fmt(part.received*100,2)}%`,'line')}>
        <Guide x={left} y={Y} u={right} v={Y} color={muted}/>
        <Tag x={w/2} y={Y+(i?39:-28)} color={color} size={17}>{i?'← ':''}{label} {i?p.reply:p.request} B{i?'':' →'}</Tag>
        {(i===0||received)&&<>
          <Guide x={X(part.front)} y={Y} u={X(part.back)} v={Y} width={7} color={color} dash={false}/>
          <rect x={X(part.back)-4} y={Y-5} width={8} height={10} fill={color}/>
          <Pin x={X(part.front)} y={Y} id={'first'+i} word={label+(zh?'首比特':' first bit')} outline color={color}/>
        </>}
      </g>
    })}
    {!p.reply&&<Tag x={w/2} y={y+37} color={teal} size={17}>{p.distance} km  ·  {p.rate} Mb/s</Tag>}
    <Tag x={w/2} y={h-82} color={muted} size={16}>{zh?'空心点是开头，方块是末尾':'Circle · first bit     Square · last bit'}</Tag>
    <Guide x={42} y={h-53} u={w-42} v={h-53} dash={false}/>
    <Pin x={timeX} y={h-53} id="now" word={digits(a.ms,6)+' ms'} color={blue}/>
    <Tag x={42} y={h-23} size={16}>0</Tag><Tag x={w-40} y={h-23} size={16} anchor="end">{a.ms<a.end?digits(a.end,6)+' ms':''}</Tag>
    <Drag cx={timeX} cy={h-53} control="time" value={px=>(px-42)/(w-84)*a.end/2}/>
  </g>
}
views.linked=Pointers
views.roundtrip=RoundTrip
