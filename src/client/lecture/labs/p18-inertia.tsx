import {radiusTurn,rolling,bodyName} from '../../../model/lecture/labs/rigid-body.js'
import {Ball} from '../physics/mechanics-art.js'
import {Arrow,Drag,Guide,PlaceOnAxis,spot,seq,poly,useMark,waitingForMark,
  blue,teal,warm,ink,muted,faint,paper,amber,type SceneProps} from './paper.js'
import {space} from './plot-paper.js'
import {Txt,Hatch,Trace,Dot,num,signed,print,turn} from './p18-ink.js'

// 保持共同的外半径与接触点。辐条在各自的 s/r 位置，序号对应猜测的竖轴。
function Wheel({i,theta}:{i:number;theta:number}){
  return <g>
    {i===0?<Ball x={0} y={0} r={19}/>:i===1?<g>
      <circle r={18} fill={paper} stroke={print} strokeWidth={2}/>
      <circle r={17} fill={teal} fillOpacity={.44}/>
      <path d="M-16 4 Q0 19 17 -4 A17 17 0 0 1 -16 4" fill={teal} opacity={.64}/>
      <path d="M-12 -5Q-10 -11 -4 -13" stroke={paper} fill="none" strokeWidth={3}/>
    </g>:<g>
      <circle r={15.8} fill={paper} stroke={warm} strokeWidth={6.4}/>
      <circle r={18.5} fill="none" stroke={print} strokeWidth={1.1}/>
    </g>}
    <g transform={'rotate('+theta*360/turn+')'}>
      <path d="M0 0V-15" stroke={ink} strokeWidth={2}/>
      <circle cy={-15} r={3.5} fill={paper} stroke={ink} strokeWidth={1.5}/>
    </g>
    <circle r={2.4} fill={ink}/>
  </g>
}
export function Race({p,t,zh,compact,uid,counterpart}:SceneProps){
  const {w,h}=space(compact),mark=useMark(),wait=waitingForMark(mark)
  const lanes=rolling(p,wait?0:t),l=compact?126:178,gap=compact?108:85
  const start=compact?83:68,Y=(i:number)=>start+gap*i
  const scale=(w-l-33)/Math.max(p.length!,counterpart?.length??0)
  const finish=l+scale*p.length!,pattern=uid+'-spin'
  const distanceOf=(v:number)=>p.length!<.001?num(1e6*v)+' µm':num(v)+' m'
  const timeOf=(v:number)=>lanes[2]!.end<.1?num(1000*v)+' ms':num(v)+' s'
  const header=wait?(zh?'点选你认为最快的一行':'Pick the fastest lane'):
    (zh?'沿坡展开 ':'Ramp ')+distanceOf(p.length!)
  const angle=p.angle!*Math.PI/180
  const winner=lanes.reduce((s,v)=>s.end<v.end?s:v)
  const clock=wait?distanceOf(p.length!):'t = '+timeOf(t)
  return <g role="group" aria-label={header+' · '+clock}>
    <Hatch id={pattern} step={5}/>
    <path d={`M10 30H49l${-30*Math.cos(angle)} ${-30*Math.sin(angle)}Z`} stroke={muted} strokeWidth={1.6} fill={faint}/>
    <Txt x={81} y={25} w={54} text={num(p.angle!)+'°'} size={16}/>
    <Txt x={compact?wait?204:174:315} y={25} w={compact?wait?182:133:330} text={header} bold/>
    <Txt x={w-10} y={25} w={compact?wait?90:143:150} text={clock} align="end" c={blue} bold id="raceClock"/>
    {lanes.map((v,i)=>{
      const y=Y(i),x=l+scale*v.s,name=bodyName(i,zh)
      const picked=mark?.value===i+1
      const shown=!wait&&v.arrived&&v.i===winner.i
      const distance=distanceOf(v.s),split=v.loss?v.k/(v.k+v.spin):0
      const splitText=split?num(100*split,3)+'%  /  '+num((1-split)*100,3)+'%':'—'
      const bar=compact?90:132,yy=y+41
      const offset=finish-l>170?l+9:finish+28
      const room=finish-l>170?finish-l-36:w-offset-4
      return <g key={name}>
        {mark&&picked&&<rect data-mark="" x={4} y={y-32} width={w-8} height={gap-5} rx={8}
          fill={warm} fillOpacity={.05} stroke={warm} strokeDasharray="6 5" strokeWidth={2}
          {...spot('guess',mark.describe(i+1))}/>}
        <Txt x={(l-18)/2} y={y-5} w={l-28} text={i+1+'  '+name} size={19} bold/>
        <Txt x={(l-18)/2} y={y+17} w={l-29} text={num(v.mass)+' kg'} c={muted}/>
        <Guide x={finish} y={y-27} u={finish} v={y+21} dash color={ink} width={1.7}/>
        <path d={`M${l-20} ${y+19}H${finish+20}`} stroke={muted} fill="none" strokeWidth={1.6}/>
        {seq(11).map(j=><path key={j} d={`M${l+(finish-l)*j/10} ${y+19}v${j%5?4:8}`} stroke={muted}/>)}
        {!wait&&<path d={`M${l} ${y+19}H${x}`} stroke={blue} strokeWidth={3.2}/>}
        <g transform={`translate(${x} ${y})`} {...spot(name,wait?name:name+' '+distance)}>
          <Wheel i={i} theta={v.angle}/>
        </g>
        {shown&&<path data-answer="" d={`M${finish+21} ${y-26}l7 7-7 7-7-7Z`} fill={blue}/>}
        {!wait&&<g>
          <Drag cx={x} cy={y} label={name} control="time" value={u=>v.end*Math.sqrt(Math.max(0,(u-l)/(finish-l)))}/>
          <Txt x={(l-18)/2} y={yy+4} w={l-21} text={distance} c={blue} bold/>
          <g {...spot('split'+i,(zh?'平动、转动 ':'Translation, rotation ')+num(v.k)+' J / '+num(v.spin)+' J')}>
            <rect x={l-10} y={yy-7} width={bar} height={10} fill={faint}/>
            {split>0&&<g>
              <rect x={l-10} y={yy-7} width={bar*split} height={10} fill={blue}/>
              <rect x={l-10+bar*split} y={yy-7} width={bar*(1-split)} height={10} fill={`url(#${pattern})`}/>
            </g>}
          </g>
          <Txt x={(w+l+bar-10)/2} y={yy+4} w={w-l-bar-4} text={splitText} size={17} bold/>
          {v.arrived&&<g>
            {shown&&<path d={`M${offset-5} ${y+3}l4-9h${Math.min(room,compact?124:165)}l-4 8Z`} fill={amber}/>}
            <Txt x={offset} y={y+4} w={room}
              text={(shown?(zh?'最先  ':'First  '):zh?'到达  ':'Finish  ')+timeOf(v.end)} id={'finishTime'+i} align="start" bold c={shown?blue:ink}/>
          </g>}
        </g>}
      </g>
    })}
    {!wait&&<g>
      <Txt x={w*.20} y={h-12} w={w*.36} text={zh?'动能分配':'Kinetic shares'} c={muted}/>
      {[blue,`url(#${pattern})`].map((c,i)=>{
        const x=w*(.41+.32*i)
        return <g key={i}>
          <rect x={x} y={h-23} height={10} width={18} fill={c}/>
          <Txt x={x+25} y={h-12} w={w*.27-24} align="start" text={i?zh?'转动':'Rotation':zh?'平动':'Translation'} size={16}/>
        </g>
      })}
    </g>}
    <PlaceOnAxis x={2} y={start-gap/2} width={w-4} height={gap*3} vertical zero={Y(-1)} unit={gap}/>
  </g>
}

