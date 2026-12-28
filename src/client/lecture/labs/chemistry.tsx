import type { ComponentType } from 'react'
import { useRef } from 'react'
import type { SceneProps } from './paper.js'
import { Skin,blue,teal,warm,muted,ink,paper,faint,Guide,Pin,Tag,Drag,MathLine,seq,poly,spot,PlaceOnAxis,useMark,waitingForMark } from './paper.js'
import { niceTop,digits } from '../../../model/lecture/physics/controls.js'
import { balance,tally,molecule,pH,decay,decaySpan } from '../../../model/lecture/labs/chemistry.js'
import { fmt,tex,clamp } from '../../../model/lecture/labs/lab-kit.js'

function Count({p,t,compact,zh}:SceneProps){
  const v=tally(p,t),w=compact?400:640,h=compact?400:320,y0=compact?86:60,gap=compact?57:46
  const rows=Math.max(p.hydrogen!,p.oxygen!,p.water!),dense=rows>4
  const row0=y0+(4-Math.min(rows,4))*gap/2
  const x1=w*.17,x2=w*.37,mid=w*.73,step=(w-132)/11,X=(i:number)=>66+(i-1)*step
  const radius=dense?8.5:13
  const slots=(oxygen:boolean,i:number)=>{
    const j=oxygen?i:Math.floor(i/2)
    const x=dense?w*(.59+(j%3)*.16):mid
    return [x+(oxygen?0:(i%2===0?-1:1)*(dense?19:39)),row0+(dense?Math.floor(j/3):j)*gap+(oxygen?-10:10)] as const
  }
  const start=(oxygen:boolean,i:number)=>dense
    ?[w*((oxygen?.03:.275)+.11*(Math.floor(i/2)%2))+(i%2?20:0),row0-9+Math.floor(i/4)*gap*.59] as const
    :[(oxygen?x1:x2)+(i%2?15:-15),row0+Math.floor(i/2)*gap] as const
  const coef=(n:number)=>n===1?'':String(n)
  return <g>
    <MathLine x={w/2} y={27} w={w-18} math={tex`${coef(p.hydrogen!)}\mathrm{H_2}+${coef(p.oxygen!)}\mathrm{O_2}\longrightarrow ${coef(p.water!)}\mathrm{H_2O}`} size={21}/>
    <Guide x={w*.49} y={55} u={w*.49} v={y0+3*gap+30} color={faint}/>
    {seq(v.goal).map(i=><g key={i}>
      {([slots(true,i),slots(false,2*i),slots(false,2*i+1)]).map(([x,y],j)=><circle key={j} cx={x} cy={y} r={radius} fill="none" stroke={muted} strokeDasharray="4 4"/>)}
      {v.f===1&&seq(2).map(j=>i<v.o&&i*2+j<v.h&&<Guide key={j} x={slots(true,i)[0]} y={slots(true,i)[1]} u={slots(false,2*i+j)[0]} v={slots(false,i*2+j)[1]} dash={false} color={ink} width={2}/>)}
    </g>)}
    {[false,true].map(o=>seq(o?v.o:v.h).map(i=>{
      const [x0,y]=start(o,i),[u,z]=slots(o,i)
      const hasRoom=i<(o?v.goal:v.goal*2)
      // 先从靠右的一列移走氢，再从氧列的右下角起逐颗对位，经过中间留白换行。
      const moves=Math.min(v.o,v.goal)
      const f=!hasRoom?0:o?clamp((v.f-.37)/.63*moves-(moves-i-1)):clamp(v.f/.37)
      const midX=w*.504
      const x=o?x0+(midX-x0)*clamp(f*3)+(u-midX)*clamp(f*3-2):x0+(u-x0)*f
      const q=y+(z-y)*(o?clamp(f*3-1):f)
      const label=o?'O':'H',color=o?warm:blue
      return <g key={label+i} {...spot(label+i,label+' #'+(i+1)+(zh?(hasRoom?'':' · 多出来的'):(hasRoom?'':' · extra')))}>
        {i%2===0&&t<1&&<Guide x={x0} y={y} u={x0+(dense?20:30)} v={y} color={ink} dash={false} width={o?4:2}/>}
        {!hasRoom&&v.f===1&&<circle cx={x} cy={q} r={radius+3} stroke={warm} strokeWidth={2} strokeDasharray="4 3" fill="none"/>}
        {dense&&!o?<path d={`M${x} ${q-radius}l${radius} ${radius}l-${radius} ${radius}l-${radius} -${radius}Z`} fill={paper} stroke={color} strokeWidth={2}/>:
          <circle cx={x} cy={q} r={dense?radius:o?13:11.7} fill={paper} stroke={color} strokeWidth={2}/>}
        {!dense&&<Tag x={x} y={q+5} color={color} strong size={15}>{label}</Tag>}
      </g>
    }))}
    {dense&&<Tag x={w*.23} y={h-82} size={16} color={muted}>O ○　H ◇</Tag>}
    <Tag x={dense?w*.71:w/2} y={h-82} size={16} color={muted}>{zh?'水分子个数':'Number of water molecules'}</Tag>
    <Guide x={66} y={h-56} u={w-66} v={h-56} color={faint} dash={false} width={3}/>
    {seq(12).map(i=><Tag key={i} x={X(i+1)} y={h-25} size={16} color={v.goal===i+1?blue:muted}>{i+1}</Tag>)}
    <Pin x={X(v.goal)} y={h-56} outline id="waters" word={v.goal+' H₂O'}/>
    <Drag cx={X(v.goal)} cy={h-56} control="water" value={x=>(x-66)/step+1} r={21}/>
  </g>
}
function Shape({p,t,zh,compact}:SceneProps){
  const a=molecule(p,t),cx=compact?200:218,cy=compact?159:147,k=compact?121:115
  const grab=useRef(p.azimuth!)
  const main=a.centre,side=a.end
  const atom=(x:number,y:number,z:number,what:string,i:number)=>{
    const r=(what==='H'?17:23)*(1+.13*z),color=what==='H'?blue:what==='C'?ink:warm
    return <g key={i} {...spot('atom'+i,`${what} · (${fmt(x,2)}, ${fmt(y,2)}, ${fmt(z,2)})`)}>
      <circle cx={cx+k*x} cy={cy-k*y} r={r} fill={paper} stroke={color} strokeWidth={i<0?3:2}/>
      <Tag x={cx+k*x} y={cy-k*y+6} strong size={17} color={color}>{what}</Tag>
    </g>
  }
  const atoms=a.points.map(([x,y,z],i)=>({z,i,x,y})).sort((u,v)=>u.z-v.z)
  const layer=(front:boolean)=>atoms.filter(u=>(u.z>=0)===front).map(({x,y,z,i})=><g key={i}>
    <Guide x={cx} y={cy} u={cx+k*x} v={cy-k*y} dash={!front} color={front?blue:muted} width={a.kind===0?5:3}/>
    {atom(x,y,z,side,i)}
  </g>)
  const name=[zh?'直线形':'Linear',zh?'折线形':'Bent',zh?'正四面体':'Tetrahedral'][a.kind]!
  return <g>
    {layer(false)}
    {layer(true)}
    {atom(0,0,0,main,-1)}
    <Tag x={compact?200:499} y={compact?328:116} strong color={ink}>{a.formula}　{name}</Tag>
    <Tag x={compact?200:499} y={compact?366:171} size={16} color={muted}>
      {a.kind===1?(zh?'氧上有 2 对孤对电子':'Two lone pairs on O'):(zh?'中心原子没有孤对电子':'No central lone pairs')}
    </Tag>
    <g onPointerDownCapture={()=>{grab.current=p.azimuth!}}>
      <Drag cx={cx} cy={cy} control="azimuth" value={xx=>grab.current+(xx-cx)*1.5} r={k+19}/>
    </g>
  </g>
}
function Equilibrium({p,t,compact,zh,rulers,counterpart}:SceneProps){
  const f=balance(p,t),mark=useMark(),hidden=waitingForMark(mark)
  const peak=niceTop(Math.max(2.5,1+(rulers?.find(c=>c.key==='add')?.max??p.add!),1+(counterpart?.add??0)))
  const end=1+10*Math.max(f.tau,counterpart?balance(counterpart,0).tau:0)
  const w=compact?400:640,base=compact?301:231,unit=(base-54)/peak,left=54,right=w-43
  const zero=left+(right-left)*.25,X=(v:number)=>v<=1?left+(zero-left)*v:zero+(right-zero)*(v-1)/(end-1)
  const Y=(v:number)=>base-unit*v,now=X(t),mine=mark?.value??.5
  return <g>
    <Tag x={left} y={24} color={muted} size={16}>mol/L</Tag>
    <Tag x={w*.55} y={24} color={blue} strong>A</Tag>
    <Tag x={w*.71} y={24} color={teal} strong>B</Tag>
    <Guide x={left} y={base} u={right+10} v={base} color={muted} dash={false}/>
    <Guide x={left} y={42} u={left} v={base} color={muted} dash={false}/>
    {seq(6).map(i=>Number((peak*i/5).toFixed(2))).map(v=><g key={v}>
      <Tag x={left-10} y={Y(v)+6} size={16} anchor="end">{v}</Tag>
      {!!v&&<Guide x={left} y={Y(v)} u={right} v={Y(v)} color={faint}/>}
    </g>)}
    <Guide x={zero} y={44} u={zero} v={base} color={mark?warm:muted}/>
    <Tag x={left} y={base+25} size={16}>0</Tag>
    <Tag x={zero} y={base+25} size={16} color={warm}>{zh?'1 s 加 A':'Add A at 1 s'}</Tag>
    <Tag x={right} y={base+25} size={16} anchor="end">{fmt(end,2)} s</Tag>
    {(['a','b'] as const).map((q,i)=>{
      const row=i?f.b0:1-f.b0,color=i?teal:blue,span=Math.max(0,t-1)
      return <g key={q} {...spot(q,q.toUpperCase()+' = '+fmt(f[q])+' mol/L','line')}>
        <path d={`M${left} ${Y(row)}H${hidden?zero:Math.min(now,zero)}`} stroke={color} strokeWidth={3} strokeDasharray={i?'8 3':undefined}/>
        {!hidden&&t>=1&&<>
          {!i&&<Guide x={zero} y={Y(row)} u={zero} v={Y(row+p.add!)} width={3} color={blue} dash={false}/>}
          <polyline points={poly(160,r=>[X(1+span*r),Y(balance(p,1+span*r)[q])])} stroke={color} strokeWidth={2.8} fill="none" strokeDasharray={i?'7 3':undefined}/>
        </>}
        {!hidden&&(i?<circle cx={now} cy={Y(f.b)} r={5} fill={teal}/>:<rect x={now-4} y={Y(f.a)-4} width={8} height={8} fill={blue}/>)}
      </g>
    })}
    <Tag x={w/2} y={base+64} size={16} color={muted}>{zh?'实线 A，虚线 B · 1 s 前后横轴比例不同':'Solid A · dashed B · scale changes at 1 s'}</Tag>
    {mark&&(mark.set||mark.value!==undefined)&&<g data-mark="">
      <Pin x={zero} y={Y(mine)} id="guess" word={mark.describe(mine)} outline color={warm} r={9}/>
      <Guide x={zero-40} y={Y(mine)} u={zero+40} v={Y(mine)} color={warm} width={2}/>
    </g>}
    {mark?.phase==='done'&&<circle data-answer="" cx={zero} cy={Y(f.b)} r={4} fill={teal}/>}
    <PlaceOnAxis x={left} y={40} width={right-left} height={base-20} zero={base} unit={-unit} vertical/>
    <Drag cx={zero} cy={Y(1-f.b0+p.add!)} control="add" value={(_,y)=>(base-y)/unit-1+f.b0} r={22}/>
  </g>
}
export const views:Record<string,ComponentType<SceneProps>>={balancing:Count,vsepr:Shape,equilibrium:Equilibrium}

