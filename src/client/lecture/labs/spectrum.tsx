import type {ComponentType} from 'react'
import {partial,pulse,pulseAt,squareSum} from '../../../model/lecture/labs/spectrum.js'
import {orient,changeBase,direction,projection,svd} from '../../../model/lecture/labs/spectrum-matrix.js'
import {blue,teal,warm,muted,faint,poly,seq,Guide,Pin,Arrow,Drag,MathLine,spot,useMark,waitingForMark,PlaceOnAxis,type SceneProps} from './paper.js'
import {Label,Options} from './step-paper.js'
import {space,plane,Axes,clean,Clipped,FreePoint} from './plot-paper.js'

function Gibbs({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=squareSum(p,t),mark=useMark(),hidden=waitingForMark(mark)
  const wide=Math.PI*.67,plus=counterpart??p
  const L=hidden?wide:Math.min(wide,Math.max(p.zoom?a.x*4:wide,plus.zoom?squareSum(plus,t).x*4:wide))
  const g=plane(w,h,-L,L,-1.58,1.65,{top:42,bottom:93,left:44,right:48})
  const {X,Y}=g,n=a.n,prev=mark?.value??1
  const high=(zh?'峰高 ':'Peak ')+clean(a.high,5)
  const sample=(count:number)=>poly(Math.max(320,Math.ceil(n*L*9)),f=>{const x=(2*f-1)*L;return [X(x),Y(partial(count,x))]})
  return <g>
    <Label x={w/2} y={21} width={w-12} size={18} tone={blue} text={hidden?(zh?'在哪个高度？':'Mark the height'):
      (zh?'第 ':'n = ')+n+(zh?' 项　·　':'  ·  ')+high}/>
    <Axes g={g} x="rad" y="" xs={[-L,0,L]} ys={[-1,1]} grid={false}/>
    <path d={`M${g.l} ${Y(-1)}H${X(0)}M${X(0)} ${Y(1)}H${g.r}`} stroke={muted} fill="none" strokeDasharray="7 4" strokeWidth={1.9}/>
    {!hidden&&<g>
      <Guide x={X(0)} y={Y(1)} u={X(0)} v={Y(-1)} color={teal} width={3} dash={false}/>
      <Guide x={X(a.x)} y={Y(1)} u={X(a.x)} v={Y(a.high)} color={warm} width={6} dash={false}/>
      <Guide x={X(0)} y={Y(a.high)-10} u={X(a.x)} v={Y(a.high)-10} color={blue} dash={false} width={2}/>
      {[0,a.x].map(x=><Guide key={x} x={X(x)} y={Y(a.high)-15} u={X(x)} v={Y(a.high)-5} color={blue} dash={false}/>)}
      <Label x={X(-L*.53)} y={Y(.79)} width={(g.r-g.l)*.44} size={16} tone={warm} text={(zh?'超出 ':'Excess ')+clean(a.high-1,4)}/>
      <Label x={X(L*.53)} y={Y(-.68)} width={(g.r-g.l)*.44} size={16} tone={teal} text={zh?'跳幅 2':'Jump 2'}/>
      {n>1&&<polyline points={sample(n-1)} fill="none" stroke={teal} strokeWidth={1.6} opacity={.45}/>}
      <polyline points={sample(n)} fill="none" stroke={blue} strokeWidth={2.4} {...spot('wave',high,'line')}/>
      <Pin x={X(a.x)} y={Y(a.high)} id="peak" word={high} color={blue} r={6}/>
      <Label x={w/2} y={h-49} width={w-14} text={`x = ${clean(a.x,4)} rad   ·   `+(zh?'过冲占跳幅 ':'Excess / jump  ')+clean(a.percent,4)+'%'} size={16}/>
      <Drag cx={X(a.x)} cy={Y(a.high)} control="time" value={x=>p.terms!<2?0:5*(Math.PI/(2*Math.max(g.u(x),.0001))-1)/(p.terms!-1)} fixed/>
      <Options items={zh?['整段','放大跳变处']:['Overview','Zoom in']} selected={p.zoom!} control="zoom" x={12} y={h-18} w={w-24} at="keep"/>
    </g>}
    {mark&&(mark.value!==undefined||mark.set)&&<g data-mark="" {...spot('guess',mark.describe(prev))}>
      <Guide x={X(0)} y={Y(prev)} u={g.r} v={Y(prev)} color={warm} width={2.5}/>
      <Pin x={X(L*.73)} y={Y(prev)} color={warm} r={8} word={mark.describe(prev)} id="guess-tip" outline/>
    </g>}
    {mark?.phase==='done'&&<circle data-answer="" fill={blue} cx={X(a.x)} cy={Y(a.high)} r={4}/>}
    {hidden&&<Label x={w/2} y={h-28} text={zh?'向上或向下拖，标出右侧首峰的高度':'Mark the first peak on the right'} width={w-12} size={17}/>}
    <PlaceOnAxis x={g.l} y={g.t} width={g.r-g.l} height={g.b-g.t} zero={Y(0)} unit={-g.sy} vertical/>
  </g>
}
function Pulse({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=pulse(p,t),half=h*.465
  const sw=Math.max(a.w,counterpart?.width??0),sl=Math.min(a.w,counterpart?.width??a.w)
  const span=sw>=.2&&sw<=2?2:sw
  const freqMax=sl>=.5&&sw<=2?4:2.3/sl
  const V=Math.max(Math.abs(a.a),Math.abs(counterpart?.height??0))||1,D=V*Math.max(sw,sw>=.5&&sw<=2?1:0)
  const u=plane(w,h,-span,span,-V*1.12,V*1.12,{left:64,top:40,bottom:h-half+13,right:43})
  const both=!!p.sides,minF=both?-freqMax:0
  const g=plane(w,h,minF,freqMax,a.a<0?-1.1*D:-.31*D,a.a<0?.31*D:1.1*D,{left:64,top:half+51,bottom:35,right:43})
  const edge=u.X(a.w/2),line=poly(both?440:220,q=>{
    const f=minF+q*(freqMax-minF)
    return [g.X(f),g.Y(pulseAt(a.w,a.a,f))]
  })
  const cosine=(f:number)=>a.a*Math.cos(2*Math.PI*a.f*a.w*(f-.5))
  const zero=(zh?'首零点 ':'First null ')+(a.zero===null?'—':clean(a.zero,5)+' Hz')
  const range=both&&a.zero!==null?(zh?'首零 ±':'Nulls ±')+clean(a.zero,5)+(zh?' Hz   ·   主瓣全宽 ':' Hz   ·   Full width ')+clean(2*a.zero,5)+' Hz':null
  return <g>
    <Label x={w/2} y={20} width={w-10} text={`T = ${clean(a.w,5)} s  ·  A = ${clean(a.a,4)} V`+(zh?'  ·  填色看余弦加权':'  ·  Cosine weighting')} size={17}/>
    <Axes g={u} x="s" y="" xs={[-span,0,span]} ys={a.a?[a.a]:[]}/>
    <path d={`M${u.l} ${u.Y(0)}H${u.X(-a.w/2)}V${u.Y(a.a)}H${edge}V${u.Y(0)}H${u.r}`} fill="none" stroke={blue} strokeWidth={2.6}/>
    {seq(64).map(i=>{
      const d=(edge-u.X(-a.w/2))/64,x=u.X(-a.w/2)+i*d,v=cosine((i+.5)/64)
      return <rect key={i} x={x} width={d+.1} y={Math.min(u.Y(0),u.Y(v))} height={Math.abs(u.Y(0)-u.Y(v))}
        fill={v<0?warm:teal} opacity={.32}/>
    })}
    <polyline points={poly(96,f=>[u.X(a.w*(f-.5)),u.Y(cosine(f))])} stroke={teal} strokeWidth={2.3} fill="none"/>
    <Pin x={edge} y={u.Y(a.a)} color={blue} id="pulse" word={`T = ${a.w} s`} r={8} outline/>
    <Drag cx={edge} cy={u.Y(a.a)} control="width" value={x=>2*u.u(x)} fixed/>
    <Label x={w/2} y={half+34} width={w-8} size={17} text={range??((a.zero===a.f?zero:'f = '+clean(a.f,4)+' Hz  ·  '+zero)+'  ·  '+clean(a.value,4)+' V·s')}/>
    {both&&a.zero!==null&&<rect x={g.X(-a.zero)} y={g.t} width={g.X(a.zero)-g.X(-a.zero)} height={g.b-g.t}
      fill={teal} opacity=".09" {...spot('main-lobe',range!)}/>}
    <Axes g={g} x="Hz" y="" xs={both&&a.zero!==null?[-a.zero,0,a.zero]:[0,freqMax]} ys={a.a?[a.dc]:[]}/>
    {both&&a.zero!==null&&<>
      <Guide x={g.X(-a.zero)} y={g.t} u={g.X(-a.zero)} v={g.b} color={teal}/>
      <Pin x={g.X(-a.zero)} y={g.Y(0)} id="negative-null" word={clean(-a.zero,5)+' Hz'} r={7} color={teal} outline/>
    </>}
    <polyline points={line} stroke={blue} fill="none" strokeWidth={2.6} {...spot('spectrum',zero,'line')}/>
    {a.zero!==null&&<g>
      <Guide x={g.X(a.zero)} y={g.t} u={g.X(a.zero)} v={g.b} color={teal}/>
      <Pin x={g.X(a.zero)} y={g.Y(0)} id="null" word={zero} r={7} color={teal} outline/>
    </g>}
    <Guide x={g.X(a.f)} y={g.Y(0)} u={g.X(a.f)} v={g.Y(a.value)} color={warm}/>
    <Pin x={g.X(a.f)} y={g.Y(a.value)} color={warm} id="value" word={clean(a.f)+' Hz · '+clean(a.value,4)+' V·s'}/>
    <Drag cx={g.X(a.f)} cy={g.Y(a.value)} control="time" value={x=>2*a.w*(both?Math.abs(g.u(x)):g.u(x))}/>
  </g>
}
const bound=(...xs:number[])=>1.22*Math.max(1,...xs.map(Math.abs))
function Oriented({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),q=orient(p,t)
  const end=orient(p,4),pair=counterpart?orient(counterpart,4):end
  const many=[end,pair],u=[0,1,...many.flatMap(a=>[a.a,a.b,a.a+a.b])],v=[0,1,...many.flatMap(a=>[a.c,a.d,a.c+a.d])]
  const mx=.28*bound(...u),my=.23*bound(...v)
  const g=plane(w,h,Math.min(...u)-mx,Math.max(...u)+mx,Math.min(...v)-my,Math.max(...v)+my,
    {equal:true,left:12,right:12,top:36,bottom:44}),{X,Y}=g
  const shape=(a:typeof end)=>`${X(0)},${Y(0)} ${X(a.a)},${Y(a.c)} ${X(a.a+a.b)},${Y(a.c+a.d)} ${X(a.b)},${Y(a.d)}`
  const len=Math.hypot(q.a,q.c),along=len?(q.a*q.b+q.c*q.d)/len:0
  const turn=Math.atan2(q.det,len*along)
  const area=(zh?'面积 ':'Area ')+clean(q.area,5)
  return <g>
    <Label x={w/2} y={21} size={18} width={w-10} text={area+`   ·   det = ${clean(q.det,5)}   ·   `+direction(q.det,zh)}/>
    <Axes g={g} x="" y="" grid={false}/>
    <polygon points={shape(orient(p,0))} fill={muted} fillOpacity={.05} strokeDasharray="4 4" stroke={muted}/>
    <polygon points={shape(q)} fill={teal} fillOpacity={.13} stroke={teal} strokeWidth={2} {...spot('image',area)}/>
    {seq(3).map(i=>{
      const f=(i+1)/4
      return <g key={i} opacity={.45}>
        <Guide x={X(q.a*f)} y={Y(q.c*f)} u={X(q.a*f+q.b)} v={Y(q.c*f+q.d)} color={teal} dash={false}/>
        <Guide x={X(q.b*f)} y={Y(q.d*f)} u={X(q.b*f+q.a)} v={Y(q.d*f+q.c)} color={teal} dash={false}/>
      </g>
    })}
    {len>0&&q.det!==0&&<Clipped g={g}>
      <Guide x={X(0)} y={Y(0)} u={X(q.a*along/len)} v={Y(q.c*along/len)} color={blue}/>
      <Guide x={X(q.b)} y={Y(q.d)} u={X(q.a*along/len)} v={Y(q.c*along/len)} color={warm} width={3}/>
      <polyline points={poly(30,f=>{const angle=Math.atan2(q.c,q.a)+f*turn
        return [X(0)+29*Math.cos(angle),Y(0)-29*Math.sin(angle)]})} stroke={warm} fill="none" strokeWidth={2.5}/>
    </Clipped>}
    <Arrow x1={X(0)} y1={Y(0)} x2={X(q.a)} y2={Y(q.c)} color={blue} width={3}/>
    <Arrow x1={X(0)} y1={Y(0)} x2={X(q.b)} y2={Y(q.d)} color={warm} width={3} dashed/>
    <FreePoint g={g} x={end.a} y={end.c} xkey="a" ykey="c" at="end" label={zh?'目标第 1 列':'Target column 1'}/>
    <FreePoint g={g} x={end.b} y={end.d} xkey="b" ykey="d" avoid={[end.a,end.c,"2"]} at="end" label={zh?'目标第 2 列':'Target column 2'} tone={warm}/>
    <Label x={w/2} y={h-14} width={w-12} size={17} text={(zh?'当前两列  ':'Columns now  ')+`(${clean(q.a)}, ${clean(q.c)})　(${clean(q.b)}, ${clean(q.d)})`}/>
  </g>
}
function Basis({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=changeBase(p,t)
  const pair=counterpart??p
  const xs=[a.x,pair.x!,p.shear!,pair.shear!,1.5,-.6],ys=[a.y,pair.y!,p.height!,pair.height!,1.5,-.6]
  const g=plane(w,h,1.2*Math.min(...xs),1.2*Math.max(...xs),1.2*Math.min(...ys),1.2*Math.max(...ys),
    {top:42,bottom:78,left:20,right:20,equal:true}),{X,Y}=g
  const ticks=(n:number)=>seq(Math.min(20,Math.floor(Math.abs(n)))).map(j=>Math.sign(n)*(j+1))
  const co=a.alpha!==null?`(${clean(a.alpha,4)}, ${clean(a.beta!,4)})`:a.y?(zh?'无解':'No solution'):(zh?'无穷多组':'Infinitely many')
  return <g>
    <Label x={w/2} y={21} width={w-12} size={17} text={(zh?'终点 ':'Endpoint ')+`(${clean(a.x)}, ${clean(a.y)})　·　`+(zh?'系数 ':'Coefficients ')+co}/>
    <Clipped g={g}>
      {!!a.h&&seq(17).map(i=>{
        const f=i-8
        return <g key={i}>
          <Guide x={X(f-9*a.s)} y={Y(-9*a.h)} u={X(f+9*a.s)} v={Y(9*a.h)} color={faint} dash={false} width={1}/>
          <Guide x={g.l} y={Y(f*a.h)} u={g.r} v={Y(f*a.h)} color={faint} dash={false} width={1}/>
        </g>
      })}
      {a.alpha!==null&&<g>
        <Guide x={X(0)} y={Y(0)} u={X(a.alpha)} v={Y(0)} color={blue} width={3}/>
        <Guide x={X(a.alpha)} y={Y(0)} u={X(a.x)} v={Y(a.y)} color={teal} width={3}/>
      </g>}
      {a.alpha!==null?<g>
        {ticks(a.alpha).map(j=><Guide key={j} x={X(j)} u={X(j)} y={Y(0)-6} v={Y(0)+6} color={blue} dash={false} width={2}/>)}
        {ticks(a.beta!).map(j=><circle key={j} cx={X(a.alpha!+j*a.s)} cy={Y(j*a.h)} r={4.5} fill={teal}/>)}
        <Guide x={X(a.x)} y={Y(a.y)} u={X(a.x)} v={Y(0)} color={warm}/>
        <Guide x={X(a.alpha)} y={Y(0)} u={X(a.x)} v={Y(0)} color={teal} width={6} dash={false}/>
      </g>:<g>
        <Guide x={g.l} y={Y(0)} u={g.r} v={Y(0)} color={blue} width={5} dash={false}/>
        <Guide x={X(a.x)} y={Y(0)} u={X(a.x)} v={Y(a.y)} color={warm} width={3}/>
      </g>}
      <Arrow x1={X(0)} y1={Y(0)} x2={X(a.x)} y2={Y(a.y)} color={warm} width={2.8}/>
      <Arrow x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(0)} color={blue}/>
      <Arrow x1={X(0)} y1={Y(0)} x2={X(a.s)} y2={Y(a.h)} color={teal}/>
    </Clipped>
    <FreePoint g={g} x={a.x} y={a.y} label={zh?'目标点':'Target'} tone={warm}/>
    <FreePoint g={g} x={p.shear!} y={p.height!} xkey="shear" ykey="height" avoid={[a.x,a.y,"2"]} at="end" label={zh?'第 2 列':'Column 2'} tone={teal}/>
    <Label x={w/2} y={h-43} width={w-18} size={17} tone={teal} text={a.alpha!==null?
      (zh?'水平分量 ':'Horizontal ')+clean(a.alpha,5)+' + ('+clean(a.x-a.alpha,5)+') = '+clean(a.x):
      a.y?(zh?'只能沿水平线走，够不到终点':'Off the horizontal line'):(zh?'两列都能沿同一直线走':'Only the horizontal span')}/>
    <Label x={w/2} y={h-15} width={w-12} size={17} text={`b₁  (1, 0)   ·   b₂  (${clean(a.s)}, ${clean(a.h)})`}/>
  </g>
}
function Projection({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=projection(p,t)
  const goal=projection(p,4),pair=counterpart??p,other=projection(pair,4)
  const ends=[projection(p,0),goal,projection(pair,0),other]
  const u=ends.flatMap(q=>[q.a,q.x]),v=ends.flatMap(q=>[q.b,q.y]),r=bound(...u,...v)
  const g=plane(w,h,Math.min(-.18*r,...u)-.1*r,Math.max(.18*r,...u)+.1*r,
    Math.min(-.18*r,...v)-.1*r,Math.max(.18*r,...v)+.1*r,
    {equal:true,top:40,bottom:compact?161:52,right:compact?30:266}),{X,Y}=g
  const middle=(goal.k+other.k)/2
  const domain=bound(...ends.map(q=>q.k-middle))
  const left=middle-domain,right=middle+domain
  const error=(q:typeof a,k:number)=>(q.x-k*q.u)**2+(q.y-k*q.v)**2
  const top=Math.max(.01,...ends.flatMap(q=>[error(q,right),error(q,left)]))
  const plot=plane(w,h,left,right,0,top,{left:compact?36:402,right:26,top:compact?268:84,bottom:compact?64:81})
  const L=Math.hypot(a.u,a.v),dx=L?a.u/L:0,dy=L?a.v/L:0,x=X(a.a),y=Y(a.b)
  const R=Math.min(10,g.sx*Math.sqrt(a.error)*.4),sign=a.rx*(-dy)+a.ry*dx>0?1:-1
  const dot='A·(b−kA) = '+clean(a.normal,4)
  return <g>
    <Label x={w/2} y={22} size={18} width={w-12} text={`k = ${clean(a.k,4)}　·　`+(zh?'残差平方和 ':'Error² ')+clean(a.error,5)}/>
    <Clipped g={g}>
      <Guide x={X(-dx*r*2)} y={Y(-dy*r*2)} u={X(dx*r*2)} v={Y(dy*r*2)} color={blue} width={2} dash={false}/>
      <Arrow x1={X(0)} y1={Y(0)} x2={X(a.x)} y2={Y(a.y)} color={muted} dashed/>
      <Arrow x1={X(0)} y1={Y(0)} x2={x} y2={y} color={blue} width={3.8}/>
      <Guide x={x} y={y} u={X(a.x)} v={Y(a.y)} color={warm} width={3} dash={false}/>
      {L>0&&R>2&&t===4&&<path d={`M${x-R*dx} ${y+R*dy}l${-sign*R*dy} ${-sign*R*dx}l${R*dx} ${-R*dy}`} fill="none" stroke={warm} strokeWidth={1.5}/>}
    </Clipped>
    <Label x={(plot.l+plot.r)/2} y={plot.t-11} width={plot.r-plot.l} text={zh?'随 k 变化的残差平方和':'Squared error vs k'} size={16} tone={teal}/>
    {[left,middle,right].map(k=><Label key={k} x={plot.X(k)} y={plot.b+20} width={50} text={clean(k,3)} size={14} tone={muted}/>)}
    <Guide x={plot.l} y={plot.b} u={plot.r} v={plot.b} color={muted} dash={false}/>
    <polyline points={poly(120,f=>{const k=middle+(2*f-1)*domain;return [plot.X(k),plot.Y(error(a,k))]})} stroke={teal} strokeWidth={2.4} fill="none"/>
    <Guide x={plot.X(a.k)} y={plot.b} u={plot.X(a.k)} v={plot.Y(a.error)} color={warm} width={3} dash={false}/>
    {a.best!==null&&<Pin x={plot.X(a.best)} y={plot.Y(goal.error)} color={teal} outline r={9} word={'k = '+clean(a.best)} id="best"/>}
    <Pin x={plot.X(a.k)} y={plot.Y(a.error)} color={warm} r={5} word={clean(a.error)} id="loss"/>
    <Pin x={x} y={y} id="fit" word={`Ak = (${clean(a.a)}, ${clean(a.b)})`}/>
    <FreePoint g={g} x={a.x} y={a.y} tone={warm} avoid={[a.a,a.b,"b"]} label={`b = (${a.x}, ${a.y})`}/>
    {L>0&&<Drag control="trial" cx={x} cy={y} r={15} value={(u,v)=>(g.u(u)*dx+g.v(v)*dy)/L} at="start" fixed/>}
    <Label x={w/2} y={h-15} width={w-12} size={17} text={`A (${clean(a.u)}, ${clean(a.v)})　 b (${clean(a.x)}, ${clean(a.y)})　 ${dot}`}/>
  </g>
}
function Singular({p,t,zh,compact}:SceneProps){
  const {w,h}=space(compact),a=svd(p,t),y=(h-52)/2,x=w*.23,b=w*.75
  const R=Math.min(w*.178,h*.226),k=R/(a.s||1),angle=t*Math.PI/3
  const u=x+R*Math.cos(angle),v=y-R*Math.sin(angle),tx=b+k*a.x,ty=y-k*a.y
  const cx=b+k*a.cx,cy=y-k*a.cy
  const cols=['a','b','c','d','e','f'].map(j=>clean(p[j]!,4))
  return <g>
    {compact?<g>
      <Label x={w/2} y={22} size={17} width={w-16} text={zh?'v₁、v₂ 是前两个右奇异向量':'v₁, v₂ · first two right singular vectors'}/>
      <Label x={x} y={47} size={17} width={w*.45} text={zh?'输入平面':'Input plane'} tone={blue} strong/>
      <Label x={b} y={47} size={17} width={w*.47} text={zh?'输出平面':'Output plane'} tone={teal} strong/>
      <Label x={x} y={69} size={17} width={w*.45} text={zh?'单位圆':'Unit circle'}/>
    </g>:<g>
      <Label x={w/2} y={20} size={16} width={w-16} text={zh?'左图取前两个右奇异向量张成的平面 · 左右独立缩放':'First two right singular vectors · separate scales'}/>
      <Label x={x} y={44} size={16} width={w*.45} text={zh?'单位圆 · v₁, v₂':'Unit circle in v₁, v₂ plane'}/>
    </g>}
    <Label x={b} y={compact?69:44} size={17} width={w*.47} text={`σ₁ = ${clean(a.s,4)}   σ₂ = ${clean(a.r,4)}`}/>
    <circle cx={x} cy={y} r={R} fill="none" stroke={muted} strokeWidth={1.7}/>
    <Guide x={x-R} y={y} u={x+R} v={y} color={faint} dash={false}/>
    <Guide x={x} y={y-R} u={x} v={y+R} color={faint} dash={false}/>
    <Guide x={u} y={v} u={u} v={y} color={warm} width={3}/>
    <Guide x={x} y={y} u={u} v={v} color={blue} width={2.4} dash={false}/>
    <Pin x={u} y={v} color={blue} id="unit" word={`(${clean(Math.cos(angle))}, ${clean(Math.sin(angle))})`} outline r={8}/>
    <Drag cx={u} cy={v} control="time" value={(i,j)=>(6+Math.atan2(y-j,i-x)*3/Math.PI)%6}/>
    <Arrow x1={w*.446} y1={y} x2={w*.53} y2={y} color={muted}/>
    <ellipse cx={b} cy={y} rx={k*a.s} ry={k*a.r} fill={teal} fillOpacity={.045} stroke={p.truncate?muted:teal}
      strokeWidth={2} strokeDasharray={p.truncate?'5 4':'none'} transform={`rotate(${-180*Math.atan2(a.j,a.i)/Math.PI} ${b} ${y})`}/>
    <Guide x={b-k*a.s*a.i} y={y+k*a.s*a.j} u={b+k*a.s*a.i} v={y-k*a.s*a.j} color={teal} dash={false} width={p.truncate||!a.r?4:1.8}/>
    <Guide x={b-k*a.r*a.j} y={y-k*a.r*a.i} u={b+k*a.r*a.j} v={y+k*a.r*a.i} color={muted}/>
    {p.truncate===1&&<g>
      <Guide x={tx} y={ty} u={cx} v={cy} color={warm} width={2.7}/>
      <Pin x={tx} y={ty} color={warm} r={5} outline id="full" word={(zh?'丢掉长度 ':'Loss ')+clean(a.dist,4)}/>
    </g>}
    <Pin x={p.truncate?cx:tx} y={p.truncate?cy:ty} color={blue} id="result" r={6}
      word={`(${clean(p.truncate?a.cx:a.x)}, ${clean(p.truncate?a.cy:a.y)})`}/>
    {compact&&<Label x={w/2} y={h-110} size={16} width={w-16} text={zh?'左右两图独立缩放':'The two plots use separate scales'} tone={muted}/>}
    <MathLine x={x} y={h-72} w={w*.45} h={60} size={cols.some(u=>u.length>4)?12:15}
      math={`A=\\begin{pmatrix}${cols.slice(0,3).join('&')}\\\\${cols.slice(3).join('&')}\\end{pmatrix}`}/>
    {[a.dist,a.err].map((val,i)=>{
      const yy=h-85+33*i,tone=i?teal:warm
      return <g key={i}>
        <Label x={b} y={yy} width={w*.45} text={(i?(zh?'矩阵误差 ':'Matrix error '):(zh?'当前点差 ':'Point error '))+clean(val,4)} size={16} tone={tone}/>
        <Guide x={b-R} y={yy+9} u={b+R} v={yy+9} color={faint} width={4} dash={false}/>
        {val>0&&<Guide x={b-R} y={yy+9} u={b-R+2*k*val} v={yy+9} color={tone} width={4} dash={false}/>}
      </g>
    })}
    <Options control="truncate" x={0} y={h-14} w={w} selected={p.truncate!} items={zh?['全部','只留第 1 项']:['Full','Keep top only']} at="keep"/>
  </g>
}
export const views:Record<string,ComponentType<SceneProps>>={
  gibbs:Gibbs,pulsewidth:Pulse,oriented:Oriented,coordinates:Basis,residual:Projection,singular:Singular,
}
