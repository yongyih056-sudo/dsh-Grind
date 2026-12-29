import { anglePower, flowBalance, powerRoots, rootText, sweptAngle, swing } from '../../../model/lecture/labs/powersystem.js'
import { clamp, fmt } from '../../../model/lecture/labs/lab-kit.js'
import { digits, niceTop } from '../../../model/lecture/physics/controls.js'
import { Drag, Guide, Tag, blue, faint, ink, muted, paper, poly, spot, teal, warm, type SceneProps } from './paper.js'
import { Label, Tap } from './step-paper.js'

const num=(n:number,d=4)=>digits(n,Math.max(4,d))
const signed=(n:number)=>(n>0?'+':'')+num(n,5)

function Balance(v:SceneProps){
  const {p,zh,compact,t,trying}=v,w=compact?400:640,h=compact?400:320
  const a=flowBalance(p),flow=a.signed
  const left=compact?24:46,width=w-2*left,TY=compact?104:88,SY=compact?212:184
  const need=a.local+Math.max(0,flow??0),supply=p.first!+p.second!+Math.max(0,-(flow??0))
  const sibling=v.counterpart
  const end=niceTop(Math.max(need,supply,a.local+p.tie!,p.first!+p.tie!,1,
    sibling?sibling.first!+sibling.second!+sibling.tie!:0,sibling?sibling.demand!+sibling.loss!+sibling.tie!:0))
  const len=(q:number)=>width*q/end,bar=compact?23:26
  const dest=left+len(need),from=left+len(supply)
  const arrow=flow===null?'?':flow===0?'–':flow>0?'→':'←'
  const title=zh?'本区':'Area',head=zh?'外区':'Outside'
  const second=zh?'2 号机':'Unit 2'
  const out=zh?'外送':'export',inside=zh?'受入':'import'
  const note=a.required===null?(zh?'交换方向没给，先保留两种结果。':'Direction missing. Keep both cases.'):
    a.required<0?(zh?'输入过多，需要吸收功率。':'Excess input. Absorption needed.'):
      a.residual===0?(zh?'两端对齐，发电和受入刚好够用。':'Both bars end together. Power balances.'):
        a.residual!>0?(zh?'试调后多出 ':'Trial surplus ')+num(a.residual!)+' MW':(zh?'试调后还差 ':'Trial shortfall ')+num(-a.residual!)+' MW'
  const draw=(x:number,y:number,q:number,color:string,label:string)=>(
    <g {...spot('bar-'+label,label+' '+fmt(q)+' MW')}>
      {q>0&&<rect x={x} y={y} width={len(q)} height={bar} rx={2} fill={color} stroke={paper} strokeWidth={1.5}/>}
    </g>)
  const gen=p.first!+Math.max(0,-(flow??0))
  const controls=zh?['方向未知','外送','受入']:['Unknown','Export','Import']
  const choice=p.tie?controls[p.direction!]!:(zh?'无交换':'No transfer')
  return <g data-engineering="gridbalance">
    <g {...spot('boundary',choice+' '+fmt(p.tie!)+' MW')}>
      <Tag x={left} y={29} anchor="start" color={ink} strong>{title}</Tag>
      <Tag x={w-left} y={29} anchor="end" color={ink} strong>{head}</Tag>
      <Label x={w/2} y={29} width={w-2*left-135} text={choice+'  '+fmt(p.tie!)+' MW  '+arrow} strong tone={flow===null?warm:ink} size={19}/>
    </g>
    <Label x={w/2} y={TY-14} width={width+28} text={[(zh?'用电 ':'Load ')+fmt(p.demand!), (zh?'损耗 ':'Loss ')+fmt(p.loss!),
      flow!==null&&flow>0?out+' '+fmt(flow):''].filter(Boolean).join('  +  ')+' MW'} id="uses" size={18}/>
    {draw(left,TY,p.demand!,blue,zh?'负荷':'Demand')}
    {t>=1&&draw(left+len(p.demand!),TY,p.loss!,warm,zh?'损耗':'Loss')}
    {t>=2&&flow!==null&&flow>0&&draw(left+len(a.local),TY,flow,teal,out)}
    {t>=2&&<path d={`M${dest} ${TY-6}V${SY-36}M${dest} ${SY-7}V${SY+bar+7}`} stroke={muted} strokeDasharray="4 4"/>}
    <Label x={w/2} y={SY-14} width={width+25} text={[(zh?'1 号机 ':'Unit 1 ')+fmt(p.first!),
      flow!==null&&flow<0?inside+' '+fmt(-flow):'',flow!==null?second+' '+fmt(p.second!):second+' ?'].filter(Boolean).join('  +  ')+' MW'} id="generation" size={18}/>
    {draw(left,SY,p.first!,blue,zh?'1 号机':'Unit 1')}
    {flow===null&&t>=2&&a.whenIn>=0&&[a.whenIn,a.whenOut].map((q,i)=>{
      const y=SY+(i+.5)*bar/2,u=left+len(p.first!),z=u+len(q),color=i?warm:teal
      return <g key={i} {...spot('possible-'+i,(i?out:inside)+' · '+second+' '+fmt(q)+' MW')}>
        <Guide x={u} u={z} y={y} v={y} color={color} width={3} dash={!i}/>
        <circle cx={z} cy={y} r={4} fill={i?color:paper} stroke={color} strokeWidth={2}/>
      </g>
    })}
    {t>=2&&flow!==null&&flow<0&&draw(left+len(p.first!),SY,-flow,teal,inside)}
    {flow!==null&&t>=2&&<>
      {draw(left+len(gen),SY,p.second!,ink,second)}
      <path d={`M${from} ${SY-4}v${bar+8}`} stroke={warm} strokeWidth={3}/>
      <circle cx={from} cy={SY+bar/2} r={8} fill={paper} stroke={warm} strokeWidth={3}/>
      <Drag control="second" cx={from} cy={SY+bar/2} fixed at="end" value={x=>(x-left)*end/width-gen}/>
    </>}
    {t>=2&&<Label x={w/2} y={h-79} size={20} width={w-20} strong id="dispatch"
      text={a.required===null?second+'  ·  '+inside+' '+fmt(a.whenIn)+' MW  ·  '+out+' '+fmt(a.whenOut)+' MW':
        (zh?'2 号机需要 ':'Unit 2 needs ')+fmt(a.required)+' MW'} tone={blue}/>}
    {t>=2&&<Label x={w/2} y={h-49} width={w-18} size={17} text={note} id="residual"/>}
    {trying&&controls.map((text,i)=>{
      const x=w*(i+.5)/3
      return <g key={i}>
        <Tag x={x} y={h-10} color={p.direction===i?blue:muted} strong={p.direction===i} size={17}>{text}</Tag>
        <Tap control="direction" value={i} x={x} y={h-16} w={w/3-12} h={33} label={text}/>
      </g>
    })}
  </g>
}

