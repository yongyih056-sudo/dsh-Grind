// @vitest-environment jsdom
import {renderToStaticMarkup} from 'react-dom/server'
import {expect,it} from 'vitest'
import {Position} from '../../src/client/lecture/experiment/position.js'
import {Irq} from '../../src/client/lecture/labs/embedded-irq.js'
import {irq,interrupt} from '../../src/model/lecture/labs/embedded-irq.js'
import {checkModel,settings,stopTime,tuned} from '../../src/model/lecture/physics/registry.js'
import {comparePosition} from '../../src/model/lecture/physics/prediction.js'
import {checkSteps} from '../../src/model/lecture/check.js'
import {engineering} from '../../tools/lessons/labs/engineering/index.js'
import type {PhysicsAction} from '../../src/model/lecture/types.js'
import {setup} from './lab-examples.js'

const a=setup('irq'),b=setup('irq',{service:3}),c=setup('irq',{unmask:8,next:8})
const {spec}=interrupt

it('EMB-3-A 请求→挂起→响应→执行。第 4 拍末响应，当拍尚未执行处理程序',()=>{
  expect(irq(a,1.999)).toMatchObject({arrived:false,pending:false})
  expect(irq(a,2)).toMatchObject({pending:true,accepted:false})
  expect(irq(a,3.999)).toMatchObject({pending:true,accepted:false})
  expect(irq(a,4)).toMatchObject({pending:false,accepted:true,started:false,accept:4,first:5,back:null,resume:null})
  expect(irq(a,4.001)).toMatchObject({tick:5,started:true})
  expect(irq(a,100).time).toBe(5)
})

it('EMB-3-B 处理占第 5 至 7 拍，第 7 拍末返回，主程序从第 8 拍继续',()=>{
  for(let k=5;k<=7;k++)expect(irq(b,k-.5)).toMatchObject({tick:k,started:true,returned:false})
  expect(irq(b,7)).toMatchObject({returned:true,resumed:false,back:7,resume:8})
  expect(irq(b,7.001)).toMatchObject({tick:8,resumed:true})
  expect(irq({...b,service:1},5)).toMatchObject({back:5,resume:6,returned:true})
})

it('EMB-3-C 解除屏蔽同拍生效。缺少后续边界不猜测，指令中间解除则仍需等边界',()=>{
  expect(irq(c,4)).toMatchObject({masked:true,pending:true,accepted:false})
  expect(irq(c,7.999)).toMatchObject({masked:true,pending:true})
  expect(irq(c,8)).toMatchObject({masked:false,accepted:true,started:false,first:9})
  expect(irq(c,8.001)).toMatchObject({tick:9,started:true})
  expect(irq({...c,unmask:6},6)).toMatchObject({masked:false,pending:true,accepted:false,first:9})
  expect(irq({...a,request:4,unmask:4},4)).toMatchObject({arrived:true,masked:false,accepted:true,started:false})
  expect(irq({...c,next:0},8).first).toBeNull()
  expect(spec.sample({...c,next:0},8,true).issue).toContain('边界')
  expect(checkModel({id:'m',type:'physics',model:'irq',params:[{key:'unmask',value:8}]}).join('')).toContain('boundary')
})

it('逐拍检查到达与屏蔽各组合。关键帧按时序排列，同时发生的事件停一次',()=>{
  for(let request=1;request<=8;request++)for(let unmask=0;unmask<=8;unmask++){
    const p={...c,request,unmask,service:3}
    let pending=false,at=0
    for(let k=1;k<=8;k++){
      if(k===request)pending=true
      if(pending&&k>=unmask&&(k===4||k===8)){at=k;break}
    }
    const {accept,first,resume,end}=irq(p,0)
    expect([accept,first,resume]).toEqual([at,at+1,at+4])
    const marks=interrupt.moments(p,end)
    expect(marks.every(({t},i)=>t<=end&&(!i||t>marks[i-1]!.t))).toBe(true)
  }
})

it('中英讲稿从题设到先猜，三次切换都用同一模型，讲解焦点当拍可读',()=>{
  const course=engineering()
  for(const zh of [true,false])for(const [id,expected] of [
    // 总讲解在第 4 拍末同时指出右边的处理格。逐题讲解再停进格内，区分边界和占用时间。
    ['irq',[5,2,4,7,7.5,4,8,9]],
    ['EMB-3-A',[2,4,4.5]],
    ['EMB-3-B',[2,4,4.5,7,7.5]],
    ['EMB-3-C',[2,4,8,8.5]],
  ] as const){
    const {steps}=course.lesson(id,zh)
    expect(checkSteps({steps,kind:'lesson',checkTex:()=>null,onBoard:new Map()})).toEqual([])
    const [given,...labs]=steps
    expect(given!.do?.type).toBe('write')
    let current=labs[0]!.do as PhysicsAction
    if(id==='irq')for(const guess of [2,4,5])expect(comparePosition(current,[guess],zh?'zh':'en').close).toBe(guess===5)
    const frames=labs.map(({do:act})=>{
      if(act?.type==='tune')current=tuned(current,act)
      expect(checkModel(current)).toEqual([])
      const p=settings(spec,current),t=stopTime(current,p,spec)
      expect(spec.sample(p,t,zh).metrics[spec.focuses!.indexOf(current.focus!)]!.value).not.toBe('—')
      return t
    })
    expect(frames,id).toEqual(expected)
  }
})

it('先猜图不绘响应、返回或正确标记。不同运行阶段共用时钟和右边线',()=>{
  const frame=(phase:'place'|'done',p:typeof a,t:number)=>{
    const root=document.createElement('div')
    root.innerHTML=renderToStaticMarkup(<Position.Provider value={{phase,axis:{...interrupt.study.forecast!.scale(p),unit:''},timed:false,label:'tick',describe:String,value:2}}>
      <svg><Irq name="irq" p={p} t={t} compact zh uid="test"/></svg>
    </Position.Provider>)
    return root
  }
  const hidden=frame('place',c,9),shown=frame('done',c,9)
  expect(hidden.querySelector('[data-answer],[data-spot="accept"],[data-spot="first"],[data-spot="return"]')).toBeNull()
  expect(hidden.querySelector('[data-mark]')!.getAttribute('cx')).toBe(shown.querySelector('[data-mark]')!.getAttribute('cx'))
  expect(shown.querySelector('[data-answer]')).toBeTruthy()
  expect(shown.querySelector('[data-spot="first"]')!.textContent).toContain('9')
  expect(frame('done',b,7.5).querySelector('[data-spot="resume"]')!.textContent).toBe('8')
  const longest={...c,service:6}
  expect(interrupt.study.forecast!.scale(longest).max).toBe(15)
  expect(frame('done',longest,15).querySelector('[data-spot="first"]')!.textContent).toBe('9–14')
})
