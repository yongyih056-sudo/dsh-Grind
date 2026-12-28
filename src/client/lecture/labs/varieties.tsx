import type {ComponentType} from 'react'
import {intersections,tangent} from '../../../model/lecture/labs/varieties.js'
import {filtration} from '../../../model/lecture/labs/varieties-holes.js'
import {digits} from '../../../model/lecture/physics/controls.js'
import { Guide, Tag, MathLine, Pin, Drag, poly, spot, blue, teal, warm, ink, muted, paper, type SceneProps } from './paper.js'
import {Label,Options,Tap} from './step-paper.js'
import {Axes,Clipped,FreePoint,plane,space} from './plot-paper.js'
import {Ideals,Elliptic} from './varieties-number.js'

function Bezout({p,t,zh,compact,counterpart}:SceneProps){
  const {w,h}=space(compact),a=intersections(p),vertical=!!p.vertical
  const c=a.c,xr=Math.max(2.3,vertical?1.28*Math.abs(c):Math.sqrt(Math.max(c,0))*1.26)
  const ymax=Math.max(3.8,vertical?c*c*1.23:1.32*c),ymin=Math.min(-2,vertical?0:1.22*c)
  const g=plane(w,h,-xr,xr,ymin,ymax,{top:54,bottom:55,right:w*.398,left:33}),{X,Y}=g,side=w*.827
  const rc=h*.428,r=Math.min(w*.116,h*.134)
  const spread=r*.66*Math.sqrt(Math.abs(c)/Math.max(3,Math.abs(c),Math.abs(counterpart?.offset??0)))
  const u=vertical?c:xr*.84,v=vertical?ymin*.68:c
  return <g>
    <Options x={5} y={22} w={w*.587} items={zh?['水平线','竖线']:['Horizontal','Vertical']} control="vertical" selected={p.vertical!}/>
    <MathLine x={side} y={21} w={w*.33} h={33} math="y=x^2" size={17}/>
    <Axes g={g} xs={[-1,1]} ys={[-1,1]} labels={xr<8&&ymax-ymin<12}/>
    <Clipped g={g}>
      <polyline points={poly(180,k=>{const x=xr*(2*k-1);return [X(x),Y(x*x)]})} fill="none" stroke={ink} strokeWidth={2.5}/>
    </Clipped>
    {vertical?<Guide x={X(c)} y={g.t} u={X(c)} v={g.b} color={blue} dash={false} width={2.5}/>:
      <Guide x={g.l} y={Y(c)} u={g.r} v={Y(c)} color={blue} dash={false} width={2.5}/>}
    {a.points.map(({x,y},i)=><g key={i}>
      <Pin x={X(x)} y={Y(y)} r={6} id={'meet'+i} word={'('+digits(x,5)+', '+digits(y,5)+')'} color={teal}/>
      {a.touch&&t>=2&&<circle cx={X(x)} cy={Y(y)} r={11} fill="none" stroke={teal} strokeWidth={2}/>}
    </g>)}
    <Pin x={X(u)} y={Y(v)} color={blue} r={8} outline id="intercept" word={'c = '+c}/>
    <Drag cx={X(u)} cy={Y(v)} control="offset" fixed at="end" value={(x,y)=>vertical?g.u(x):g.v(y)}/>
    <Label x={side} y={h*.236} text={(vertical?'x':'y')+' = '+digits(c,6)} width={w*.33} tone={blue}/>
    {vertical?<g>
      <circle cx={side-r*.8} cy={rc+r*.6} r={6} fill={teal}/>
      <Label x={side+r*.23} y={rc+r*.6+5} width={r*1.65} size={16} text={zh?'有限点':'Finite'}/>
      {t>=4&&<g>
        <path d={`M${side-r*.8} ${rc-r*.55-8}l8 8-8 8-8-8Z`} fill={warm} {...spot('infinity','[0:1:0]')}/>
        <Label x={side+r*.23} y={rc-r*.55+5} width={r*1.65} size={16} text={zh?'无穷远':'Infinity'}/>
      </g>}
    </g>:<g>
      <Guide x={side-r} y={rc} u={side+r} v={rc} dash={false}/>
      <Guide x={side} y={rc-r} u={side} v={rc+r} dash={false}/>
      <Tag x={side+r+12} y={rc+5} size={14} color={muted}>Re</Tag>
      <Tag x={side+17} y={rc-r+4} size={14} color={muted}>Im</Tag>
      {(!a.nonreal||t>=4)&&[-1,1].map(d=><circle key={d} cx={side+(c>0?d*spread:0)}
        cy={rc-(c<0?d*spread:0)} r={d===1&&a.touch&&t>=2?11:5}
        fill={d===1&&a.touch?'none':a.nonreal?warm:teal} stroke={a.nonreal?warm:teal} strokeWidth={2}/>)}
    </g>}
    <Label x={side} y={h*.642} text={(zh?'实点 ':'Real ')+a.real+(t>=2?(zh?' · 计重 ':' · Count ')+a.mult:'')} width={w*.33} size={16} id="real"/>
    {t>=4&&<Label x={side} y={h*.733} text={vertical?'[0:1:0]':a.nonreal?'x = ±'+(Math.sqrt(-c)===1?'':digits(Math.sqrt(-c),4))+'i':a.touch?'x = 0':'x = ±'+digits(Math.sqrt(c),4)} width={w*.342} size={17} id="extra" tone={warm}/>}
    {t>=6&&<Label x={side} y={h*.846} text={(zh?'总计 ':'Total ')+a.total} width={w*.342} id="total" tone={blue} strong/>}
    <Label x={w*.5} y={h-11} width={w-16} size={16} tone={muted} text={vertical?(zh?'菱形标出无穷远点':'Diamond = point at infinity'):(zh?'右图是 x 的复平面，独立缩放。双圈计 2 次。':'Separate complex x-plane · a double ring counts twice.')}/>
  </g>
}
function Infinitesimal({p,t,zh,compact}:SceneProps){
  const {w,h}=space(compact),a=tangent(p),shape=p.shape!,flat=shape<2,side=w*.817
  const R=Math.max(2,1.2*Math.abs(a.u),1.2*Math.abs(a.v)),g=plane(w,h,-R,R,-R,R,{top:62,bottom:65,left:17,right:w*.4,equal:true})
  const {X,Y}=g
  return <g>
    <Options x={2} y={24} w={w-4} control="shape" selected={shape} items={zh?['单点','二重点','抛物线','交叉']:['Point','Double','Parabola','Crossing']}/>
    <MathLine x={side} y={h*.201} h={33} w={w*.34} math={['x=0','x^2=0','y=x^2','y^2=x^2'][shape]!} size={18}/>
    <Axes g={g} y={flat?'':'y'} grid={false} labels={false}/>
    {flat&&<Guide x={X(0)} y={g.t} u={X(0)} v={g.b} color={paper} width={2} dash={false}/>}
    <Clipped g={g}>
      {flat?null:shape===2?<polyline points={poly(180,k=>{const x=(2*k-1)*R;return [X(x),Y(x*x)]})} fill="none" stroke={muted} strokeWidth={2.4}/>:
        [-1,1].map(d=><Guide key={d} x={X(-R)} y={Y(-R*d)} u={X(R)} v={Y(R*d)} color={muted} dash={false} width={2.4}/>)}
    </Clipped>
    {t>=4&&<g {...spot('tangent',zh?'一阶可行方向':'Allowed first-order directions')}>
      {a.space===2?<rect x={g.l} y={g.t} width={g.r-g.l} height={g.b-g.t} fill={teal} fillOpacity=".16"/>:
        a.space===1?<Guide x={g.l} y={Y(0)} u={g.r} v={Y(0)} color={teal} width={8} dash={false}/>:
        <circle cx={X(0)} cy={Y(0)} r={12} fill="none" stroke={teal} strokeWidth={3}/>}
      {!a.first&&<Guide x={X(a.u)} y={Y(a.v)} u={X(flat?0:a.u)} v={Y(0)} color={warm} width={5}/>}
    </g>}
    <Pin x={X(0)} y={Y(0)} r={5} color={ink} id="origin" word={zh?'原点':'Origin'}/>
    <Guide x={X(0)} y={Y(0)} u={X(a.u)} v={Y(a.v)} color={blue} dash={false} width={3.5}/>
    {flat?<g>
      <Pin x={X(a.u)} y={Y(0)} r={8} outline color={blue} id="probe" word={'u = '+a.u}/>
      <Drag cx={X(a.u)} cy={Y(0)} label={zh?'拖方向':'Direction'} fixed at="end" control="u" value={g.u}/>
    </g>:<FreePoint g={g} xkey="u" ykey="v" x={a.u} y={a.v} at="end" label={zh?'试一条方向':'Test direction'}/>}
    <Label x={side} y={h*.327} width={w*.34} text={flat?'u = '+digits(a.u,5):'('+digits(a.u,5)+', '+digits(a.v,5)+')'} tone={blue} id="uv"/>
    {t>=2&&<MathLine x={side} y={h*.452} w={w*.345} h={42} size={16}
      math={String(Number(a.linear.toPrecision(5)))+'\\varepsilon'+(t<4?(a.quadratic<0?'':'+')+Number(a.quadratic.toPrecision(4))+'\\varepsilon^2':'')}/>}
    {t>=4&&<Label x={side} y={h*.6} width={w*.349} size={17} text={a.first?(zh?'一阶通过':'Tangent'):(zh?'一阶不通过':'Fails')} tone={a.first?teal:warm} strong id="first"/>}
    {t>=6&&<g>
      <Label x={side} y={h*.732} width={w*.35} text={(zh?'切空间维数 ':'Tangent dim ')+a.space} size={16} id="space"/>
      <Label x={side} y={h*.825} width={w*.35} text={(zh?'局部维数 ':'Local dim ')+a.dim} size={16} id="dim"/>
    </g>}
    {t>=4&&<Label x={(g.l+g.r)/2} y={h-37} width={w*.55} size={16} tone={teal}
      text={zh?'绿色标出切空间':'Green = tangent space'}/>}
    <Label x={w*.45} y={h-13} width={w*.837} size={16} tone={muted} text={zh?'拖动方向。ε² = 0，保留一次项。':'Drag the direction. Keep only the linear term.'}/>
  </g>
}
function Persistence({p,t,compact,zh,counterpart}:SceneProps){
  const {w,h}=space(compact),a=filtration(p,t),pad=compact?71:80
  const other=counterpart??p,range=Math.max(a.end,Math.hypot(other.left!+other.right!,other.height!))
  const X=(v:number)=>pad+(w-2*pad)*v/range
  const g=plane(w,h,0,Math.max(p.left!+p.right!,other.left!+other.right!),0,Math.max(p.height!,other.height!),{top:49,bottom:.42*h,left:29,right:29,equal:true})
  const x=(i:number)=>g.X(a.points[i]!.x),y=(i:number)=>g.Y(a.points[i]!.y)
  const b=h*.87
  return <g>
    <Label x={w*.28} y={25} width={w*.5} text={(zh?'连通块 ':'Components ')+a.h0} size={18} id="components"/>
    <Label x={w*.735} y={25} width={w*.4} text={(zh?'洞 ':'Holes ')+a.h1} tone={blue} strong id="holes"/>
    {[...a.triangles,...a.edges].map(({vertices,at})=>{
      const shape=vertices.length===3,pts=vertices.map(i=>x(i)+','+y(i)).join(' ')
      return <g key={vertices.join('-')} {...spot('face'+vertices.join(''),vertices.join('–')+'　r = '+digits(at,5))}>
        {shape?<polygon points={pts} fill={teal} fillOpacity={.14}/>:<polyline points={pts} stroke={ink} strokeWidth={2} fill="none"/>}
      </g>
    })}
    {[0,1].map(i=>{
      const width=i?p.right!:p.left!,ready=t>=Math.max(width,p.height!),filled=t>=Math.hypot(width,p.height!)
      const color=i?warm:blue
      return <g key={i}>
        {ready&&!filled&&<polyline fill="none" stroke={color} strokeWidth={3.6}
          points={[i,i+1,i+4,i+3,i].map(j=>x(j)+','+y(j)).join(' ')}/>}
        {ready&&<Guide x={x(i)} y={y(i)} u={x(i+4)} v={y(i+4)} color={filled?teal:muted} width={filled?3:1.8} dash={!filled}/>}
      </g>
    })}
    {a.points.map((v,i)=><Pin key={i} x={x(i)} y={y(i)} id={'p'+i} word={i+'　('+digits(v.x,4)+', '+digits(v.y,4)+')'} r={5}/>)}
    {a.holes.map(({start,end},i)=>{
      const left=p.left===p.right?!i:end===Math.hypot(p.left!,p.height!)
      const cy=h*(.669+.096*i),color=start<=t&&end>t?left?blue:warm:muted
      return <g key={i} {...spot('bar'+i,'['+digits(start,6)+', '+digits(end,6)+')')}>
        <Guide x={X(start)} y={cy} u={X(end)} v={cy} color={color} dash={false} width={5}/>
        <circle cx={X(start)} cy={cy} r={5} fill={color}/>
        <circle cx={X(end)} cy={cy} r={5} fill={paper} stroke={color} strokeWidth={2.2}/>
        <Label x={X(start)/2} y={cy+5} width={X(start)-12} size={16} text={(left?zh?'左 ':'L ':zh?'右 ':'R ')+digits(start,5)} tone={color}/>
        <Label x={(w+X(end))/2} y={cy+5} width={w-X(end)-10} size={16} text={digits(end,5)} tone={color}/>
        {[start,end].map((value,j)=><Tap key={j} x={j?(w+X(end))/2:X(start)/2} y={cy} w={j?w-X(end):X(start)} h={.092*h} label={digits(value,6)} control="time" value={value}/>)}
      </g>
    })}
    <Guide x={X(0)} u={X(a.end)} y={b} v={b} dash={false}/>
    <Guide x={X(t)} u={X(t)} y={h*.617} v={b} color={warm}/>
    <Pin x={X(t)} y={b} id="r" word={'r = '+digits(t,6)} color={warm} r={8} outline/>
    <Drag control="time" cx={X(t)} cy={b} value={x=>(x-pad)*range/(w-2*pad)} label={zh?'距离上限':'Distance threshold'}/>
    <Label x={w/2} y={h-9} width={w-16} tone={warm} size={17}
      text={'r = '+digits(t,6)+(a.h1?(zh?'  ·  虚线尚未接通':'  ·  Dashed = not yet an edge'):'')}/>
  </g>
}
export const views:Record<string,ComponentType<SceneProps>>={
  idealclasses:Ideals,elliptic:Elliptic,bezout:Bezout,infinitesimal:Infinitesimal,persistence:Persistence,
}
