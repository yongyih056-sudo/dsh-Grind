import {blue,ink,muted,paper,seq,spot,Tag,warm} from './paper.js'
const indigo='var(--lab-print)',sky='var(--lab-sky)',gold='var(--lab-ochre)'

// 树脂罩内两根支架分开，芯片在阴极杯内，以细键合线接阳极。改变极性时连同支架一起翻转。
export function Led({x,y,reverse,known,on,zh,id}:{x:number;y:number;reverse:boolean;known:boolean;on:boolean;zh:boolean;id:string}){
  const rim=on?gold:indigo
  return <g transform={`translate(${x} ${y})`} {...spot('led',zh?'发光二极管':'LED')}>
    <defs>
      <pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">
        <circle cx="1" cy="1" r=".88" fill={rim}/>
      </pattern>
    </defs>
    {on&&<g stroke={gold} strokeWidth={2.5} data-lit="">
      {seq(5).map(i=><path key={i} transform={`translate(0 -32) rotate(${i*34-68})`} d={i%2?'M0 -24v-7':'M0 -24v-11'}/>)}
    </g>}
    <path d="M-19 -14V-33a19 19 0 0 1 38 0v19Z" stroke={rim} strokeWidth={2} fill={paper}/>
    <path d="M-18 -14V-33a18 18 0 0 1 36 0v19Z" fill={on?'#fbb82d':sky} opacity={on?.8:.53}/>
    <path d="M-5 -50Q17 -43 8 -14H18V-33Q16 -51 -5 -50" fill={`url(#${id})`} opacity=".55"/>
    {known?<g transform={reverse?'scale(-1 1)':undefined} strokeLinejoin="round">
      <path d="M-28 0H-10V-22L-6 -27M28 0H10V-24" fill="none" stroke={indigo} strokeWidth={3.3}/>
      <path d="M4 -29H16L13 -22H7Z" fill={indigo}/>
      <path d="M-6 -27Q-2 -43 10 -30" stroke={indigo} fill="none" strokeWidth={1.4}/>
      <rect x={6.4} y={-32} width={7} height={4} rx={1} fill={on?'#fff9d9':warm} stroke={indigo} strokeWidth={1}/>
    </g>:<g>
      <path d="M-28 0H-10V-13M28 0H10V-13" fill="none" stroke={muted} strokeWidth={2.5} strokeDasharray="4 4"/>
      <Tag x={0} y={-22} size={23} strong color={muted}>?</Tag>
    </g>}
    <path d="M-14 -33Q-14 -43 -5 -46" stroke="#fff" strokeWidth={3} opacity=".92" fill="none"/>
    <path d="M-22 -19H20L22 -13H-22Z" fill={on?'#fbd476':sky} stroke={rim} strokeWidth={1.7}/>
    {known&&[-1,1].map(side=>{
      const a=side===(reverse?1:-1)
      return <Tag key={side} id={a?'anode':'cathode'} word={a?zh?'A 阳极':'A · anode':zh?'K 阴极':'K · cathode'}
        x={side*15} y={23} color={ink} size={16} strong>{a?'A':'K'}</Tag>
    })}
  </g>
}

export function Contact({x,from,to,closed,zh}:{x:number;from:number;to:number;closed:boolean|null;zh:boolean}){
  const high=to>from,y0=from+.29*(to-from),y1=from+.69*(to-from)
  const color=closed?high?warm:blue:muted
  const side=high?zh?'上侧':'High side':zh?'下侧':'Low side'
  const name=side+(closed===null?' ?':closed?zh?'接通':' on':zh?'断开':' off')
  return <g {...spot(high?'upper':'lower',name)}>
    <path d={`M${x} ${from}V${y0}M${x} ${y1}V${to}`} fill="none" stroke={color} strokeWidth={2.5}/>
    <path d={`M${x} ${y1}L${x-(closed||closed===null?0:19)} ${y0}`} fill="none" stroke={color}
      strokeWidth={closed?4:2.5} strokeDasharray={closed===null?'3 5':undefined}/>
    {[y0,y1].map(y=><circle key={y} cx={x} cy={y} r={3.4} stroke={color} strokeWidth={2} fill={closed?color:paper}/>)}
    {closed===null&&<Tag x={x-17} y={(y0+y1)/2+5} size={16} color={muted}>?</Tag>}
  </g>
}
