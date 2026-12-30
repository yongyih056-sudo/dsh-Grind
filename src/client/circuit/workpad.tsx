import { useState } from 'react'
import type { ReactNode } from 'react'
import { copyCircuit, meter, num, partName, resistive, units } from '../../model/circuit/plan.js'
import type { Circuit, Part } from '../../model/circuit/plan.js'
import { measured, solveDC } from '../../model/circuit/solve.js'
import type { Solved } from '../../model/circuit/solve.js'
import { useLocale } from '../text.js'
import { Junction } from './junction.js'
import { Drawing } from './drawing.js'
import { addMeter, amend, connect, detach, moveMeter } from './connect.js'
import type { Change, Tool } from './connect.js'

export const edgeValue=(p:Part,s:Solved,zh:boolean)=>{
  const r=s.part[p.id]!
  const volts=num(r.volts)+' V',amps=num(r.amps)+' A'
  switch(p.kind){
    case 'ammeter':return amps
    case 'voltmeter':return volts
    case 'source':return (zh?'供电 ':'Supplies ')+num(s.total)+' A'
    case 'switch':return p.closed?(zh?'闭合 · ':'Closed · ')+amps:(zh?'断开 · ':'Open · ')+volts
    case 'lamp':return num(r.watts)+' W · '+num(Math.abs(r.amps))+' A'
    default:return num(Math.abs(r.amps))+' A · '+num(Math.abs(r.volts))+' V'
  }
}
const directory:[Tool,string,string][]=[
  ['wire','导线','Wire'],['resistor','电阻','Resistor'],['lamp','灯泡','Lamp'],['switch','开关','Switch'],
  ['ammeter','电流表','Ammeter'],['voltmeter','电压表','Voltmeter'],['source','电源','Source'],['remove','拆除','Remove'],
]
const button='dt2-dc-btn'
function Knob({part,base,change}:{part:Part;base:number;change:(v:number)=>void}){
  const zh=useLocale()==='zh'
  const [typing,type]=useState<string>()
  const volts=part.kind==='source',unit=volts?'V':'Ω',max=volts?1e6:1e9
  const value=part.value!,lo=1e-6
  const label=part.id+(zh?volts?' 电压':' 电阻':volts?' voltage':' resistance')
  const valid=(v:number)=>v>=lo&&v<=max
  const span=Math.min(max,Math.max(base*2,value*2,lo*10))
  const step=Math.max(lo,Math.pow(10,Math.floor(Math.log10(span))-2))
  const low=Math.min(base,Math.max(lo,step))
  return <>
    <div className="dt2-dc-knob">
      <input type="range" aria-label={label} min={low} max={span} step={step} value={value}
        onChange={e=>{type(undefined);change(Number(e.currentTarget.value))}}/>
      <input aria-label={label+(zh?' 精确值':' exact')} type="number" inputMode="decimal" min={lo} max={max} step="any"
        value={typing??value} onChange={e=>{
          const str=e.currentTarget.value
          type(str);if(valid(Number(str)))change(Number(str))
        }} onBlur={()=>{if(typing===undefined||valid(Number(typing)))type(undefined)}}/>
      <span>{unit}</span>
    </div>
    {typing!==undefined&&!valid(Number(typing))&&<p role="alert" className="dt2-dc-error">{zh?`请输入 0.000001 到 ${max}，图上仍是 ${value} ${unit}。`:`Enter 0.000001 through ${max}. The drawing still uses ${value} ${unit}.`}</p>}
  </>
}

function Delta({d,s,original,part}:{d:Circuit;s:Solved;original:Circuit;part:Part}){
  const zh=useLocale()==='zh',before=solveDC(original)
  if(!before.ok)return null
  const id=d.find?.id,v=measured(d,s),old=measured(original,before)
  const q=d.find?.quantity
  const total=zh?'总电流':'Supply'
  const changed=num(s.total)!==num(before.total)
  const changeAtTarget=old!==undefined&&v!==undefined&&id===original.find?.id&&num(old)!==num(v)
  if(meter(part)&&!changed&&!changeAtTarget){
    const note=part.kind==='ammeter'?(zh?'理想电流表内阻为 0。':'The ideal ammeter has zero resistance. '):
      (zh?'理想电压表不分走电流。':'The ideal voltmeter draws no current. ')
    return <p className="dt2-dc-tip">{note}{zh?`总电流仍是 ${num(s.total)} A。`:`The total is still ${num(s.total)} A.`}</p>
  }
  const fell=changed&&s.total<before.total&&v!==undefined&&old!==undefined&&v>old&&q==='current'&&!!id&&
    s.part[id]&&before.part[id]&&Math.abs(s.part[id]!.volts)>Math.abs(before.part[id]!.volts)
  return <div className="dt2-dc-changes">
    {changed&&<span>{total}　{num(before.total)} → <b>{num(s.total)} A</b></span>}
    {q&&id&&changeAtTarget&&
      <span>{id}　{num(old)} → <b>{num(v)} {units[q]}</b></span>}
    {fell&&<span>{zh?`${id} 两端从 ${num(Math.abs(before.part[id]!.volts))} 升到 ${num(Math.abs(s.part[id]!.volts))} V。`:
      `The voltage across ${id} rose from ${num(Math.abs(before.part[id]!.volts))} to ${num(Math.abs(s.part[id]!.volts))} V.`}</span>}
  </div>
}