function Titration({p,t,compact,zh}:SceneProps){
  const v=pH(p,t),w=compact?400:640,base=compact?293:244,y0=compact?52:41
  const ax=compact?158:242,right=w-27,X=(s:number)=>ax+(right-ax)*s/6,Y=(z:number)=>base-(base-y0)*z/14
  // 强酸强碱在当量点附近变化很陡。按给定条件，额外在两边按十进制缩小取样间隔。
  const ts=[...seq(141).map(i=>i*t/140),v.tEq,...seq(10).flatMap(i=>[v.tEq-10**-i,v.tEq+10**-i])]
    .filter(s=>s>=0&&s<=t).sort((a,b)=>a-b)
  const tx=compact?9:32,ty=compact?71:39,sw=compact?105:124,sh=sw*431/248
  const pipette=tx+sw*86/248,tubeBottom=ty+sh*.59
  const beaker=ty+sh*404/431,liquid=sh*(.065+.19*(p.initial!+v.dose)/(p.initial!+p.maxVolume!))
  return <g>
    <g {...spot('apparatus',zh?`滴定管 · 已加 ${fmt(v.dose)} mL`:`Burette · ${fmt(v.dose)} mL`)}>
      <Skin name="chemistry/stand" x={tx} y={ty} w={sw} h={sh}>
        <path d={`M${tx+sw*21/248} ${ty+3}v${sh*404/431}m0 ${-sh*336/431}h${sw*65/248}`} stroke="var(--lab-print)" fill="none" strokeWidth={4}/>
        <rect x={tx+3} y={ty+sh*404/431} width={sw-6} height={sh*.045} rx={2} fill={teal}/>
      </Skin>
      <path d={`M${pipette-6} ${ty-6}v${sh*.5}l6 7v${sh*.07}m0 ${-sh*.07}l6 -7v${-sh*.5}`} fill={paper} stroke="var(--lab-print)" strokeWidth={2}/>
      <rect x={pipette-4.5} y={ty-4+sh*.47*t/6} width={9} height={sh*.47*(1-t/6)} fill={blue} opacity={.4}/>
      <path d={`M${pipette-10} ${tubeBottom-14}h20`} stroke={ink} strokeWidth={3}/>
      <rect x={pipette-22} y={beaker-liquid} width={44} height={liquid} fill={teal} fillOpacity={.23}/>
      <path d={`M${pipette-23} ${beaker-sh*.3}v${sh*.3}h46v${-sh*.3}`} stroke="var(--lab-print)" strokeWidth={2} fill="none"/>
      <path d={`M${pipette-18} ${beaker-sh*.27}v${sh*.15}m0 5v3`} stroke="#fff" strokeWidth={2.4} strokeLinecap="round" opacity=".88"/>
      <path d={`M${pipette-26} ${beaker-sh*.3}h52`} stroke="var(--lab-print)" strokeWidth={2} strokeLinecap="round"/>
    </g>
    <path d={`M${ax} ${y0-11}V${base}H${right+8}`} fill="none" stroke={muted} strokeWidth={1.6}/>
    <Tag x={ax-14} y={24} size={17}>pH</Tag>
    {[0,7,14].map(n=><Tag key={n} x={ax-9} y={Y(n)+5} size={16} anchor="end" color={muted}>{n}</Tag>)}
    <Guide x={ax} y={Y(7)} u={right} v={Y(7)} color={faint}/>
    {seq(3).map(i=><Tag key={i} x={X(i*3)} y={base+26} size={16} color={muted}>{digits(p.maxVolume!*i/2,4)}</Tag>)}
    {v.tEq<=6&&<Guide x={X(v.tEq)} y={base} u={X(v.tEq)} v={Y(7)} color={warm}/>}
    <polyline fill="none" stroke={blue} strokeWidth={2.8} points={ts.map(s=>[X(s),Y(pH(p,s).ph)].join(',')).join(' ')} {...spot('curve',`${fmt(v.dose)} mL · pH ${fmt(v.ph)}`,'line')}/>
    <Pin x={X(t)} y={Y(v.ph)} id="probe" word={'pH '+fmt(v.ph)}/>
    <Tag x={(right+ax)/2} y={base+57} size={17}>{zh?'加入的碱':'Base added'} / mL</Tag>
    {v.tEq>6&&<Tag x={compact?65:126} y={base+26} color={warm} size={15}>{zh?'未到当量点':'Below equivalence'}</Tag>}
    <Drag cx={X(t)} cy={Y(v.ph)} control="time" value={x=>6*(x-ax)/(right-ax)}/>
  </g>
}

