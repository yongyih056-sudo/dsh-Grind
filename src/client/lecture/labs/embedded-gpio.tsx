import {gpio,toRail} from '../../../model/lecture/labs/embedded-gpio.js'
import {Arrow,Drag,Tag,Guide,Pin,spot,ink,blue,teal,warm,muted,paper,useMark,waitingForMark,type SceneProps} from './paper.js'
import {space} from './plot-paper.js'
import {Label,Options,Scale,Tap} from './step-paper.js'
import {Led,Contact} from './embedded-led.js'

function Inputs({w,p,zh}:{w:number;p:SceneProps['p'];zh:boolean}){
  const mode=p.mode?zh?'推挽输出':'Push-pull':zh?'引脚模式？':'Mode ?'
  const load=p.load?zh?'串 R · 供电足':'R · VDD OK':zh?'供电及限流？':'Supply + R ?'
  return <g>
    <Label x={w*.09} y={23} width={w*.17} text={zh?'锁存位':'Latch'} size={17} id="latch"/>
    <Options x={w*.18} y={23} w={w*.19} items={['0','1']} selected={p.bit!} control="bit"/>
    {(['mode','load'] as const).map((key,i)=>{
      const x=w*(i?.825:.515),text=i?load:mode
      return <g key={key}>
        <Label x={x} y={23} width={w*(i?.33:.268)} text={text} size={17} tone={p[key]?blue:muted} id={key}/>
        <Guide x={x-18} y={31} u={x+18} v={31} width={2} dash={!p[key]} color={p[key]?blue:muted}/>
        <Tap x={x} y={19} w={w*(i?.33:.265)} h={38} control={key} value={p[key]?0:1}
          label={p[key]?(zh?'清除':'Clear ')+text:i?zh?'确认串有限流电阻且供电足够':'Confirm series resistor and supply':
            zh?'确认推挽输出已使能且无复用':'Confirm push-pull GPIO'}/>
      </g>
    })}
  </g>
}

const railTone=(n:number|null)=>n===null?muted:n?warm:blue

