// @vitest-environment jsdom
import {renderToStaticMarkup} from 'react-dom/server'
import {expect,it} from 'vitest'
import {Gpio} from '../../src/client/lecture/labs/embedded-gpio.js'
import {gpio,output,needPins} from '../../src/model/lecture/labs/embedded-gpio.js'
import {checkModel,settings,stopTime,tuned} from '../../src/model/lecture/physics/registry.js'
import {comparePosition} from '../../src/model/lecture/physics/prediction.js'
import {checkSteps} from '../../src/model/lecture/check.js'
import {lesson} from '../../tools/lessons/labs/cases.js'
import type {PhysicsAction} from '../../src/model/lecture/types.js'
import {setup} from './lab-examples.js'

const a=setup('gpio',{mode:1,load:1,bit:1,wire:1}),b:typeof a={...a,wire:2}

it('EMB-1-A/B 同样写 1，改变接线后从流出变为等电位。写 0 能从电源经 LED 流入引脚',()=>{
  expect(gpio(a,4)).toMatchObject({pin:1,other:0,direction:1,lit:true})
  expect(gpio(b,4)).toMatchObject({pin:1,other:1,direction:0,lit:false})
  expect(gpio({...a,bit:0},4)).toMatchObject({pin:0,other:0,direction:0,lit:false})
  expect(gpio({...b,bit:0},4)).toMatchObject({pin:0,other:1,direction:-1,lit:true})
  for(const p of [a,b,setup('gpio')]){
    const pair=output.study.compare!(p)
    expect(Object.keys(p).filter(k=>pair[k]!==p[k])).toEqual(['wire'])
  }
})

it('EMB-1-C 锁存位不是引脚实测值，补足模式、接线和负载前保留未定；等电位时无需假设电阻值',()=>{
  const p=setup('gpio')
  expect(gpio(p,4)).toMatchObject({pin:null,other:null,lit:null,possible:2})
  expect(needPins(p,true)).toContain('推挽')
  expect(needPins(p,true)).toContain('接线')
  expect(needPins(p,true)).toContain('供电')
  for(const k of ['wire','mode','load'])expect(gpio({...a,[k]:0},4).lit).toBeNull()
  expect(gpio({...b,load:0},4)).toMatchObject({same:true,lit:false,possible:1})
  expect(output.given!(p,false)).toBe('The output latch holds 1.')
  expect(output.feedback!(b,4,true)).toContain('电流为零')
  expect(output.feedback!({...a,wire:0},1,true)).toContain('VDD')
})

it('双语讲解先给条件再猜，逐步补足 B、切换 A，焦点有值且未知接线从未被默认接地',()=>{
  for(const zh of [true,false]){
    const {steps}=lesson('gpio',zh)
    expect(checkSteps({steps,kind:'lesson',checkTex:()=>null,onBoard:new Map()})).toEqual([])
    const [given,...labs]=steps
    expect(given!.do?.type).toBe('write')
    let current=labs[0]!.do as PhysicsAction
    expect(comparePosition(current,[2],zh?'zh':'en').close).toBe(true)
    expect(comparePosition(current,[1],zh?'zh':'en').close).toBe(false)
    const {spec}=output
    const scenes=labs.map(({do:act})=>{
      if(act?.type==='tune')current=tuned(current,act)
      expect(checkModel(current)).toEqual([])
      const p=settings(spec,current),t=stopTime(current,p,spec)
      expect(spec.sample(p,t,zh).metrics[spec.focuses!.indexOf(current.focus!)]!.value).not.toBe('—')
      return gpio(p,t)
    })
    expect(scenes.map(s=>s.lit)).toEqual([null,null,false,true,true,false,true])
  }
})

it('图上只有电流经过时出现箭头，亮灭结论在通路之后才显示',()=>{
  const frame=(p:typeof a,t=4)=>{
    const root=document.createElement('div')
    root.innerHTML=renderToStaticMarkup(<svg><Gpio name="gpio" p={p} t={t} compact zh uid="test"/></svg>)
    return root
  }
  for(const p of [b,setup('gpio'),{...a,bit:0},{...a,load:0}]){
    expect(frame(p).querySelector('[data-lit],[data-spot="current"]')).toBeNull()
  }
  expect(frame(a,2).querySelector('[data-lit],[data-spot="current"]')).toBeNull()
  expect(frame(a,3).querySelector('[data-spot="current"]')).toBeTruthy()
  expect(frame(a,3).querySelector('[data-lit]')).toBeNull()
  expect(frame(a).querySelector('[data-lit]')).toBeTruthy()
  expect(frame(b).querySelector('[data-spot="far"]')?.getAttribute('data-name')).toBe('VDD')
})
