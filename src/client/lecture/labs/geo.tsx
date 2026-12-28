import type { ComponentType } from 'react'
import type { SceneProps } from './paper.js'
import { blue,muted,warm,faint,teal,ink,paper,Tag,Drag,Pin,Guide,seq,poly,spot,useMark,waitingForMark,PlaceOnAxis,Arrow } from './paper.js'
import { niceTop,digits } from '../../../model/lecture/physics/controls.js'
import { fmt } from '../../../model/lecture/labs/lab-kit.js'
import { sunshine,lunar,rad,altitude,hill,meridian,dial,shadow,umbra,shadowName } from '../../../model/lecture/labs/geo.js'

const amber='#f8c567',sea='#5687d9',night='#293957',rock='#fff1cc'
const tau=Math.PI*2
function Sphere({x,y,r,light=sea}:{x:number;y:number;r:number;light?:string}){
  return <g>
    <circle cx={x} cy={y} r={r} fill={night}/>
    <path d={`M${x} ${y-r}a${r} ${r} 0 0 1 0 ${2*r}Z`} fill={light}/>
    <circle cx={x} cy={y} r={r} fill="none" stroke={muted} strokeWidth={1.2}/>
  </g>
}
function Seasons({p,t,compact,zh}:SceneProps){
  const mark=useMark(),wait=waitingForMark(mark),a=sunshine(p,wait?0:t)
  const w=compact?400:640,h=compact?400:320,c=w*.27,cy=compact?149:135,r=compact?70:65,q=w*.766,R=r*.82
  const u=Math.cos(a.delta*rad),v=Math.sin(a.delta*rad),x=c+r*Math.cos(a.angle),y=cy-r*Math.sin(a.angle)
  const H=h-61,U=w-96,X=(j:number)=>48+j*U/24,mine=X(mark?.value??12),angle=Math.PI*a.hours/24
  return <g>
    <Tag x={c} y={24} size={17} strong>{zh?'正午剖面':'Noon section'}</Tag>
    <Tag x={q} y={24} size={17} strong>{zh?'同一纬圈':'Latitude ring'}</Tag>
    <Sphere x={c} y={cy} r={r}/>
    <Guide x={c-(r+10)*v} y={cy+(r+10)*u} u={c+(r+10)*v} v={cy-(r+10)*u} color={ink} dash={false} width={2.4}/>
    <Tag x={c+(r+15)*v} y={cy-(r+15)*u-4} size={15} color={ink} strong>N</Tag>
    <Guide x={c-r*u} y={cy-r*v} u={c+r*u} v={cy+r*v} color={paper}/>
    <Guide x={x-2*r*Math.cos(p.lat!*rad)*u} y={y-2*r*Math.cos(p.lat!*rad)*v} u={x} v={y} width={2.5} color={amber} dash={false}/>
    {[-1,0,1].map(i=><Arrow key={i} x1={(c+r+q-R)/2+17} y1={cy+i*31} x2={(c+r+q-R)/2-17} y2={cy+i*31} color={warm} width={2}/>)}
    <Pin x={x} y={y} id="latitude" word={(zh?'纬度 ':'Latitude ')+fmt(p.lat!)+'°'} color={warm} r={7}/>
    <circle cx={q} cy={cy} r={R} fill="none" stroke={wait||a.horizon?faint:night} strokeWidth={17}/>
    {!wait&&!a.horizon&&a.hours>0&&<g {...spot('day',(zh?'白天 ':'Day ')+fmt(a.hours,2)+' h','line')}>
      <polyline points={poly(100,f=>[q+R*Math.cos((2*f-1)*angle),cy+R*Math.sin((2*f-1)*angle)])} stroke={amber} strokeWidth={17} fill="none"/>
      <Guide x={q+R*Math.cos(angle)} y={cy-R*Math.sin(angle)} u={q+R*Math.cos(angle)} v={cy+R*Math.sin(angle)} color={muted}/>
    </g>}
    {!wait&&a.horizon&&<Tag x={q} y={cy+6} size={16} color={ink}>{zh?'极限 12 h':'Limit 12 h'}</Tag>}
    <Tag x={c} y={cy+r+28} size={16}>{wait?(zh?'春分起点':'March equinox'):(zh?'纬度 ':'Latitude ')+fmt(p.lat!)+'°'}</Tag>
    <Tag x={q} y={cy+r+28} size={16}>{wait?zh?'待预测':'Your mark':a.horizon?zh?'太阳中心在地平线':'Sun on horizon':zh?'亮弧代表白昼':'Gold arc · day'}</Tag>
    <Guide x={48} y={H} u={w-48} v={H} dash={false} width={6} color={faint}/>
    {!wait&&<g>
      <Guide x={48} y={H} u={X(a.hours)} v={H} dash={false} width={6} color={amber}/>
      <circle cx={X(a.hours)} cy={H} r={6} fill={blue} {...(mark?.phase==='done'?{'data-answer':''}:{})}/>
    </g>}
    {mark&&(mark.value!==undefined||mark.set)&&<g data-mark="">
      <Guide x={mine} y={H-25} u={mine} v={H+12} width={3} color={warm}/>
      <Pin x={mine} y={H} id="myday" word={mark.describe(mark.value??12)} color={warm} r={7} outline/>
    </g>}
    {[0,6,12,18,24].map(n=><Tag key={n} x={X(n)} y={H+31} color={muted} size={16}>{n} h</Tag>)}
    <PlaceOnAxis x={35} y={H-29} width={U+26} height={66} zero={48} unit={U/24}/>
    <Drag cx={x} cy={y} control="lat" value={(X,Y)=>Math.atan2(cy-Y,X-c)/rad+a.delta}/>
  </g>
}
function Moon({p,t,zh,compact}:SceneProps){
  const m=lunar(p,t),w=compact?400:640,h=compact?400:320,r=compact?72:99,c=w*.26,y=compact?181:145
  const x=c+r*Math.cos(m.a),v=y-r*Math.sin(m.a),cx=w*.755,R=compact?66:83
  // 每条水平弦的明暗分界是半圆在观察平面上的投影。
  const side=(m.wax?1:-1)*(p.up?-1:1)
  const trace=(u:number,b:number):[number,number]=>[cx+side*b*R*Math.sin(u),y-R*Math.cos(u)]
  const path=poly(96,f=>trace(Math.PI*f,1))+' '+poly(96,f=>trace(Math.PI*(1-f),Math.cos(m.a)))
  const at=(x:number,v:number)=>{
    const angle=Math.atan2(y-v,x-c)
    return (Math.abs(angle)<1e-8&&m.a>Math.PI?1:(angle+tau)%tau/tau)*p.cycle!
  }
  return <g>
    <Tag x={c} y={30} strong size={17}>{zh?'从北侧俯视':'Orbit from north'}</Tag>
    <Tag x={cx} y={30} strong size={17}>{zh?'从地球看':'View from Earth'}</Tag>
    <circle cx={c} cy={y} r={r} fill="none" stroke={muted} strokeDasharray="4 5"/>
    <Guide x={c} y={y} u={x} v={v} color={blue} width={2}/>
    <Sphere x={c} y={y} r={20}/>
    <g {...spot('moon',(zh?'月龄 ':'Age ')+fmt(t,2)+' d')}>
      <Sphere x={x} y={v} r={13} light={rock}/>
    </g>
    {[-1,0,1].map(i=><Arrow key={i} x1={w*.55+13} y1={y+i*38} x2={w*.55-13} y2={y+i*38} color={warm} width={2}/>)}
    <g {...spot('disk',(zh?'可见亮部 ':'Illuminated ')+fmt(m.lit,2)+'%')}>
      <circle cx={cx} cy={y} r={R} fill={night}/>
      <polygon points={path} fill={rock}/>
      <circle cx={cx} cy={y} r={R} fill="none" stroke={muted} strokeWidth={1.3}/>
    </g>
    <Tag x={c} y={y+r+44} color={muted} size={16}>{zh?'月龄':'Age'} {fmt(t,2)} d</Tag>
    <Tag x={cx} y={y+r+44} color={muted} size={16}>{p.up?zh?'南朝上':'South up':zh?'北朝上':'North up'}</Tag>
    <Tag x={w/2} y={h-12} size={16} color={warm}>{zh?'太阳光从右边照来':'Sunlight comes from the right'}</Tag>
    <Drag control="time" cx={x} cy={v} value={at}/>
  </g>
}