// 惯量 × 角速度对应矩形面积。起点虚线与当前实线用相同的两把尺。
export function SpinWork({p,t,zh,compact,uid,counterpart}:SceneProps){
  const {w}=space(compact),a=radiusTurn(p,t),init=radiusTurn(p,0)
  const setups=counterpart?[p,counterpart]:[p]
  const ends=setups.flatMap(q=>[radiusTurn(q,0),radiusTurn(q,q.span!)])
  const Imax=Math.max(...ends.map(v=>v.I)),Wmax=Math.max(...ends.map(v=>Math.abs(v.w)))||1
  const Kmax=Math.max(...ends.map(v=>v.start),...ends.map(v=>v.K))||1
  const cx=compact?94:146,cy=compact?130:146
  const R=compact?67:104,scale=R/Math.max(...ends.map(v=>v.r))
  const r=a.r*scale,weight=Math.min(14,.66*r),ux=Math.cos(a.angle),uy=-Math.sin(a.angle)
  const l=compact?224:358,right=w-23,base=compact?179:144,top=compact?69:46
  const width=(v:number)=>(right-l)*v/Imax,height=(v:number)=>(base-top)*Math.abs(v)/Wmax
  const x=l+width(a.I),y=base-height(a.w),pattern=uid+'-spin-work'
  const txtI='I = '+num(a.I)+' kg·m²',txtW='ω = '+num(a.w)+' rad/s'
  const delta=(zh?'动能变化  ':'ΔK  ')+signed(a.change)+' J'
  const kx=compact?12:l,kw=w-kx-14,ky=compact?282:238
  // 留下最近一小段实际轨迹。角速度很大时缩短取样时间，避免连线穿轴。
  let lo=0,hi=t
  if(Math.abs(a.angle)>3.8){
    for(let i=0;i<40;i++){
      const time=(lo+hi)/2
      if(Math.abs(a.angle-radiusTurn(p,time).angle)>3.8)lo=time
      else hi=time
    }
  }
  return <g role="group" aria-label={[txtI,txtW,'L = '+num(a.L),delta].join(' · ')}>
    <Hatch id={pattern}/>
    <Txt x={cx} y={24} w={cx*2-6} text={(zh?'半径 ':'Radius ')+num(a.r)+' m'} id="state0" bold/>
    <Txt x={(l+right)/2} y={24} w={w-l+15} text={'L = '+num(a.L)+' kg·m²/s'} id="L" c={teal} bold size={19}/>
    {[p.start!,p.finish!].map((v,i)=><circle key={i} cx={cx} cy={cy} r={v*scale} fill="none" stroke={i?teal:muted}
      strokeDasharray={i?'3 5':'7 5'} strokeWidth={1.6}/>)}
    <Guide x={cx-r*ux} y={cy-r*uy} u={cx+r*ux} v={cy+r*uy} color={print} dash={false} width={4}/>
    <circle cx={cx} cy={cy} r={Math.min(6,r*.22)} fill={paper} stroke={print} strokeWidth={Math.min(2,r*.12)}/>
    {[-1,1].map((d,i)=>{
      const X=cx+d*r*ux,Y=cy+d*r*uy
      const head=d*Math.sign(a.w)*(weight+1),tip=head+d*a.w/Wmax*26
      return <g key={i}>
        <Trace points={poly(75,f=>{
          const q=radiusTurn(p,lo+(t-lo)*f)
          return [cx+d*q.r*scale*Math.cos(q.angle),cy-d*q.r*scale*Math.sin(q.angle)]
        })} c={blue} width={3} opacity={.55}/>
        <Arrow x1={X+uy*head} y1={Y-ux*head} x2={X+uy*tip} y2={Y-ux*tip} color={blue}/>
        <Ball x={X} y={Y} r={weight}/>
        <Drag control="finish" r={i&&r<15?0:25} label={zh?'沿杆调节最终半径':'Final radius along the bar'}
          cx={X} cy={Y} fixed value={(u,v)=>Math.abs((u-cx)*ux+(v-cy)*uy)/scale} at="end"/>
      </g>
    })}
    <Txt x={cx} y={compact?226:278} w={cx*2-8} text={txtW} c={blue} id="state1" bold/>
    <Txt x={cx} y={compact?251:307} w={cx*2-4} text={zh?'长虚线为初始半径':'Long dashes at start'} c={muted} size={15}/>
    <Guide x={l} y={top-4} u={l} v={base} dash={false}/>
    <Guide x={l} y={base} u={right+7} v={base} dash={false}/>
    <rect x={l} y={y} width={x-l} height={base-y} fill={`url(#${pattern})`} stroke={teal} strokeWidth={2}/>
    <rect x={l} y={base-height(init.w)} width={width(init.I)} height={height(init.w)}
      fill="none" stroke={ink} strokeDasharray="5 4" strokeWidth={1.8} {...spot('startI',zh?'起点的惯量和角速度':'Initial inertia and angular speed')}/>
    <Dot x={x} y={y} c={blue}/>
    <Txt x={l-20} y={top+7} w={34} text="|ω|" c={blue} size={15}/>
    <Txt x={(right+l)/2} y={base+22} w={right-l+24} text={txtI} id="inertia"/>
    <Txt x={(right+l)/2} y={base+47} w={right-l+36} text={zh?'矩形面积 = |L|':'Area = |L|'} c={teal} bold/>
    <Txt x={(right+l)/2} y={base+70} w={right-l+35} text={zh?'虚线框是起点':'Dashes show start'} size={15} c={muted}/>
    <Txt x={kx} y={ky} align="start" w={kw*.53} text={(zh?'转动动能 ':'Rotation ')+num(a.K)+' J'} id="state2" bold/>
    <Txt x={kx+kw} y={ky} align="end" w={kw*.45} text={(zh?'初始 ':'Initial ')+num(init.K)+' J'} c={muted}/>
    <rect x={kx} y={ky+12} width={kw} height={14} fill={faint}/>
    <rect x={kx} y={ky+12} width={kw*a.K/Kmax} height={14} fill={blue}/>
    <path d={`M${kx+kw*init.K/Kmax} ${ky+8}v22`} stroke={ink} strokeWidth={2}/>
    <Arrow x1={kx+kw*init.K/Kmax} x2={kx+kw*a.K/Kmax} y1={ky+37} y2={ky+37} color={warm} width={2}/>
    <Txt x={kx+kw/2} y={ky+62} w={kw} text={delta} c={warm} size={19} bold id="delta"/>
    {compact&&<Txt x={w/2} y={385} w={w-12} text={zh?'沿杆拖砝码，比较有色面积和蓝条。':'Slide a mass. Compare area and energy.'} c={muted}/>}
  </g>
}
