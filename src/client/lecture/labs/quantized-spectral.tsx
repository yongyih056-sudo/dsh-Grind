import type {ComponentType} from 'react'
import {seriesLine,zeemanLine,bohrGHz} from '../../../model/lecture/labs/quantized-spectral.js'
import {digits} from '../../../model/lecture/physics/controls.js'
import { Tag, Guide, Pin, Drag, Arrow, spot, seq, blue, warm, teal, ink, muted, type SceneProps } from './paper.js'
import {space} from './plot-paper.js'
import {Label,Options,Tap} from './step-paper.js'

function Spectrum({p,t,compact,zh}:SceneProps){
  const {w,h}=space(compact),a=seriesLine(p,t),x0=36,x1=w-29,base=h*.675,X=(q:number)=>x0+(x1-x0)*q
  const list=seq(Math.min(5,10000-a.m)).map(i=>i+1+a.m)
  if(a.n>list.at(-1)!)list[list.length-1]=a.n
  const dense=seq(Math.min(128,a.u-a.m)).map(i=>i+a.m+1)
  if(a.u>dense.at(-1)!)dense.push(a.u)
  return <g>
    <Label x={w/2} y={h*.194} width={w-16} text={zh?'选上能级 n':'Select upper level n'} size={17} tone={muted}/>
    {list.map((n,i)=>{
      const x=w*(i+.5)/list.length
      return <g key={n}>
        <Tag x={x} y={h*.322} color={a.n===n?blue:ink}>{n}</Tag>
        {n===a.n&&<Guide x={x-15} y={h*.322+9} u={x+15} v={h*.322+9} color={blue} dash={false} width={3}/>}
        <Tap x={x} y={h*.322-6} w={w/list.length-2} h={42} control="upper" label={'n = '+n} value={n}/>
      </g>
    })}
    {a.invalid?<Label x={w/2} y={base} width={w-22} text={zh?'上能级必须高于下能级。':'Require upper > lower.'} tone={warm}/>:<g>
      <Guide x={x0} y={base} u={x1} v={base} dash={false} color={ink}/>
      {dense.map(n=><Guide key={n} x={X(a.fraction(n))} y={base-h*.206} u={X(a.fraction(n))} v={base} dash={false} width={a.u===n?3.6:1.6} color={a.u===n?blue:muted}/>)}
      {dense.slice(1).map((n,i)=>{
        if(n!==dense[i]!+1)return null
        const left=X(a.fraction(n-1)),right=X(a.fraction(n)),v=base-h*(.285+.065*(i%2))
        return <g key={n} {...spot('gap'+n,zh?'相邻线的频率间隔':'Frequency gap')}>
          <path d={`M${left} ${v+5}v-5H${right}v5`} fill="none" stroke={n===a.u?blue:teal} strokeWidth={2}/>
        </g>
      })}
      <Pin x={X(a.fraction(a.u))} y={base-h*.206} color={blue} id="wave" word={digits(a.lambda!,6)+' nm'}/>
      <Guide x={x1} y={base-h*.261} u={x1} v={base} color={warm}/>
      <Tag x={x0} y={base+26} anchor="start" size={16}>{zh?'频率从 0 起':'Frequency from 0'}</Tag>
      <Tag x={x1} y={base+26} anchor="end" size={16} color={warm}>{zh?'系限':'Series limit'}</Tag>
      <Label x={w/2} y={h*.892} width={w-14} text={a.u+' → '+a.m+'　·　'+digits(a.lambda!,7)+' nm'} tone={blue}/>
      {a.u-a.m>128&&<Label x={w/2} y={h-7} width={w-8} size={15} text={zh?'只画前 128 条和当前线。':'First 128 plus current line.'}/>}
    </g>}
  </g>
}
function Zeeman(props:SceneProps){
  const {p,t,zh,compact,counterpart}=props
  const {w,h}=space(compact),a=zeemanLine(p,t),end=zeemanLine(p,6)
  const neighbor=counterpart&&!counterpart.kind?zeemanLine(counterpart,6):end
  const edge=Math.max(end.split*1.4,end.split+p.width!*4,neighbor.split*1.4,neighbor.split+(counterpart?.width??p.width!)*4),X=(n:number)=>w*(.5+.411*n/edge)
  const y=h*.805,A=h*.181
  const level=(m:number)=>h*(.322-.078*m*a.split/edge)
  const mesh=[-edge,edge,...a.lines.flatMap(l=>seq(121).map(i=>l.offset+p.width!*(i-60)/10))].filter(x=>Math.abs(x)<=edge).sort((x,y)=>x-y)
  const tone=(m:number)=>m<0?warm:m===0?teal:blue
  const max=Math.max(.5,...mesh.map(a.profile)),drag=X(a.split)
  return <g>
    <Options x={0} y={21} w={w} control="kind" selected={p.kind!} items={zh?['正常塞曼','氢原子']:['Zeeman','Hydrogen']}/>
    {p.kind?<Spectrum {...props}/>:<g>
    <Options x={w*.1} y={h*.176} w={w*.8} control="line" selected={p.line!} items={['m = −1','m = 0','m = +1']} at="keep"/>
    {zeemanLine(p,6).invalid?<Label x={w/2} y={h/2} width={w-16} text={zh?'设定的磁场会使能级交叉，原模型停用。':'Level crossing. Model stopped.'} tone={warm}/>:<g>
      <Guide x={w*.14} y={h*.505} u={w*.86} v={h*.505} dash={false} color={ink} width={3}/>
      {a.lines.map((l,i)=>{
        const x=w*(.24+.26*i)
        return <g key={i} {...spot('energy'+i,'m = '+l.m+' · '+digits(l.wavelength!,7)+' nm')}>
          <Guide x={x-w*.104} y={level(l.m)} u={x+w*.104} v={level(l.m)} color={tone(l.m)} width={3} dash={false}/>
          <Arrow x1={x} y1={level(l.m)+4} x2={x} y2={h*.505-3} color={tone(l.m)} width={i===p.line?3.7:1.7} dashed={i!==p.line}/>
          <path d={`M${x} ${h*.52} L${X(l.offset)} ${y-A*l.weight/max}`} stroke={tone(l.m)}
            fill="none" strokeDasharray={l.weight?'3 4':'1 5'} opacity=".6" strokeWidth={1.6}/>
          {l.weight===0?<path d={`M${X(l.offset)-6} ${y-24}l12 12m0-12l-12 12`} stroke={warm} strokeWidth={3}/>:
            <polygon points={`${X(-edge)},${y} ${mesh.map(v=>[X(v),y-A*l.weight*Math.exp(-.5*((v-l.offset)/p.width!)**2)/max].join(',')).join(' ')} ${X(edge)},${y}`}
              fill={tone(l.m)} fillOpacity={i===p.line?.38:.2}/>}
          {l.weight>0&&<Guide x={X(l.offset)} y={y} u={X(l.offset)} v={y-A*l.weight/max} color={tone(l.m)} width={2.4}/>}
        </g>
      })}
      <Tag x={12} y={h*.45} anchor="start" color={muted} size={16}>{zh?'能级':'Levels'}</Tag>
      <Tag x={12} y={h*.586} anchor="start" color={muted} size={16}>{zh?'接收':'Signal'}</Tag>
      <Guide x={X(-edge)} y={y} u={X(edge)} v={y} color={muted} dash={false}/>
      <polyline points={mesh.map(v=>[X(v),y-A*a.profile(v)/max].join(',')).join(' ')} fill="none" stroke={ink} strokeWidth={2.4}
        {...spot('spectrum',(zh?'相邻频移 ':'Spacing ')+digits(a.split,7)+' GHz')}/>
      <Pin x={drag} y={y} id="split" r={8} color={blue} word={digits(a.split,6)+' GHz'} outline/>
      <Drag cx={drag} cy={y} fixed control="field" value={x=>1000*edge*(x-w*.5)/(bohrGHz*w*.411)} at="end"/>
      {[-1,0,1].map(i=><Tag key={i} x={X(i*edge)} y={y+23} size={16} anchor={i<0?'start':i>0?'end':'middle'} color={muted}>{digits(i*edge,4)+' GHz'}</Tag>)}
      <Label x={w/2} y={h-13} width={w-12} size={17} text={'m = '+a.active.m+'　·　'+digits(a.active.wavelength!,7)+' nm　·　'+digits(100*a.active.weight,4)+'%'} tone={tone(a.active.m)}/>
    </g>}
    </g>}
  </g>
}
export const lineViews:Record<string,ComponentType<SceneProps>>={zeeman:Zeeman}
