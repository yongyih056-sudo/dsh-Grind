import {tokenDemo} from '../../../model/lecture/labs/learning.js'
import {fmt} from '../../../model/lecture/labs/lab-kit.js'
import { Tag, Guide, MathLine, Arrow, spot, seq, blue, teal, warm, ink, muted, faint, type SceneProps } from './paper.js'
import {Label,Options,Tap,ramp} from './step-paper.js'
import {space} from './plot-paper.js'

type TokensAt=ReturnType<typeof tokenDemo>
const gloss=['Apple','Banana','Cracker']
const gold='var(--lab-ochre)'

// 词界固定。只收拢本次选中的一对，后面的词仍在原来那一列。
function Parts({a,t,w,zh}:{a:TokensAt;t:number;w:number;zh:boolean}){
  const step=(w-12)/3,bw=Math.min(143,step-12)
  let start=0
  return <g>{a.types.map((word,j)=>{
    const x=6+step*(j+.5),before=start,joined=a.merged.includes(word)
    const active=a.merged.at(-1)===word&&t<4
    const gap=12-10*ramp(Math.max(0,Math.min(1,(t-j-.55)/.45)))
    const cells=a.parts.slice(start,start+(joined?1:2))
    start+=cells.length
    return <g key={j}>
      {!!j&&<Guide x={x-step/2} u={x-step/2} y={43} v={80} color={muted}/>}
      {cells.map((s,i)=>{
        const width=joined?bw:(bw-gap)/2,cx=joined?x:x+(i?.5:-.5)*(width+gap)
        const col=joined?blue:muted
        return <g key={i} {...spot('token'+(before+i),'token '+(1+before+i)+' · '+s)}>
          <rect x={cx-width/2} y={44} width={width} height={34} rx={6} fill={col} fillOpacity={joined?.11:.02}
            stroke={col} strokeWidth={active?2.8:1.6}/>
          <Tag x={cx} y={67} size={19} color={joined?col:ink} strong={joined}>{s}</Tag>
        </g>
      })}
      <Tap x={x} y={61} w={step-3} h={42} value={j+1} control="time"
        label={(zh?'合并到 ':'Merge through ')+(zh?word:gloss[j])}/>
    </g>
  })}</g>
}

function Corpus({a,w,compact,zh}:{a:TokensAt;w:number;compact:SceneProps['compact'];zh:boolean}){
  const step=(w-12)/3,done=a.merged.length
  const top=compact?152:134,dy=compact?32:24
  const msg=done===3?(zh?'每个词合成了一个 token':'Each word now takes one token'):
    (zh?'同频按首次出现合并，下一对是 '+a.types[done]:'First occurrence wins the tie · next '+a.types[done])
  return <g>
    <Label x={w/2} y={compact?275:229} width={w-13} text={msg} size={16} id="merge" tone={ink}/>
    {a.types.map((word,i)=>{
      const x=6+step*(i+.5),next=i===done
      return <g key={word}>
        <Label x={x} y={compact?112:104} width={step-4} size={16} strong={next}
          text={(zh?word:gloss[i])+' × 4'} tone={next?blue:muted}/>
        {a.corpus.filter(v=>v.word===word).map(({context},j)=>{
          const y=top+j*dy
          return <g key={j} {...spot('pair'+i+j,word+' · '+(zh?['甜','脆']:['Sweet','Crisp'])[context])}>
            {context?<rect x={x-33} y={y-6} width={12} height={12} stroke={gold} fill="none" strokeWidth={2}/>:
              <circle cx={x-27} cy={y} r={6} fill={blue}/>}
            <Tag x={x+11} y={y+6} size={16} color={ink}>{(zh?['甜','脆']:['Sweet','Crisp'])[context]}</Tag>
          </g>
        })}
      </g>
    })}
  </g>
}

