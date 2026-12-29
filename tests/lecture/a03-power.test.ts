import { it, expect } from 'vitest'
import { flowBalance, anglePower, powerRoots, swing } from '../../src/model/lecture/labs/powersystem.js'
import { checkModel, experimentFacts, modelOf, settings } from '../../src/model/lecture/physics/registry.js'
const p=(model:string)=>settings(modelOf(model)!,{type:'physics',id:'q',model})

it('PS-1 · 交换方向不能靠猜。按送出、受入两种解各自核残差',()=>{
  const a=p('gridbalance')
  expect(flowBalance({...a,tie:0,loss:0}).required).toBe(35)
  expect(flowBalance({...a,tie:0}).required).toBe(38)
  expect(flowBalance(a)).toMatchObject({required:null,residual:null,whenIn:30,whenOut:46})
  expect(flowBalance({...a,direction:1,second:46}).residual).toBe(0)
  expect(flowBalance({...a,direction:2,second:30}).residual).toBe(0)
  expect(flowBalance({...a,direction:2,first:89}).required).toBe(-4)
})

it('PS-2 · 同一基准只乘一次。反求覆盖区间端点、极大值和无解',()=>{
  const a=p('powerangle')
  for(const sign of [-1,1]){
    expect(anglePower(a,30*sign).pu).toBeCloseTo(sign,12)
    expect(anglePower(a,30*sign).mw).toBeCloseTo(sign*100,12)
  }
  const roots=powerRoots(a)
  expect(roots[0]).toBeCloseTo(30,12)
  expect(roots[1]).toBeCloseTo(150,12)
  for(const deg of roots)expect(anglePower(a,deg).mw).toBeCloseTo(100,10)
  const q={type:'physics' as const,id:'p',model:'powerangle',params:[{key:'inverse',value:1}]}
  const halfway=experimentFacts({...q,at:'half'})
  expect(halfway).toContain('Roots found=30°')
  expect(halfway).not.toContain('150°')
  expect(experimentFacts({...q,at:'end'})).toContain('Roots found=30° / 150°')
  expect(powerRoots({...a,target:0})).toEqual([0,180])
  expect(powerRoots({...a,target:200})).toEqual([90])
  expect(powerRoots({...a,target:201})).toEqual([])
  expect(checkModel({type:'physics',model:'powerangle',id:'p',params:[{key:'reactance',value:0}]})).toHaveLength(1)
})

it('PS-3 · 初值连续。增减负荷斜率相反，减半 H 只让斜率翻倍',()=>{
  const a=p('inertiaresponse')
  for(const [step,inertia,slope,f] of [[20,5,-.1,49.99],[-20,5,.1,50.01],[20,2.5,-.2,49.98],[0,2,0,50]] as const){
    const q={...a,step,inertia}
    expect(swing(q,0).f).toBe(50)
    expect(swing(q,0).slope).toBeCloseTo(slope,12)
    expect(swing(q,.1).f).toBeCloseTo(f,12)
  }
  const action={type:'physics',model:'inertiaresponse',id:'i',at:'end'} as const
  expect(experimentFacts(action)).toContain('Nadir and steady state=not determined')
  expect(checkModel({...action,at:1}).join()).toContain('0.1')
})