function Angle({p,t,zh,compact,trying,rulers}:SceneProps){
  const w=compact?400:640,h=compact?400:320,left=compact?33:58,right=w-left
  const answer=!!p.inverse,lo=answer?0:-180,a=sweptAngle(p,t),q=anglePower(p,a)
  const range=answer?Math.max(q.maxMW,p.target!):q.maxMW
  const origin=answer?h-122:(h-43)/2,r=(origin-62)/range
  const x=(deg:number)=>left+(deg-lo)/(180-lo)*(right-left),y=(mw:number)=>origin-r*mw
  const point=x(a),height=y(q.mw),target=y(p.target!),roots=powerRoots(p)
  const side=q.mw>0?(zh?'送出':'Export'):q.mw===0?(zh?'无交换':'No transfer'):(zh?'受入':'Import')
  const reading=answer?(zh?'目标 ':'Target ')+fmt(p.target!)+' MW':side+'   '+num(q.pu,5)+' pu'
  const value='δ = '+fmt(a,2)+'°   ·   '+num(q.mw,5)+' MW'
  const rule=answer?(zh?'全部交点  ':'All roots  ')+rootText(p,zh):
    q.mw===0?(zh?'相角差的正弦为 0。':'The sine of the angle is zero.'):
    q.mw>0?(zh?'发电机  →  母线':'Generator  →  bus'):(zh?'发电机  ←  母线':'Generator  ←  bus')
  const at=answer?target:height
  const atLimit=rulers?.find(n=>n.key==='target')
  return <g data-engineering="powerangle">
    <Label x={w/2} y={25} width={w-18} size={20} strong text={reading} id="power"/>
    <Guide x={left-9} u={right+9} y={origin} v={origin} color={muted} dash={false}/>
    <Guide x={x(0)} u={x(0)} y={46} v={answer?origin+5:y(-q.maxMW)-1} color={muted} dash={false}/>
    <Tag x={x(0)+(answer?8:-8)} y={54} anchor={answer?'start':'end'} size={15} color={muted}>MW</Tag>
    <Tag x={x(90)} y={y(q.maxMW)-10} color={blue} size={15} strong>{num(q.maxMW,5)}</Tag>
    <Guide x={x(90)} u={x(90)} y={origin} v={y(q.maxMW)} color={faint}/>
    <polyline points={poly(answer?180:360,z=>{const d=lo+(180-lo)*z;return [x(d),y(anglePower(p,d).mw)]})}
      fill="none" stroke={blue} strokeWidth={3.2}/>
    {(answer?[0,90,180]:[-180,-90,0,90,180]).map(d=><Tag x={x(d)+(d===0&&!answer?10:0)} y={origin+20} key={d} size={15} color={muted}>{d}°</Tag>)}
    {answer?<g {...spot('specified',reading)}>
      <Guide x={left} u={right} y={target} v={target} color={warm} width={2.4}/>
      {roots.filter(d=>a+1e-9>=d).map(d=><g key={d} {...spot('angle-'+d,fmt(d)+'° · '+fmt(p.target!)+' MW')}>
        <Guide x={x(d)} u={x(d)} y={target} v={origin} color={warm}/>
        <circle cx={x(d)} cy={target} r={6.5} fill={warm} stroke={paper} strokeWidth={1.5}/>
      </g>)}
      <rect x={right-9} y={target-6} width={19} height={12} rx={4} fill={paper} stroke={warm} strokeWidth={2.4}/>
      <Drag control="target" cx={right} cy={target} fixed at="end" value={(_,v)=>clamp((origin-v)/r,0,atLimit?.max??1e6)}/>
    </g>:<Guide x={x(0)} u={point} y={at} v={at} color={warm}/>}
    <Guide x={point} u={point} y={origin} v={height} color={ink}/>
    {(!answer||t<5)&&<circle cx={point} cy={height} r={7} fill={answer?paper:warm} stroke={answer?blue:paper} strokeWidth={2.4} {...spot('measured',value)}/>}
    {!answer&&<Drag control="angle" cx={point} cy={height} at="end" value={n=>lo+(180-lo)*(n-left)/(right-left)}/>}
    <Label x={w/2} y={h-72} text={answer&&t>=5?(zh?'求解范围  0°–180°':'Search interval  0°–180°'):value} width={w-16} size={18} tone={ink} id="point"/>
    <Label x={w/2} y={h-41} width={w-16} text={answer&&t<5?(zh?'已经扫到  ':'Found so far  ')+rootText(p,zh,a):rule} size={18} strong tone={answer?warm:muted} id="solutions"/>
    {trying&&(zh?['给定角度','反求角度']:['Set angle','Find all angles']).map((label,i)=>{
      const u=w*(i+.5)/2
      return <g key={i}>
        <Tag x={u} y={h-9} color={p.inverse===i?blue:muted} strong={p.inverse===i} size={17}>{label}</Tag>
        <Tap control="inverse" value={i} label={label} x={u} y={h-16} w={w/2-15} h={33}/>
      </g>
    })}
  </g>
}