function Contours({p,t,compact,zh,counterpart}:SceneProps){
  const a=hill(p,t),h=compact?400:320,c=compact?200:169,cy=compact?121:165,k=compact?65:84
  const cos=Math.cos(p.tilt!*rad),sin=Math.sin(p.tilt!*rad)
  const reach=niceTop(1.3*Math.max(p.width!,counterpart?.width??0)),high=niceTop(Math.max(p.height!,counterpart?.height??0))
  const kx=(compact?122:116)/reach
  const map=(x:number,y:number,z:number):[number,number]=>[c+kx*x,cy-k*(y*cos+z/high*sin)]
  const left=compact?78:395,U=compact?273:200,B=h-51,top=compact?252:82
  const X=(x:number)=>left+U*(x+reach)/(2*reach),Y=(z:number)=>B-(B-top)*z/high
  const [x0,y0]=map(-reach,a.y,0),[x1]=map(reach,a.y,0)
  return <g>
    <Tag x={c} y={25} strong size={16}>{zh?'北 ↑　等高距':'North ↑ · Interval'} {fmt(p.height!/5)} m</Tag>
    {p.tilt!>0&&seq(13).map(i=>{
      const y=1.3-2.6*i/12
      return <polyline key={i} points={poly(65,f=>map((f*2-1)*reach,y,altitude(p,(f*2-1)*reach,y)))} fill="none" stroke={faint} strokeWidth={1}/>
    })}
    {a.lines.map(({z,rx,ry},i)=><g key={i} {...spot('level'+i,(zh?'等高线 ':'Contour ')+fmt(z)+' m','line')}>
      <ellipse cx={c} cy={cy-k*z/high*sin} rx={rx*kx} ry={ry*k*cos} stroke={teal} strokeWidth={2} fill={teal} fillOpacity={p.tilt ? .03 : .09}/>
    </g>)}
    <Guide x={x0} y={y0} u={x1} v={y0} color={warm} dash={false} width={2}/>
    <Pin x={x0} y={y0} outline id="cut" word={(zh?'剖面北坐标 ':'Northing ')+fmt(a.y)+' km'} color={warm} r={7}/>
    <polyline points={poly(90,f=>map((f*2-1)*reach,a.y,altitude(p,(f*2-1)*reach,a.y)))} fill="none" stroke={warm} strokeWidth={2.6}/>
    <Tag x={left+U/2} y={top-16} color={warm} strong size={16}>{zh?'沿橙线看剖面':'Section along the cut'}</Tag>
    <path d={`M${left} ${top}V${B}H${left+U}`} fill="none" stroke={muted}/>
    <Tag x={left-7} y={top+6} color={muted} size={15} anchor="end">{digits(high,4)} m</Tag>
    <Tag x={left-7} y={B+4} color={muted} size={15} anchor="end">0</Tag>
    <polyline points={poly(100,f=>[X((f*2-1)*reach),Y(altitude(p,(f*2-1)*reach,a.y))])} stroke={warm} strokeWidth={2.6} fill="none"/>
    {a.lines.flatMap(({z,cross},i)=>cross===null?[]:[-1,1].map(s=>{
      const [x,y]=map(s*cross,a.y,z)
      return <g key={2*i+s/2} {...spot('cross'+i+s,fmt(z)+' m')}>
        <circle cx={x} cy={y} r={3.5} fill={blue} stroke={paper}/>
        <circle cx={X(s*cross)} cy={Y(z)} r={3.5} fill={blue} stroke={paper}/>
      </g>
    }))}
    {[-reach,0,reach].map(v=><Tag key={v} x={X(v)} y={B+28} color={muted} size={15}>{v} km</Tag>)}
    <Drag control="time" cx={x0} cy={y0} value={(_,y)=>5*((cy-y)/(k*cos)+1.3)/2.6}/>
  </g>
}
function Local({p,t,zh,compact}:SceneProps){
  const a=meridian(p,t),w=compact?400:640,h=compact?400:320,c=compact?184:306,y=compact?172:136,r=compact?105:87
  const ref=(a.base-12)*Math.PI/12,A=(angle:number,radius:number)=>c+radius*Math.cos(angle)
  const B=(angle:number,radius:number)=>y-radius*Math.sin(angle)
  const x=A(a.angle,r+15),v=B(a.angle,r+15),x0=A(ref,r*.8),y0=B(ref,r*.8)
  const date=a.date<0?zh?'前一天':'prev.':a.date>0?zh?'次日':'next':''
  return <g>
    <Tag x={c} y={23} size={16} color={muted}>{zh?'从北极看　逆时针转':'From north · counterclockwise'}</Tag>
    <Sphere x={c} y={y} r={r}/>
    <circle cx={c} cy={y} r={r+15} stroke={muted} strokeDasharray="3 6" fill="none"/>
    {seq(24).map(i=><Guide key={i} x={A(i*tau/24,r-8)} y={B(i*tau/24,r-8)} u={A(i*tau/24,r)} v={B(i*tau/24,r)} color={rock} dash={false}/>)}
    <Tag x={c+r+32} y={y-11} color={warm} size={16} anchor="start">{zh?'正午':'Noon'}</Tag>
    <Arrow x1={c+r+73} y1={y+7} x2={c+r+26} y2={y+7} color={warm}/>
    <Guide x={c} y={y} u={x} v={v} width={3} color={amber} dash={false}/>
    <Guide x={c} y={y} u={x0} v={y0} width={2.6} color={rock}/>
    <rect x={x0-6} y={y0-6} width={12} height={12} fill={rock} stroke={night} {...spot('zero','0° · '+dial(a.base))}/>
    <Pin x={x} y={v} color={warm} id="meridian" word={fmt(p.east!)+'° · '+dial(a.local)} r={8}/>
    <Tag x={w*.22} y={h-40} size={17} color={muted}>■ 0°</Tag>
    <Tag x={w*.72} y={h-40} size={17} color={warm}>● {fmt(p.east!)}°</Tag>
    <Tag x={w*.22} y={h-13} strong>{dial(a.base)}</Tag>
    <Tag x={w*.72} y={h-13} strong>{date} {dial(a.local)}</Tag>
    <Drag cx={x} cy={v} control="east" value={(u,v)=>((Math.atan2(y-v,u-c)-ref)/rad+540)%360-180}/>
  </g>
}
function Shadow({p,t,compact,zh,uid}:SceneProps){
  const a=shadow(p,t),w=compact?400:640,h=compact?400:320,c=w/2,y=compact?179:144,k=compact?24:19
  const x=c+a.x*k,v=y-a.y*k,key=uid+'-disc',U=w-92
  return <g>
    <Tag x={c} y={25} strong size={17}>{shadowName(a.kind,zh)}</Tag>
    <Tag x={18} y={46} anchor="start" color={teal} strong size={16}>{zh?'← 东':'← E'}</Tag>
    <Tag x={w-18} y={46} anchor="end" color={muted} strong size={16}>{zh?'北 ↑':'N ↑'}</Tag>
    <circle cx={c} cy={y} r={umbra*k} fill={night} stroke={muted} fillOpacity={.34} strokeDasharray="6 3" {...spot('umbra',zh?'地球本影，半径约 2.6 R':'Umbra, radius about 2.6 R')}/>
    <Guide x={c-k*5} y={v} u={c+k*5} v={v} color={teal}/>
    <Arrow x1={c-k*5.98} y1={v} x2={c-k*7.3} y2={v} color={teal} width={2}/>
    <circle cx={c} cy={y} r={3} fill={muted}/>
    <defs><clipPath id={key}><circle cx={x} cy={v} r={k}/></clipPath></defs>
    <g {...spot('lunar',(zh?'本影遮住 ':'Umbra covers ')+fmt(a.cover,2)+'%')}>
      <circle cx={x} cy={v} r={k} fill={rock}/>
      <circle cx={c} cy={y} r={umbra*k} fill="#80483B" clipPath={`url(#${key})`}/>
      <circle cx={x} cy={v} r={k} stroke={warm} strokeWidth={1.8} fill="none"/>
    </g>
    <Tag x={c} y={h-58} size={16} color={muted}>{zh?'虚线大圆是本影　轨迹偏移 ':'Umbra · track offset '}{fmt(a.y)} R</Tag>
    <Guide x={46} y={h-27} u={w-46} v={h-27} color={faint} width={4} dash={false}/>
    <Pin x={46+U*t/6} y={h-27} id="transit" word={(zh?'水平位置 ':'Horizontal ')+fmt(a.x)+' R'} r={7} outline/>
    <Drag control="offset" cx={x} cy={v} value={(_,v)=>(y-v)/k}/>
    <Drag control="time" cx={w-46-U*t/6} cy={h-27} value={u=>6*(w-46-u)/U}/>
  </g>
}
export const views:Record<string,ComponentType<SceneProps>>={seasons:Seasons,moonPhase:Moon,contours:Contours,longitude:Local,eclipse:Shadow}
