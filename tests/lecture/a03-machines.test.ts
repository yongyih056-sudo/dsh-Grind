import { expect, it } from 'vitest'
import { crest, neutralState, neutralSteps, phaseFrame } from '../../src/model/lecture/labs/machines.js'
import { checkModel, experimentFacts } from '../../src/model/lecture/physics/registry.js'

it('EE-1 · 两个频率、两种相序取峰时刻，电压和为零',()=>{
  for (const hz of [50,60]) for (const reverse of [0,1]){
    const p={hz,reverse}
    expect(crest(p,1)).toBeCloseTo((reverse?2:1)/3/hz,12)
    expect(crest(p,2)).toBeCloseTo((reverse?1:2)/3/hz,12)
    expect(phaseFrame(p,0).values[1]).toBeCloseTo(-.5,12)
    expect(phaseFrame(p,0).values[2]).toBeCloseTo(-.5,12)
    for(const k of [0,1,2]) expect(phaseFrame(p,crest(p,k)).values[k]).toBeCloseTo(1,12)
    for(const u of [.01,.12,.56,.875])expect(phaseFrame(p,u/hz).values.reduce((a,b)=>a+b)).toBeCloseTo(0,12)
  }
  expect(experimentFacts({type:'physics',model:'threephase',id:'a',at:'start'})).toContain('Phase C=-50V')
})

it('EE-3 · 固定观察侧，交换相序反转合场。电角除以极对数才是机械角',()=>{
  for(const reverse of [0,1])for(const pairs of [1,2,5]){
    const p={hz:50,reverse,pairs},q=phaseFrame(p,.005),sign=reverse?-1:1
    expect([q.x,q.theta,q.mechanical,q.rpm]).toEqual([0,90*sign,90*sign/pairs,3000/pairs])
    expect(q.y).toBeCloseTo(1.5*sign,13)
    for(const t of [0,.00121,.0064,.0105,.019,.02]){
      const state=phaseFrame(p,t)
      expect(state.magnitude).toBeCloseTo(1.5,12)
      expect(state.x).toBeCloseTo(1.5*Math.cos(t*100*Math.PI),12)
      expect(state.y).toBeCloseTo(sign*1.5*Math.sin(t*100*Math.PI),12)
    }
  }
  expect(checkModel({type:'physics',model:'rotatingfield',id:'m',params:[{key:'pairs',value:1.5}]}).join()).toMatch(/integer/)
})

it('EE-2 · 基波闭合没有相角。同相三次谐波同频相加，和基波按平方和开方',()=>{
  const p={ia:10,ib:10,ic:10,third:0}
  expect(neutralState(p)).toMatchObject({mag:0,angle:null,rms:0})
  expect(neutralState({...p,ia:6})).toMatchObject({mag:4,angle:180,rms:4})
  const distorted={...p,third:3}
  const r=neutralState(distorted)
  expect(r.third).toBe(9)
  expect(new Set(r.meters).size).toBe(1)
  expect(r.meters[0]).toBeCloseTo(Math.sqrt(109))
  expect(r.rms).toBe(9)
  expect(neutralState({...distorted,ia:6}).rms).toBeCloseTo(Math.sqrt(97))
  const q=neutralSteps({...p,ib:0,ic:0},4)
  expect(q.points[3]).toEqual([10,0])
  expect(q.rms).toBe(10)
})