function Inertia(v:SceneProps){
  const {p,t,zh,compact,rulers,counterpart}=v
  const w=compact?400:640,h=compact?400:320,L=compact?33:49,R=w-L,m=L+(R-L)*.25,x=m+clamp(t/.1)*(R-m)
  const a=swing(p,t),end=swing(p,.1),other=counterpart?swing(counterpart,.1):end
  if(end.f<=0)return <Label x={w/2} y={h/2} width={w-20} text={zh?'0.1 s 已超出起始切线的适用范围。':'0.1 s exceeds the scope of the initial tangent.'}/>
  const top=compact?87:73,zero=compact?248:206,amp=compact?49:37
  const rail=rulers?.find(c=>c.key==='step')
  const u=amp/Math.max(1,Math.abs(p.step!),Math.abs(rail?.min??0),Math.abs(rail?.max??0))
  // 固定一把参照尺。H 减半时线必须变陡，不能跟着新斜率把纵轴也放大一倍。
  const span=niceTop(Math.max(Math.abs(end.change),Math.abs(other.change),Math.max(p.nominal!,counterpart?.nominal??0)/2500))
  const scale=amp/span
  const yy=top-p.step!*u,now=zero-a.change*scale,Y=zero-end.change*scale
  const step=(zh?'负荷变化 ':'Load step ')+signed(p.step!)+' MW'
  const slope=(zh?'初始斜率 ':'Initial slope ')+signed(a.slope)+' Hz/s'
  const hz=fmt(a.f,7)+' Hz',time=fmt(t,5)+' s'
  return <g data-engineering="inertiaresponse">
    <Label x={w/2} y={21} width={w-18} text={step} size={19} id="load-step" strong tone={warm}/>
    <Guide x={L} y={top} u={R} v={top} color={faint}/>
    <Guide x={m} u={m} y={top-amp} v={zero+amp+5} color={ink}/>
    <path d={`M${L} ${top}H${m}V${yy}H${R}`} stroke={warm} fill="none" strokeWidth={3.5}/>
    <circle cx={R} cy={yy} r={8.5} fill={paper} stroke={warm} strokeWidth={2.8}/>
    <Drag control="step" cx={R} cy={yy} value={(_,y)=>(top-y)/u} fixed/>
    <Tag x={m-9} y={top+20} anchor="end" size={16} color={muted}>0 MW</Tag>
    <Label x={w*.602} y={compact?170:140} width={w*.72} text={slope} size={18} tone={blue} strong id="slope"/>
    <Guide x={L} u={R} y={zero} v={zero} color={muted}/>
    <Tag x={m-10} y={zero-13} anchor="end" size={16}>{fmt(p.nominal!)} Hz</Tag>
    {[-1,1].map(d=><g key={d}>
      <Guide x={m-5} u={R} y={zero-d*amp} v={zero-d*amp} color={faint}/>
      <Label x={(L+m)/2-2} y={zero-d*amp+4} width={m-L+24} size={14} tone={muted} text={fmt(p.nominal!+d*span,6)}/>
    </g>)}
    <path d={`M${L} ${zero}H${m}L${R} ${Y}`} fill="none" stroke={blue} strokeWidth={3.2}/>
    <circle cx={m} cy={zero} r={6.5} fill={paper} stroke={blue} strokeWidth={2.2}/>
    <path d={`M${x} ${top}V${now}`} stroke={muted} strokeDasharray="3 5" fill="none"/>
    <circle cx={x} cy={yy} r={5} fill={warm}/>
    <circle cx={x} cy={now} r={7} fill={blue} stroke={paper} strokeWidth={2} {...spot('tangent',time+' · '+hz)}/>
    <Drag control="time" cx={x} cy={now} value={u=>.1*(u-m)/(R-m)} label={zh?'查看起始切线上的时刻':'Read along the initial tangent'}/>
    <Tag x={m-3} y={zero+amp+20} size={16} color={muted}>0 s</Tag>
    <Tag x={R} y={zero+amp+20} size={16} color={muted}>0.1 s</Tag>
    <Label x={w/2} y={h-34} width={w-15} size={19} text={time+'   ·   '+hz} strong id="frequency"/>
    <Label x={w/2} y={h-7} width={w-16} size={16} tone={muted} text={zh?'只画初始切线，最低点和稳态还不能确定。':'Initial tangent only. Nadir and steady state are unknown.'}/>
  </g>
}
export const views={gridbalance:Balance,powerangle:Angle,inertiaresponse:Inertia}