function Decay({p,t,compact,zh,counterpart}:SceneProps){
  const v=decay(p,t),mark=useMark(),hidden=waitingForMark(mark)
  const peak=Math.max(p.initial!,counterpart?.initial??0),end=Math.max(decaySpan(p),counterpart?decaySpan(counterpart):0)
  const w=compact?400:640,left=80,right=w-40,base=compact?307:245,unit=(base-64)/peak
  const X=(s:number)=>left+s*(right-left)/end,Y=(a:number)=>base-a*unit,x=X(2*p.half!),mine=mark?.value??0
  return <g>
    <Tag x={left} y={26} color={muted} size={17}>A / mol/L</Tag>
    <path d={`M${left} 45V${base}H${right+11}`} fill="none" stroke={muted} strokeWidth={1.5}/>
    {seq(5).map(i=><g key={i}>
      <Tag x={left-10} y={Y(i*peak/4)+6} anchor="end" color={muted} size={15}>{digits(i*peak/4,3)}</Tag>
      <Guide x={left} y={Y(i*peak/4)} u={right} v={Y(i*peak/4)} color={faint}/>
    </g>)}
    {seq(5).map(i=>i*end/4).map(s=><Tag key={s} x={X(s)} y={base+24} color={muted} size={16}>{digits(s,3)}</Tag>)}
    <Tag x={w/2} y={base+57} size={17}>{zh?'时间':'Time'} / s</Tag>
    <Guide x={x} y={49} u={x} v={base} color={warm}/>
    {!hidden&&<>
      <polyline points={poly(160,f=>[X(t*f),Y(decay(p,t*f).left)])} stroke={blue} strokeWidth={3} fill="none" {...spot('curve','A = '+digits(v.left,5)+' mol/L','line')}/>
      {seq(Math.min(4,Math.floor(t/p.half!))).map(i=><rect key={i} x={X(p.half!*(i+1))-4} y={Y(p.initial!/2**(i+1))-4} width={8} height={8} fill={teal}/>)}
    </>}
    <Pin x={X(t)} y={Y(v.left)} id="current" word={fmt(t)+' s · '+digits(v.left,5)+' mol/L'}/>
    {mark&&(mark.set||mark.value!==undefined)&&<g data-mark="">
      <Pin x={x} y={Y(mine)} id="proposal" word={mark.describe(mine)} outline r={8} color={warm}/>
      <Guide x={x-28} y={Y(mine)} u={x+26} v={Y(mine)} color={warm} width={2.5}/>
    </g>}
    {mark?.phase==='done'&&<circle data-answer="" cx={X(t)} cy={Y(v.left)} r={4} fill={blue}/>}
    <PlaceOnAxis x={left} y={43} width={right-left+12} height={base-34} zero={base} unit={-unit} vertical/>
    <Drag cx={X(t)} cy={Y(v.left)} control="time" value={u=>end*(u-left)/(right-left)}/>
  </g>
}
views.titration=Titration
views.firstorder=Decay
