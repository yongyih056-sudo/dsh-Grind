import { neutralSteps } from '../../../model/lecture/labs/machines.js'
import { clamp, fmt } from '../../../model/lecture/labs/lab-kit.js'
import { Arrow, Drag, Guide, Tag, blue, faint, ink, muted, paper, seq, spot, teal, warm, type SceneProps } from './paper.js'
import { Label } from './step-paper.js'

const colors=[blue,teal,warm]
const legs=['A','B','C']
export function Neutral(v:SceneProps){
  const {p,zh,t,compact}=v,w=compact?400:640,h=compact?400:320
  const s=neutralSteps(p,t),full=neutralSteps(p,4)
  const x1=compact?200:165,x2=compact?200:476
  const width=compact?242:220,height=compact?95:117
  const X=full.points.map(z=>z[0]),Y=full.points.map(z=>z[1])
  const lo=Math.min(...X),hi=Math.max(...X),bottom=Math.min(...Y),top=Math.max(...Y)
  // 让水平、竖直使用同一比例。指针保持按下时的映射，合成箭头才不会随手势改变角度。
  const scale=Math.min(width/(hi-lo||1),height/(top-bottom||1))
  const x0=x1-scale*(lo+hi)/2,y0=(compact?129:147)+scale*(top+bottom)/2
  const map=([x,y]:[number,number])=>[x0+scale*x,y0-scale*y] as const
  const nword=s.mag?fmt(s.mag)+' A  ∠ '+fmt(s.angle!,2)+'°':(zh?'0 A · 无方向':'0 A · no direction')
  const side=compact?333:252,start=x2-side/2,ty=compact?265:126
  const rail=v.rulers?.find(c=>c.key==='third')
  const high=Math.max(p.third!,rail?.max??0,1),length=side*p.third!/high
  const thirdText=zh?'同相三次谐波':'In-phase third harmonic'
  const arrowTime=clamp((t-3)*3,0,3),done=t>=4||(!s.third&&t>=3)
  const meterLabel=zh?'三只表读数':'Meter RMS'
  const meters=s.meters.map(q=>fmt(q,3)+' A').join('  ·  ')
  const noThird=!s.third&&!v.trying
  const member=zh?'基波相量':'Fundamental phasors'
  const total=zh?'中性线总有效值 ':'Neutral RMS '
  const knob=map(full.points[1])
  return <g data-engineering="neutralwire">
    <Label x={x1} y={24} width={compact?378:292} text={member+'   ·   '+(t>=3?nword:fmt(Math.hypot(...s.points[3]))+' A')} size={18} id="fundamental-sum" strong/>
    <Label x={x1} y={compact?49:52} width={compact?366:295}
      text={noThird?'A   0°   ·   B   −120°   ·   C   120°':legs.map((key,i)=>key+' '+fmt([p.ia!,p.ib!,p.ic!][i]!)+' A').join('   ·   ')} tone={muted} size={16}/>
    {seq(3).map(i=>{
      const [x,y]=map(s.points[i]!),[u,z]=map(s.points[i+1]!),color=colors[i]!
      const [a,b]=map(full.points[i]!),[c,d]=map(full.points[i+1]!)
      const label=legs[i]+' '+fmt([p.ia!,p.ib!,p.ic!][i]!)+' A  ∠ '+[0,-120,120][i]+'°'
      return <g key={i} {...spot('arrow-'+i,label)}>
        <Guide x={a} y={b} u={c} v={d} color={faint} width={2}/>
        {t>i&&<Arrow x1={x} y1={y} x2={u} y2={z} width={3.8} color={color}/>}
        {Math.hypot(c-a,d-b)>35&&<Tag x={(a+c)/2+[0,15,-15][i]!} y={(b+d)/2+(i?7:-9)} color={color} size={17} strong>{legs[i]}</Tag>}
      </g>
    })}
    <circle cx={x0} cy={y0} r={5} fill={ink} stroke={paper} strokeWidth={1.7}/>
    {t>=3&&(s.mag?<g {...spot('fundamental-resultant',nword)}>
      <path d={`M${x0} ${y0}L${x0+scale*s.x} ${y0-scale*s.y}`} stroke={paper} strokeWidth={6} fill="none"/>
      <Arrow x1={x0} y1={y0} x2={x0+scale*s.x} y2={y0-scale*s.y} color={ink} width={3.3} dashed/>
    </g>:<circle cx={x0} cy={y0} r={11} stroke={ink} fill="none" strokeDasharray="3 4" strokeWidth={2.2}/>)}
    {v.trying&&<circle cx={knob[0]} cy={knob[1]} r={7.5} stroke={blue} fill={paper} strokeWidth={3}/>}
    <Drag control="ia" fixed cx={knob[0]} cy={knob[1]} value={x=>(x-x0)/scale} at="end"/>
    {!compact&&<Guide x={320} u={320} y={26} v={207} color={faint}/>}
    <Label x={x2} y={compact?220:24} width={compact?372:284} text={noThird?meterLabel:thirdText} size={18} strong/>
    {noThird?<g>
      {s.meters.map((value,i)=>{
        const x=x2+(i-1)*(compact?114:96)
        return <g key={i} {...spot('meter-'+i,legs[i]+' · '+fmt(value,4)+' A')}>
          <Tag x={x} y={compact?258:103} color={colors[i]!} size={18} strong>{legs[i]}</Tag>
          <Label x={x} y={compact?285:140} width={92} text={fmt(value,3)+' A'} size={17}/>
        </g>
      })}
      <Label x={x2} y={compact?314:183} width={compact?344:293} size={16} tone={muted}
        text={zh?'电表读大小，看不出相角。':'RMS meters do not show phase.'}/>
    </g>:<>
    <Label x={x2} y={compact?244:64} width={compact?378:290} text={(zh?'每相 ':'Each ')+fmt(p.third!)+' A'} size={16} tone={muted}/>
    <Guide x={start} y={ty} u={start+side} v={ty} color={faint} dash={false} width={3}/>
    {seq(3).map(i=>{
      const x=start+i*length/3
      return <g key={i} {...spot('third-'+i,legs[i]+' · '+thirdText+' '+fmt(p.third!)+' A')}>
        <Arrow x1={x} y1={ty} x2={x+length/3*clamp(arrowTime-i)} y2={ty} color={colors[i]!} width={4}/>
      </g>
    })}
    {done&&<Label x={x2} y={compact?298:173} width={compact?354:285} text={fmt(p.third!)+' A × 3 = '+fmt(s.third)+' A'} strong id="third-total"/>}
    {v.trying&&<circle cx={start+length} cy={ty} r={7} stroke={ink} fill={paper} strokeWidth={2}/>}
    <Drag control="third" cx={start+length} cy={ty} value={x=>(x-start)*high/side} at="end" fixed/>
    </>}
    <Label x={w/2} y={h-47} width={w-32} size={23} strong tone={blue}
      text={done?total+fmt(s.rms,5)+' A':t>=3?(zh?'各个频率要分开算。':'Keep the frequencies separate.'):(zh?'首尾相接，看看终点在哪里。':'Join the arrows tip to tail.')} id="neutral-total"/>
    <Label x={w/2} y={h-13} width={w-24}
      text={done?(s.third?(zh?'电表 ':'Meters ')+meters:
        s.mag?(zh?'从起点到终点，就是回源的电流相量。':'Start to finish gives the return phasor.'):
          (zh?'基波闭合，且没有其他分量。':'The fundamental closes. No other frequencies.')):
        (zh?'相电流指向负载，中性线回源为正。':'Phase currents to load, neutral toward source.')} tone={muted} size={17}/>
  </g>
}
