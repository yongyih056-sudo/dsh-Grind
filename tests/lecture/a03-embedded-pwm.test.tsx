// @vitest-environment jsdom
import {renderToStaticMarkup} from 'react-dom/server'
import {expect,it} from 'vitest'
import {Position} from '../../src/client/lecture/experiment/position.js'
import {Pwm} from '../../src/client/lecture/labs/embedded-pwm.js'
import {pwm,timer,countScale} from '../../src/model/lecture/labs/embedded-pwm.js'
import {checkModel,stopTime,tuned} from '../../src/model/lecture/physics/registry.js'
import {checkPrediction,comparePosition} from '../../src/model/lecture/physics/prediction.js'
import {lesson} from '../../tools/lessons/labs/cases.js'
import type {PhysicsAction} from '../../src/model/lecture/types.js'
import {checkSteps} from '../../src/model/lecture/check.js'
import {setup} from './lab-examples.js'

const p=setup('pwm')
const state=(at:string)=>pwm(p,stopTime({type:'physics',id:'p',model:'pwm',at},p,timer.spec))

it('EMB-2-A 计 0 和上限，相等的那一拍为低，回卷可以精确停住',()=>{
  expect(['start','before','edge','last','end'].map(k=>[state(k).count,state(k).level]))
    .toEqual([[0,1],[249,1],[250,0],[999,0],[0,1]])
  expect(state('end')).toMatchObject({ticks:1000,high:250,width:250,elapsed:1000,hz:1000,duty:25,period:1000})
  expect(pwm(p,249.99999999).level).toBe(1)
  expect(pwm(p,1250)).toMatchObject({count:250,level:0})
  expect(timer.spec.sharedEnd).toBe(true)
})

it('EMB-2-B/C 按实际双语课堂逐步调参。改比较值保留周期，改上限保留比较值与脉宽',()=>{
  for(const zh of [true,false]){
    const {steps}=lesson('pwm',zh)
    expect(checkSteps({steps,kind:'lesson',checkTex:()=>null,onBoard:new Map()})).toEqual([])
    const [given,...labs]=steps
    expect(given!.do?.type).toBe('write')
    let current=labs[0]!.do as PhysicsAction
    expect(checkPrediction(current)).toBeNull()
    expect(comparePosition(current,[1000],'zh').close).toBe(true)
    expect(comparePosition(current,[999],'zh').close).toBe(false)
    const scenes=labs.map(({do:act})=>{
      if(act?.type==='tune')current=tuned(current,act)
      expect(checkModel(current)).toEqual([])
      const q=setup('pwm',Object.fromEntries((current.params??[]).map(v=>[v.key,v.value])))
      return pwm(q,stopTime(current,q,timer.spec))
    })
    expect(scenes.at(-3)).toMatchObject({compare:750,top:999,count:750,level:0,period:1000,hz:1000,duty:75})
    expect(scenes.at(-2)).toMatchObject({compare:250,top:999,width:250,period:1000})
    expect(scenes.at(-1)).toMatchObject({compare:250,top:1999,width:250,period:2000,hz:500,duty:12.5})
  }
})

it('零比较、单拍、全高和非整微秒边沿均按整数计数核算',()=>{
  for(const clock of [.1,1.3,3,10])for(const top of [0,1,8,999])for(const compare of [0,1,top,top+1,2000]){
    const q={clock,top,compare},N=top+1
    let high=0
    for(let k=0;k<=N;k++){
      const a=pwm(q,k/clock)
      if(a.count!==k%N||a.level!==Number((k%N)<compare))throw Error(JSON.stringify({k,a}))
      if(k<N)high+=a.level
    }
    expect(pwm(q,0).high).toBe(high)
    expect(timer.moments(q,N/clock).every((m,i,v)=>!i||m.t>v[i-1]!.t)).toBe(true)
  }
  for(const [key,value] of [['top',2.5],['compare',-1],['clock',0]] as const)
    expect(checkModel({type:'physics',id:'a',model:'pwm',params:[{key,value}]})).not.toHaveLength(0)
})

it('猜拍数时隐藏实际结果，揭晓后保留学生的标记。阈值两侧的逐拍放大与输出同步',()=>{
  const frame=(phase:'place'|'done',t:number)=>{
    const node=document.createElement('div')
    node.innerHTML=renderToStaticMarkup(<Position.Provider value={{phase,axis:{...countScale(p),unit:''},timed:false,label:'ticks',describe:String,value:999}}>
      <svg><Pwm name="pwm" p={p} t={t} compact zh uid="pwm"/></svg>
    </Position.Provider>)
    return node
  }
  const hidden=frame('place',1000),a=frame('done',249),b=frame('done',250)
  expect(hidden.querySelector('[data-answer],[data-spot="level"],[data-spot="period"]')).toBeNull()
  expect(hidden.querySelector('[data-mark]')?.getAttribute('cx')).toEqual(a.querySelector('[data-mark]')?.getAttribute('cx'))
  expect(a.querySelector('[data-answer]')).toBeTruthy()
  expect(a.querySelector('[data-spot="tick2"]')!.getAttribute('data-name')).toContain('249 · 高')
  expect(b.querySelector('[data-spot="tick2"]')!.getAttribute('data-name')).toContain('250 · 低')
  expect(b.querySelector('[data-spot="level"]')!.textContent).toBe('低电平 0')
})