/** 动手用的那一份：题目要藏的，动手时不藏。 */
function bare(original:Circuit):Circuit{
  const base=copyCircuit(original)
  delete base.hide
  return base
}
export function Workpad({original,close,back,focus,first,junction}:{original:Circuit;close:()=>void;back:string;focus?:string|undefined;first?:string|undefined;junction?:string|undefined}):ReactNode{
  const zh=useLocale()==='zh'
  const choose=(cn:string,en:string)=>zh?cn:en
  const [history,set]=useState<Circuit[]>(()=>{
    const base=bare(original)
    const pressed=base.parts.find(p=>p.id===first)
    return pressed?.kind==='switch'?[base,amend(base,pressed.id,{closed:!pressed.closed})]:[base]
  })
  const [id,pick]=useState(first??focus??original.find?.id)
  const [watched,watch]=useState(junction)
  const [running,run]=useState(true)
  const [moving,move]=useState(false)
  const [tool,select]=useState<Tool>()
  const [anchor,pin]=useState<string>()
  const [message,tell]=useState('')
  const d=history.at(-1)!,s=solveDC(d)
  const inspect=s.ok&&!tool&&!moving&&watched&&s.graph.dots.includes(watched)?watched:undefined
  const part=d.parts.find(p=>p.id===id)??d.parts.find(resistive)??d.parts[0]
  const [scale,rescale]=useState<number>()
  function update(c:Circuit){
    set(prev=>[...prev.slice(-39),c])
    tell('')
  }
  const hand=(next?:Tool)=>{watch(undefined);move(false);pin(undefined);select(next);tell('')}
  const swap=(edit:Change)=>{
    pin(undefined);rescale(undefined)
    if(edit.ok){watch(undefined);move(false);update(edit.circuit);if(edit.select)pick(edit.select)}
    else tell(edit.issue[zh?0:1])
  }
  function attach(q:string,r?:string){
    if(!tool)return
    const from=r?q:anchor,to=r??q
    if(from===to){pin(undefined);tell('');return}
    if(!from){pin(to);tell('');return}
    swap(connect(d,tool,from,to))
  }
  function tap(key:string){
    const p=d.parts.find(p=>p.id===key)
    if(!p)return
    if(moving&&part){swap(moveMeter(d,part,p));return}
    if(tool==='remove'){swap(detach(d,p.id));return}
    if(tool)return
    tell('');pick(key);rescale(undefined)
    if(p.kind==='switch')update(amend(d,key,{closed:!p.closed}))
  }
  const reset=()=>{
    tell('');move(false);pin(undefined);rescale(undefined)
    set(prev=>prev.length>1?prev.slice(0,-1):prev)
  }
  // 自己改成了什么样，写在图上，举手提问时带给导师。没动过、又撤回原样的不写
  const mine=JSON.stringify({circuit:d}),changed=mine!==JSON.stringify({circuit:bare(original)})
  const reference=part&&original.parts.find(q=>q.id===part.id)
  const toolNote=tool==='remove'?choose('点元件或线段拆下它。','Tap a part or a wire to remove it.'):
    anchor?choose(`已选 ${anchor}。再点同一行或列的另一端。`,`From ${anchor}, select a second pin in its row or column.`):
    choose('点两个接线端，或从一个拖到另一个。先点电源或电表的正端。','Tap two pins or drag between them. Start at + for sources and meters.')
  return <section className="dt2-dc dt2-dc-pad" data-dc-mode="try" {...(changed?{'data-own':mine}:{})} onKeyDown={e=>{if(e.key==='Escape'){if(tool||moving)hand();else close()}}}>
    <div className="dt2-dc-row">
      <button type="button" className={button} onClick={()=>hand(tool?undefined:'wire')} aria-pressed={!!tool}>{tool?choose('看读数','Read'):choose('改接线','Edit wiring')}</button>
      <button className={button} type="button" disabled={history.length===1&&!anchor} onClick={()=>{if(anchor)pin(undefined);else reset()}}>{choose('撤销','Undo')}</button>
      <button type="button" className={button} style={{marginInlineStart:'auto'}} onClick={close}>{back}</button>
    </div>
    {moving&&<div className="dt2-dc-builder">
      <span>{choose(`点要用 ${part!.id} 测量的电阻或灯泡。`,`Tap the lamp or resistor to measure with ${part!.id}.`)}</span>
      <button type="button" className={button} onClick={()=>hand()}>{choose('取消','Cancel')}</button>
    </div>}
    {!!tool&&<div className="dt2-dc-builder">
      <select aria-label={choose('接线工具','Wiring tool')} value={tool} onChange={e=>hand(e.currentTarget.value as Tool)}>
        {directory.map(([k,ch,en])=><option value={k} key={k}>{choose(ch,en)}</option>)}
      </select>
      <span>{toolNote}</span>
    </div>}
    <Drawing circuit={d} result={s.ok?s:undefined} paths={!tool} running={!tool&&!moving&&running}
      watch={inspect} {...(s.ok&&!tool&&!moving?{inspect:(at:string)=>watch(at===watched?undefined:at)}:{})}
      emphasis={tool||inspect?[]:moving?d.parts.filter(resistive).map(p=>p.id):part?[part.id]:[]} {...(!tool||tool==='remove'?{select:tap}:{})}
      {...(tool==='remove'?{wire:(i:number)=>swap(detach(d,i))}:tool?{connect:attach,anchor}:{})}/>
    {s.ok&&inspect&&<Junction d={d} s={s} at={inspect} close={()=>watch(undefined)}/>}
    {(message||!s.ok)&&<p className="dt2-dc-error" role="alert">{message||(!s.ok&&s.issue[zh?0:1])}</p>}
    {tool&&<div className="dt2-dc-row">
      <button type="button" className={button} aria-pressed={tool==='remove'} onClick={()=>hand(tool==='remove'?'wire':'remove')}>{tool==='remove'?choose('接导线','Wire'):choose('拆除','Remove')}</button>
      <button type="button" className={button} onClick={()=>{
        const source=d.parts.find(q=>q.kind==='source')
        update({parts:source?[{...source}]:[]});hand('wire')
      }}>{choose('只留电源重接','Keep supply only')}</button>
    </div>}
    {!tool&&!moving&&part&&<>
      <div className="dt2-dc-row" aria-live="polite">
        <strong>{part.id} · {partName(part,zh)}</strong>
        {s.ok&&<b className="dt2-dc-value" data-dc-reading={part.id}>{edgeValue(part,s,zh)}</b>}
        <button className={button} type="button" onClick={()=>run(!running)}>{running?choose('停住标记','Pause markers'):choose('播放标记','Show flow')}</button>
      </div>
      {part.value!==undefined&&<Knob key={part.id+part.kind} part={part} base={scale??reference?.value??part.value}
        change={v=>{if(!reference&&scale===undefined)rescale(part.value);if(v!==part.value)update(amend(d,part.id,{value:v}))}}/>}
      <div className="dt2-dc-row">
        {resistive(part)&&<>
          <button type="button" className={button} onClick={()=>swap(addMeter(d,part,'ammeter'))}>{choose('串入电流表','Insert ammeter')}</button>
          <button type="button" className={button} onClick={()=>swap(addMeter(d,part,'voltmeter'))}>{choose('并接电压表','Add voltmeter')}</button>
        </>}
        {part.kind==='switch'&&<button type="button" className={button} onClick={()=>tap(part.id)}>{part.closed?choose('断开','Open'):choose('闭合','Close')} {part.id}</button>}
        {meter(part)&&<button type="button" className={button} onClick={()=>{move(true);tell('')}}>{choose('换个测点','Move meter')}</button>}
        {(meter(part)||part.kind==='source')&&<button className={button} type="button" onClick={()=>update(amend(d,part.id,{a:part.b,b:part.a}))}>{choose('对调正负端','Reverse polarity')}</button>}
      </div>
      {!inspect&&(s.ok&&history.length>1?<Delta d={d} s={s} original={original} part={part}/>:<p className="dt2-dc-tip">{choose('点元件读数，点开关切换。箭头表示电流方向。','Tap a part to measure or a switch to toggle. Arrows show conventional current.')}
        {s.ok&&!!s.graph.dots.length&&choose('点圆圈里的接点，看电流往哪儿分。',' Tap a circled junction to follow the split.')}</p>)}
    </>}
    {!part&&!tool&&<p className="dt2-dc-tip">{choose('点「改接线」放入元件。','Choose Edit wiring to place components.')}</p>}
  </section>
}