export function Gpio({p,t,uid,zh,compact,pairHeight}:SceneProps){
  const mark=useMark(),hide=waitingForMark(mark),{w,h:normal}=space(compact)
  const h=pairHeight??normal,hi=h===400?82:62,lo=h-(mark?107:94),mid=(hi+lo)/2
  const left=w*.183,pin=w*.302,led=w*.521,res=w*.714,end=w*.896
  const a=gpio(p,t),drive=!hide&&a.step>=1?a.pin:null,far=!hide&&a.step>=2?a.other:null
  const wire=p.wire!,target=wire===2?hi:wire===1?lo:mid
  const direction=!hide&&a.step>=3?a.direction:null,done=!hide&&a.step===4
  const lit=done&&a.lit===true,flow=!!direction
  const prompt=a.step===0?zh?'锁存位由谁送到引脚？':'What drives the pin?':
    a.step===1?(zh?'引脚接到 ':'Pin tied to ')+toRail(drive):a.step===2?zh?'比较支路两端的电位':'Compare the branch terminals':
    a.same?zh?'两端等电位 · 0 A':'Same potential · 0 A':
    direction===1?zh?'电流流出引脚':'Pin sources current':zh?'电流流入引脚':'Pin sinks current'
  const status=a.lit===null?zh?'亮灭未定':'Undetermined':a.lit?zh?'LED 亮':'LED on':zh?'LED 灭':'LED off'
  const missing=!p.mode?zh?'确认推挽和引脚功能':'Check pin mode and mux':
    !wire?zh?'还须确定 LED 接线':'Check LED wiring':zh?'还须确认供电及限流':'Check supply and resistor'
  const tone=lit?'var(--lab-ochre)':done&&a.same?blue:ink
  return <g>
    <Inputs w={w} p={p} zh={zh}/>
    {[hi,lo].map((y,i)=>{
      const v=2-i,connected=wire===v,c=i?blue:warm,word=i?'GND':'VDD'
      return <g key={y}>
        <Tag x={8} y={y+5} anchor="start" size={16} strong color={c} id={'rail'+i} word={word}>{word}</Tag>
        <path d={`M${left} ${y}H${end}`} stroke={c} strokeWidth={2.3}/>
        <circle cx={left} cy={y} r={3.7} fill={c}/>
        <Contact x={left} from={y} to={mid} closed={drive===null?null:drive===1-i} zh={zh}/>
        <circle cx={end} cy={y} r={8} stroke={c} fill={paper} strokeWidth={2.4}/>
        {!connected&&<Tap x={end} y={y} w={47} h={40} control="wire" value={v} label={(zh?'接至 ':'Connect to ')+word}/>}
      </g>
    })}
    <path d={`M${left} ${mid}H${pin}`} stroke={railTone(drive)} strokeWidth={3}/>
    <circle cx={left} cy={mid} r={4} fill={railTone(drive)}/>
    <circle cx={pin} cy={mid} r={5.5} fill={paper} stroke={railTone(drive)} strokeWidth={3}/>
    <Tag x={pin} y={mid-14} strong size={16}>PIN</Tag>
    <Tag x={pin} y={mid+25} size={17} strong color={railTone(drive)} id="pin" word={'PIN = '+toRail(drive)}>{toRail(drive)}</Tag>
    <path d={`M${pin+6} ${mid}H${led-28}M${led+28} ${mid}H${res-19}M${res+19} ${mid}H${end}V${target}`}
      stroke={wire?ink:muted} strokeWidth={2.4} strokeDasharray={wire?undefined:'4 5'} fill="none"/>
    <Led x={led} y={mid} known={!!wire} reverse={wire===2} on={lit} zh={zh} id={uid+'dots'}/>
    <g {...spot('resistor',p.load?zh?'串联限流电阻':'Series resistor':zh?'限流条件未确认':'Series resistor unknown')}>
      <rect x={res-19} y={mid-8} width={38} height={16} rx={1} stroke={p.load?ink:muted} strokeWidth={2}
        fill={p.load?'var(--lab-sky)':paper} strokeDasharray={p.load?undefined:'4 4'}/>
      <Tag x={res} y={mid+25} color={p.load?ink:muted} size={17}>{p.load?'R':'R ?'}</Tag>
    </g>
    <circle cx={end} cy={mid} r={4} fill={railTone(far)}/>
    <Tag x={end+5} y={wire===2?mid+25:mid-14} size={16} strong color={railTone(far)} id="far" word={toRail(far)}>{toRail(far)}</Tag>
    <Pin x={end} y={target} id="wire" word={wire?toRail(a.other):zh?'接线未给':'Unknown wiring'} color={wire===2?warm:wire===1?blue:muted} r={6}/>
    <Drag cx={end} cy={target} r={21} control="wire" at="end" fixed value={(_,y)=>y<mid?2:1} label={zh?'支路右端':'Right terminal'}/>
    {flow&&<g {...spot('current',direction===1?zh?'电流流出 PIN':'Current out of pin':zh?'电流流入 PIN':'Current into pin')}>
      <Arrow x1={direction===1?pin+10:led-30} y1={mid} x2={direction===1?led-30:pin+10} y2={mid} width={3.5} color={teal}/>
      <Arrow x1={direction===1?res+23:end-6} y1={mid} x2={direction===1?end-6:res+23} y2={mid} width={3.5} color={teal}/>
      <Arrow x1={end} x2={end} y1={direction===1?mid+10:hi+14} y2={direction===1?lo-15:mid-9} width={3.5} color={teal}/>
      <Arrow x1={left} x2={left} y1={direction===1?hi+14:mid+12} y2={direction===1?mid-12:lo-14} width={3.5} color={teal}/>
    </g>}
    {!hide&&<g>
      <Label x={done?w*.35:w/2} y={lo+38} width={done?w*.66:w-20} size={18} text={a.lit===null&&a.step>0&&!(a.step===1&&drive!==null)?missing:prompt} id="reason" tone={flow?teal:ink}/>
      {done&&<Label x={w*.839} y={lo+38} width={w*.308} text={status} strong size={20} tone={tone} id="result"/>}
    </g>}
    {mark?<Scale w={w} y={h-44} n={2} start={1} answer={mark.phase==='done'?a.possible:-1}
      label={n=>n===1?zh?'1 种 · 能判断':'1 · Decidable':zh?'2 种 · 亮或灭':'2 · On or off'}/>:
      <Options x={5} y={h-16} w={w-10} items={zh?['接线未知','阳极接 PIN','阴极接 PIN']:['Unspecified','Anode to pin','Cathode to pin']} selected={wire} control="wire"/>}
  </g>
}