function Vectors({a,w,compact,zh,cosine}:{a:TokensAt;w:number;compact:SceneProps['compact'];zh:boolean;cosine:boolean}){
  const ox=compact?39:95,oy=compact?246:205,r=compact?31:22
  const X=(j:number)=>ox+j*r,Y=(j:number)=>oy-j*r
  const mid=w*.733,apple=a.vectors[0]!,other=a.vectors[a.target]!
  const c=apple[a.target-1]!,n=apple[0]!**2+apple[1]!**2
  const angles=[apple,other].map(v=>Math.atan2(v[1]!,v[0]!)).sort((u,v)=>u-v)
  const arc=(f:number)=>X(1.28*Math.cos(f))+' '+Y(1.28*Math.sin(f))
  return <g>
    {seq(5).map(i=><g key={i}>
      <Guide x={X(i)} u={X(i)} y={oy} v={Y(4)} color={i?faint:muted} dash={!!i}/>
      <Guide x={ox} u={X(4)} y={Y(i)} v={Y(i)} color={i?faint:muted} dash={!!i}/>
      {i>0&&<Tag x={ox-17} y={Y(i)+5} size={15} color={muted}>{i}</Tag>}
      {(i===0||i===4)&&<Tag x={X(i)} y={oy+22} size={15} color={muted}>{i}</Tag>}
    </g>)}
    <circle cx={X(2)-(zh?12:22)} cy={oy+17} r={5} fill={blue}/>
    <Tag x={X(2)+7} y={oy+22} color={ink} size={16}>{zh?'甜':'Sweet'}</Tag>
    <rect x={ox-(zh?17:27)} y={Y(4)-23} width={10} height={10} stroke={gold} fill="none" strokeWidth={2}/>
    <Tag x={ox+7} y={Y(4)-13} color={ink} size={16}>{zh?'脆':'Crisp'}</Tag>
    <Guide x={X(apple[0]!)} y={Y(apple[1]!)} u={X(apple[0]!)} v={oy} color={blue}/>
    <Guide x={X(apple[0]!)} y={Y(apple[1]!)} u={ox} v={Y(apple[1]!)} color={blue}/>
    {[a.target,0].map((i,j)=>{
      const v=a.vectors[i]!,x=X(v[0]!),y=Y(v[1]!),col=i?teal:blue
      const name=(zh?a.types:gloss)[i]+'  ('+v.join(', ')+')'
      const row=(compact?116:105)+(1-j)*(compact?73:52)
      return <g key={i}>
        <Arrow x1={ox} y1={oy} x2={x} y2={y} color={col} dashed={!!i} width={i?5.4:2.9}/>
        <circle cx={x} cy={y} r={i?7:4} fill={i?'none':blue} stroke={col} strokeWidth={i?2.3:1.5}/>
        <Label x={mid} y={row} text={name} tone={col} size={17} width={w*.46} strong id={'vector'+i}/>
        {a.corpus.filter(d=>d.word===a.types[i]).map(({context},k)=>{
          const u=mid+26*(k-1.5),z=row+(compact?23:18)
          return context?<rect key={k} x={u-6} y={z-6} width={12} height={12} stroke={gold} fill="none" strokeWidth={2}/>:
            <circle key={k} cx={u} cy={z} r={6} fill={blue}/>
        })}
      </g>
    })}
    {cosine&&a.cosine<1&&<path d={'M'+arc(angles[0]!)+' A'+1.28*r+' '+1.28*r+' 0 0 0 '+arc(angles[1]!)}
      stroke={warm} strokeWidth={2.8} fill="none"/>}
    {cosine?<g {...spot('cos','cos θ = '+fmt(a.cosine,6))}>
      <MathLine x={mid} y={compact?250:211} w={w*.49} h={compact?58:56} size={16}
        math={'\\cos\\theta=\\dfrac{'+c+'}{\\sqrt{'+n+'}}'+(a.cosine===0||a.cosine===1?'=':'\\approx ')+fmt(a.cosine)}/>
    </g>:<Label x={mid} y={compact?252:215} width={w*.48} text={zh?'（甜，脆）':'(Sweet, Crisp)'} size={16} tone={muted}/>}
  </g>
}

export function Tokens({p,t,zh,compact}:SceneProps){
  const {w,h}=space(compact),a=tokenDemo(p,t),n=a.parts.length
  const tab=zh?['分字','计数','夹角']:['Split','Count','Angle']
  return <g>
    <Label x={w*.237} y={23} width={w*.463} size={17} strong id="tokens"
      text={(zh?'6 个字 → ':'6 chars → ')+n+(zh?' 个 token':' tokens')}/>
    {[0,4,5].map((v,i)=>{
      const x=w*(.565+i*.17),on=i===0?t<4:Math.floor(t)===v
      return <g key={v}>
        <Label x={x} y={23} width={w*.16} text={tab[i]!} tone={on?blue:ink} size={16} strong={on}/>
        {on&&<Guide x={x-14} u={x+14} y={30} v={30} color={blue} width={2.4} dash={false}/>}
        <Tap x={x} y={18} w={w*.165} h={35} control="time" value={v} label={tab[i]!}/>
      </g>
    })}
    <Parts a={a} t={t} w={w} zh={zh}/>
    {t<4?<Corpus a={a} w={w} compact={compact} zh={zh}/>:<Vectors a={a} w={w} compact={compact} zh={zh} cosine={t>=5}/>}
    <Label x={w*.22} y={h-59} text={zh?'苹果搭配甜的次数':'Apple with sweet'} width={w*.43} size={16}/>
    {seq(5).map(i=>{
      const x=w*(.49+i*.11),y=h-65,on=p.sweet===i
      return <g key={i}>
        {on&&<circle cx={x} cy={y} r={15} fill={blue} fillOpacity={.12} stroke={blue} strokeWidth={2}/>}
        <Tag x={x} y={y+6} size={17} color={on?blue:muted} strong={on}>{i}</Tag>
        <Tap x={x} y={y} w={w*.108} h={40} label={(zh?'甜 ':'Sweet ')+i} control="sweet" value={i} at="keep"/>
      </g>
    })}
    <Options x={6} w={w-12} y={h-18} items={zh?['对比香蕉','对比饼干']:['vs banana','vs cracker']} control="other" selected={p.other!}/>
  </g>
}
