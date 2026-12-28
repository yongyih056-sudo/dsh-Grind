import {chandra,compactObject,sequence,whiteRadius} from '../../../model/lecture/labs/gravity-star.js'
import { Drag, Guide, poly, spot, blue, teal, warm, muted, type SceneProps } from './paper.js'
import {Axes,clean,plane,space} from './plot-paper.js'
import {Options,Tap} from './step-paper.js'
import {Txt,Dot,Trace,ochre} from './p18-ink.js'

export function Compact({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=compactObject(p,t),n=a.neutron,table=n?sequence():null
  const last=n?12:Math.max(1.6,p.mass!,counterpart?.mass??0)
  const graph=plane(w,h,0,last,0,n?1.88:19600,{
    left:n?45:61,right:w*.36,top:compact?78:61,bottom:compact?134:108})
  const {X,Y,b,l,r,t:top}=graph,limit=table?.peak.density??chandra
  const x=X(n?a.density:a.mass),y=n?Y(a.mass):a.radius===null?top+22:Y(a.radius)
  const key=n?'density':'mass',axis=n?(zh?'中心密度':'Central density')+' ρ / (10⁻³ M☉⁻²)':(zh?'白矮星质量':'White dwarf mass')+' / M☉'
  const amount=n?' = '+clean(a.density,6):''
  const target=(n?zh?'首峰 ':'Peak ':zh?'上限 ':'Limit ')+clean(a.limit,6)+' M☉'
  const exactly=n?Math.abs(a.density-limit)<1e-10:a.mass===chandra
  const title=exactly?(n?zh?'到达首峰':'At first peak':zh?'到达上限':'At limit'):target
  const label=(n?zh?'定位到首峰':'Go to peak':zh?'定位到上限':'Go to limit')+' · '+target
  const point=(!n&&!a.beyond&&+clean(a.mass,6)===chandra?'< ':'')+clean(a.mass,6)+' M☉'
  const size=a.radius===null?(zh?'无正半径解':'No radius'):clean(a.radius,6)+' km'
  const center=(w+r+10)/2,cy=(top+b)/2-9,diameter=Math.min(w-r-34,b-top-18)
  const unit=diameter/(2*(n?19:whiteRadius(.1)!)),ref=table?.peak.radius??whiteRadius(.6)!
  const reference=n?(zh?'R₀ 为首峰半径':'R₀ at peak'):'R₀ · 0.6 M☉'
  const tick=n?10:10000,barX=center-(compact?51:63),barY=top-13
  const ratio=a.radius===null?'—':'R / R₀ = '+clean(a.radius/ref,4)
  const path=(post:boolean)=>[...table!.curve.filter(q=>post?q.density>limit:q.density<limit),table!.peak]
    .sort((u,v)=>u.density-v.density).map(q=>[X(q.density),Y(q.mass)].join(',')).join(' ')
  return <g>
    <Txt x={10} y={25} w={w*.29} align="start" c={blue} text={point} bold size={18} id="mass"/>
    <Txt x={w*.46} y={25} w={w*.29} c={a.radius===null?warm:blue} text={size} bold size={18} id="radius"/>
    <Txt x={w-9} y={25} w={w*.36} align="end" c={ochre} text={title} id="limit" word={target} bold/>
    <Tap x={w*.81} y={21} w={w*.37} h={40} control={key} value={limit} label={label}/>
    <Txt x={l/2} y={top-9} w={l-8} text={n?'M☉':'km'} c={muted} size={16}/>
    <Axes g={graph} xs={n?[0,3,6,9,12]:[0,last/4,last/2,.75*last,last]}
      ys={n?[0,.5,1,1.5]:[0,5000,10000,15000]} x="" y=""/>
    {table?<g>
      <Guide x={X(limit)} y={b} u={X(limit)} v={Y(a.limit)} color={ochre}/>
      <Guide x={l} y={Y(a.limit)} u={r} v={Y(a.limit)} color={ochre}/>
      <Trace points={path(false)} c={blue} width={3}/>
      <Trace points={path(true)} c={blue} dash="5 5" width={2.8}/>
      <Dot x={X(limit)} y={Y(a.limit)} r={6.4} c={ochre} open id="peak"
        name={'ρ = '+clean(limit,6)+' · '+target}/>
      {a.beyond&&<Guide x={x} y={Y(a.limit)} u={x} v={y} color={warm} width={4} dash={false}/>}
    </g>:<g>
      <rect x={X(chandra)} y={top} width={r-X(chandra)} height={b-top} fill={warm} fillOpacity={.12}/>
      <Guide x={X(chandra)} y={top} u={X(chandra)} v={b} color={ochre} width={2}/>
      <Trace points={poly(220,f=>{
        const mass=.1+(chandra-.1)*(1-(1-f*.9999)**2)
        return [X(mass),Y(whiteRadius(mass)!)]
      })} width={3}/>
      <Dot x={X(.6)} y={Y(ref)} r={5.6} open c={teal} id="reference" name={'0.6 M☉ · '+clean(ref,6)+' km'}/>
    </g>}
    {a.radius===null?<path d={`M${x-7} ${y-7}l14 14m-14 0l14 -14`} stroke={warm} strokeWidth={3.5}
      {...spot('unbound',point+' · '+size)}/>:<g>
      <Guide x={l} y={y} u={x} v={y} color={blue}/>
      <Guide x={x} y={y} u={x} v={b} color={blue}/>
      <Dot x={x} y={y} c={blue} r={6.7} id="value" name={point+' · '+size+(n?' · '+axis+amount:'')}/>
    </g>}
    <Drag cx={x} cy={y} control={key} fixed at="end" value={graph.u} label={axis}/>
    <path d={`M${barX} ${barY-5}v10m0 -5h${tick*unit}m0 -5v10`} stroke={muted} fill="none" strokeWidth={1.6}/>
    <Txt x={barX+tick*unit+7} y={barY+5} text={tick+' km'} w={w-barX-tick*unit-16}
      c={muted} align="start" size={15}/>
    <g {...spot('radii',size+' · R₀ = '+clean(ref,6)+' km')}>
      {a.radius!==null&&<g>
        <circle cx={center} cy={cy} r={unit*a.radius} fill={blue} fillOpacity={.145} stroke={blue} strokeWidth={2.6}/>
        <Guide x={center} y={cy} u={center+a.radius*unit} v={cy} color={blue} width={2} dash={false}/>
        <circle cx={center} cy={cy} r={2.2} fill={blue}/>
      </g>}
      <circle cx={center} cy={cy} r={unit*ref} stroke={n?ochre:teal} strokeDasharray="5 4" fill="none" strokeWidth={2.1}/>
    </g>
    <Txt x={center} y={b+7} w={w-r-17} text={reference} size={15} c={n?ochre:teal}/>
    <Txt x={center} y={b+30} w={w-r-18} text={ratio} size={16} c={blue} id="ratio"/>
    <Txt x={w/2} y={h-(compact?74:55)} w={w-20} text={axis+amount} id="xaxis"/>
    <Options x={6} y={h-19} items={zh?['白矮星','中子星']:['White dwarf','Neutron star']}
      selected={p.star!} control="star" w={w-12}/>
  </g>
}
