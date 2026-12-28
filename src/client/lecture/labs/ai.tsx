import type { ComponentType } from 'react'
import type { SceneProps } from './paper.js'
import { ink, blue, teal, warm, muted, faint, poly, Tag, Pin, Guide, Drag, spot, MathLine, useMark, waitingForMark, PlaceOnAxis, Arrow } from './paper.js'
import { clamp,fmt,tex } from '../../../model/lecture/labs/lab-kit.js'
import { niceTop,digits } from '../../../model/lecture/physics/controls.js'
import { gradientScale,atMinimum,soften,descent,attend,filterAt,chain } from '../../../model/lecture/labs/ai.js'

function Gradient({p,t,zh,compact,counterpart}:SceneProps){
  const mark=useMark(),hidden=waitingForMark(mark),a=descent(p,t)
  const w=compact?400:640,base=compact?294:228,ox=w/2
  const values=counterpart?[...a.xs,...descent(counterpart,t).xs]:a.xs
  const bound=niceTop(Math.max(gradientScale(p).max,...values.map(Math.abs))),scale=(ox-47)/bound
  const X=(v:number)=>ox+scale*v,Y=(v:number)=>base-(base-51)*(v/bound)**2
  const mine=mark?.value??0
  return <g>
    <Guide x={ox} y={32} u={ox} v={base} color={muted} dash={false}/>
    <Guide x={30} y={base} u={w-30} v={base} color={muted} dash={false}/>
    {[-bound,0,bound].map(v=><Tag key={v} x={X(v)} y={base+23} size={17} color={muted}>{digits(v,4)}</Tag>)}
    <Tag x={w-18} y={base+5}>x</Tag>
    <MathLine x={ox} y={22} w={210} math="L(x)=x^2/2"/>
    <polyline points={poly(160,f=>{const z=bound*(2*f-1);return [X(z),Y(z)]})} fill="none" stroke={ink} strokeWidth={2.4} {...spot('loss','L(x) = x²/2','line')}/>
    {a.xs.slice(1).map((z,i)=>{
      const prev=a.xs[i]!,latest=i===a.step-1
      return <g key={i} opacity={latest?1:.4} {...spot('step'+i,`x = ${fmt(z)}, L = ${fmt(z*z/2)}`,'line')}>
        <Arrow x1={X(prev)} y1={Y(prev)} x2={X(z)} y2={Y(z)} color={blue} width={latest?2.8:1.6} dashed/>
        <circle cx={X(z)} cy={Y(z)} r={latest?6:3} fill={blue}/>
      </g>
    })}
    <Pin x={X(p.start!)} y={Y(p.start!)} id="start" word={'x₀ = '+p.start} color={teal} outline r={7}/>
    {!hidden&&a.step>0&&<Guide x={X(a.x)} y={Y(a.x)} u={X(a.x)} v={base} color={blue} width={2}/>}
    {mark&&(mark.set||mark.value!==undefined)&&<g data-mark="">
      <Guide x={X(mine)} y={36} u={X(mine)} v={base} color={warm} width={2.5}/>
      <Pin x={X(mine)} y={Y(mine)} id="idea" word={mark.describe(mine)} color={warm} outline r={8}/>
    </g>}
    {mark?.phase==='done'&&<circle data-answer="" cx={X(a.x)} cy={Y(a.x)} r={5} fill={blue}/>}
    {!mark&&<Tag x={ox} y={base+62} color={teal} size={17}>{atMinimum(p)
      ?zh?'起点 0 就在最低点，斜率是 0，不会动':'Start 0 is the minimum: slope 0, no movement'
      :<>{zh?'起点':'Start'} {fmt(p.start!)}　{zh?'学习率':'Rate'} {fmt(p.rate!)}</>}</Tag>}
    <PlaceOnAxis x={28} y={39} width={w-56} height={base-12} zero={ox} unit={scale}/>
    <Drag cx={X(p.start!)} cy={Y(p.start!)} control="start" at="start" value={xx=>(xx-ox)/scale}/>
  </g>
}
function Temperature({p,t,zh,compact,focus,rulers}:SceneProps){
  const a=soften(p,t),w=compact?400:640,d=(w-22)/3,X=(i:number)=>11+d*(i+.5)
  const base=compact?333:266,h=base-152,top=compact?97:81
  const letters='ABC'
  const bound=niceTop(Math.max(4,...(rulers?.filter(c=>c.key.startsWith('logit')).map(c=>Math.max(Math.abs(c.min),c.max))??[]),
    Math.abs(p.logitA!),Math.abs(p.logitB!),Math.abs(p.logitC!)))
  const k=d*.34/bound
  return <g>
    <MathLine x={w/2} y={24} w={250} math={tex`T=${fmt(a.tau,2)}`}/>
    <Guide x={26} y={base} u={w-26} v={base} color={muted} dash={false}/>
    <Guide x={26} y={base-h} u={w-26} v={base-h} color={faint}/>
    {a.probs.map((v,i)=>{
      const x=X(i),y=base-h*v,letter=letters[i]!, key='logit'+letter,score=p[key]!,color=i===0?blue:i===1?teal:warm
      const title=`${letter} · logit = ${score}, p = ${fmt(v,5)}`
      const active=!focus||focus==='prob'+letter||focus==='sum'
      return <g key={key}>
        <Tag x={x} y={top-18} size={17}>{letter}　{fmt(score)}</Tag>
        <Guide x={x-bound*k} y={top} u={x+bound*k} v={top} dash={false} color={muted}/>
        <Pin x={x+score*k} y={top} id={key} word={title} color={color} outline r={6}/>
        <g opacity={active?1:.56} {...spot('p'+letter,title)}>
          <rect x={x-d*.21} y={y} width={d*.42} height={v*h} fill={color} fillOpacity={.15} stroke={color} strokeWidth={2}/>
          {(!focus||focus==='sum')&&<Tag x={x} y={y-12} color={color} strong size={18}>{v<.0001?'<0.01':v>.9999?'>99.99':fmt(100*v,2)}%</Tag>}
          <Tag x={x} y={base+27} color={color} strong>{letter}</Tag>
        </g>
        <Drag cx={x+score*k} cy={top} control={key} value={xx=>(xx-x)/k} r={19}/>
      </g>
    })}
    <Tag x={w/2} y={base+(compact?59:47)} color={muted} size={16}>{zh?'上面是分数，柱高是概率':'Scores above · bar height is probability'}</Tag>
  </g>
}
function Attention({p,t,zh,compact,rulers}:SceneProps){
  const a=attend(p,t),w=compact?400:640,h=compact?400:320
  const y=compact?152:125,dy=compact?77:63
  const rail=rulers?.find(c=>c.key==='query'),lo=rail?.min??-30,hi=rail?.max??30
  const x=[w*.12,w*.38,w*.66,w*.88],start=w*.18,end=w*.82,s=(end-start)/(hi-lo)
  const title=zh?['键 k',a.step<2?'分数':'权重','值 v','贡献']:['Key',a.step<2?'Score':'Weight','Value','Part']
  return <g>
    <Tag x={w/2} y={27} color={teal} strong>{zh?'查询':'Query'} q = {fmt(p.query!)}</Tag>
    <Guide x={start} y={52} u={end} v={52} dash={false}/>
    <Tag x={start-27} y={57} color={muted} size={16}>{digits(lo)}</Tag><Tag x={end+29} y={57} color={muted} size={16}>{digits(hi)}</Tag>
    <Pin x={start+s*(p.query!-lo)} y={52} id="query" word={'q = '+p.query} outline color={teal} r={7}/>
    {title.map((v,i)=><Tag key={i} x={x[i]!} y={y-38} color={muted} size={17}>{v}</Tag>)}
    {a.keys.map((v,i)=>{
      const row=y+i*dy,weight=a.weights[i]!,on=a.step===i+3,color=on?blue:ink
      return <g key={i}>
        <Tag x={x[0]!} y={row+6} id={'key'+i} word={`k = ${v}`} size={18}>{'ABC'[i]}　{fmt(v,2)}</Tag>
        {a.step>=1&&<Tag x={x[1]!} y={row+6} color={blue} id={'w'+i} word={a.step<2?'qk = '+fmt(a.scores[i]!):'α = '+fmt(weight,5)}>{a.step===1?fmt(a.scores[i]!):fmt(100*weight,1)+'%'}</Tag>}
        {a.step>=2&&<Guide x={x[1]!+w*.105} y={row} u={x[2]!-w*.065} v={row} width={1+weight*15} color={on?blue:muted} dash={false}/>}
        <Tag x={x[2]!} y={row+6} color={color} id={'val'+i} word={'v = '+a.values[i]}>{fmt(a.values[i]!,2)}</Tag>
        {a.step>=i+3&&<Tag x={x[3]!} y={row+6} size={17} color={color} strong={on} id={'part'+i} word={`${fmt(weight)} × ${a.values[i]} ≈ ${fmt(a.subtotal[i]!)}`}>{fmt(a.subtotal[i]!)}</Tag>}
        <Guide x={25} y={row+dy*.45} u={w-25} v={row+dy*.45} color={faint} dash={false}/>
      </g>
    })}
    <Tag x={w/2} y={h-19} color={muted} size={16}>{a.step<2?(zh?'用查询和键算分数':'Compute scores from q and k'):(zh?'线越粗，权重越大':'Thicker lines mean larger weights')}</Tag>
    <Drag cx={start+s*(p.query!-lo)} cy={52} control="query" value={xx=>(xx-start)/s+lo} r={22}/>
  </g>
}
export const views:Record<string,ComponentType<SceneProps>>={descent:Gradient,temperature:Temperature,attention:Attention}
function Kernel({p,t,zh,compact}:SceneProps){
  const a=filterAt(p,t),w=compact?400:640,x0=compact?27:53,top=compact?93:74,d=compact?41:43
  const output=compact?247:436
  const x=x0+(a.index%3)*d,y=top+Math.floor(a.index/3)*d
  const K=p.kind===0?'1 & -1 \\\\ 1 & -1':'0.25 & 0.25 \\\\ 0.25 & 0.25'
  const target=(u:number,v:number)=>.62*(Math.round(clamp((u-x0)/d-1,0,2))+3*Math.round(clamp((v-top)/d-1,0,2)))
  const vals=a.area.map(i=>fmt(a.input[i]!,2)),q=p.kind===0?`${vals[0]}-${vals[1]}+${vals[2]}-${vals[3]}`:tex`(${vals.join('+')})/4`
  return <g>
    <Tag x={x0+2*d} y={top-29} strong>{zh?'输入':'Input'}</Tag>
    <Tag x={output+1.5*d} y={top-29} strong color={blue}>{zh?'输出':'Output'}</Tag>
    {a.input.map((v,i)=>{
      const cx=x0+(i%4)*d,cy=top+Math.floor(i/4)*d
      return <g key={i} {...spot('input'+i,`X (${Math.floor(i/4)+1}, ${i%4+1}) = ${v}`)}>
        <rect x={cx} y={cy} width={d} height={d} fill={blue} fillOpacity={.39*v/Math.max(6,p.light!,p.dark!)} stroke={faint}/>
        <Tag x={cx+d/2} y={cy+d/2+6} size={String(v).length>3?14:17} strong={a.area.includes(i)}>{fmt(v,2)}</Tag>
      </g>
    })}
    <rect x={x} y={y} width={2*d} height={2*d} rx={4} stroke={blue} strokeWidth={3} fill="none"/>
    <path d={`M${x0+4*d+8} ${top+2*d}h${compact?34:36}m-9 -7l9 7-9 7`} stroke={muted} strokeWidth={2} fill="none"/>
    {a.outputs.map((v,i)=>{
      const cx=output+(i%3)*d,cy=top+(Math.floor(i/3)+.5)*d
      return <g key={i}>
        <rect x={cx} y={cy} width={d} height={d} fill={i===a.index?blue:'none'} fillOpacity={.13} stroke={i===a.index?blue:faint} strokeWidth={i===a.index?2.5:1}/>
        {i<a.index&&<Tag x={cx+d/2} y={cy+d/2+5} color={muted} size={16} id={'y'+i} word={'Y = '+v}>{fmt(v,2)}</Tag>}
        {i===a.index&&<Pin x={cx+d/2} y={cy+d/2} id="current" word={`Y (${Math.floor(i/3)+1}, ${i%3+1}) = ${fmt(v)}`} r={5}/>}
      </g>
    })}
    <MathLine x={compact?w/2:339} y={compact?296:125} w={compact?194:170} h={66} math={tex`K=\begin{pmatrix}${K}\end{pmatrix}`} size={16}/>
    <MathLine x={w/2} y={compact?361:285} w={w-14} h={54} math={tex`${q}=${fmt(a.out,3)}`} size={compact?16:19}/>
    <Drag cx={x+d} cy={y+d} control="time" value={target} r={d}/>
  </g>
}
function Back({p,t,zh,compact,rulers}:SceneProps){
  const a=chain(p,t),w=compact?400:640,dx=(w-70)/4,left=35+dx/2,X=(i:number)=>left+i*dx
  const y=compact?117:91,gy=y+(compact?110:92),bottom=compact?341:266
  const labels=['w','z','f','L'],vals=[p.weight!,a.z,a.f,a.loss],local=[p.x!,2*a.z,a.df],slopes=[a.dw,a.dz,a.df,1]
  const rail=rulers?.find(c=>c.key==='weight'),lo=rail?.min??-10,hi=rail?.max??10
  const scale=(w-132)/(hi-lo)
  const txt=(n:number)=>(Math.abs(n)>=1e4?digits(n,2):fmt(n,3)).replace('-','−')
  const step=7-a.step-1
  return <g>
    <MathLine x={w/2} y={32} w={w-12} math={tex`z=${fmt(p.x!)}w,\quad f=z^2,\quad L=(f${p.target!<0?'+':'-'}${fmt(Math.abs(p.target!))})^2/2`} size={compact?16:18}/>
    {labels.map((title,i)=>{
      const active=a.step>=i,back=a.step>=6-i,color=active?blue:muted,rev=step===i?warm:muted
      return <g key={i}>
        {i>0&&<Arrow x1={X(i-1)+dx*.34} y1={y} x2={X(i)-dx*.34} y2={y} color={active?teal:faint} width={2}/>}
        <Tag x={X(i)} y={y-28} color={color} strong>{title}</Tag>
        <Tag x={X(i)} y={y+6} size={16} color={color} strong id={'forward'+i} word={active?title+' = '+txt(vals[i]!):title}>{active?txt(vals[i]!):'?'}</Tag>
        <Guide x={X(i)} y={y+20} u={X(i)} v={gy-24} color={faint}/>
        {i<3&&back&&<Arrow x1={X(i+1)-dx*.34} y1={gy} x2={X(i)+dx*.34} y2={gy} color={warm} width={2}/>}
        {back&&<Tag x={X(i)} y={gy+6} color={rev} strong size={16} id={'grad'+i} word={`∂L/∂${title} = ${txt(slopes[i]!)}`}>{txt(slopes[i]!)}</Tag>}
      </g>
    })}
    <Tag x={w/2} y={(y+gy)/2+5} color={a.step>=3?warm:teal} size={17}>{a.step>=3?zh?'← 反向传梯度':'← Backward gradients':zh?'正向算数值 →':'Forward values →'}</Tag>
    {a.step>=4&&<MathLine x={w/2} y={gy+48} w={w-10} h={49} size={17}
      math={tex`\frac{\partial L}{\partial ${labels[step]}}=${fmt(slopes[step+1]!)}\times(${fmt(local[step]!)})`}/>}
    <Guide x={66} y={bottom} u={w-66} v={bottom} dash={false}/>
    <Pin x={66+(p.weight!-lo)*scale} y={bottom} id="w" word={'w = '+p.weight} outline color={teal}/>
    <Tag x={35} y={bottom+6} color={muted}>{digits(lo)}</Tag><Tag x={w-33} y={bottom+6} color={muted}>{digits(hi)}</Tag>
    <Tag x={w/2} y={bottom+34} color={muted} size={17}>{zh?'权重 w':'Weight w'}</Tag>
    <Drag cx={66+(p.weight!-lo)*scale} cy={bottom} control="weight" value={x=>lo+(x-66)/scale}/>
  </g>
}
views.convolution=Kernel
views.backprop=Back
