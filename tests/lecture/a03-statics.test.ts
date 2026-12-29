import { describe, expect, it } from 'vitest'
import { beamState, scanTime } from '../../src/model/lecture/labs/statics.js'
import { checkModel, experimentFacts, modelOf, settings, tuned } from '../../src/model/lecture/physics/registry.js'
import { selectModels } from '../../src/model/lecture/physics/choose.js'
import type { PhysicsAction } from '../../src/model/lecture/types.js'

const action:PhysicsAction={type:'physics',id:'b',model:'simplebeam',at:'load'}
const base=settings(modelOf(action.model)!,action)
const cut=(p:Record<string,number>,x:number)=>beamState({...base,...p},scanTime*x/(p.span??6))
describe('简支梁 · 同一截面的外力、剪力和弯矩',()=>{
  it.each([
    [2,8,4,16],[3,6,6,18],[4,4,8,16],[3.15,5.7,6.3,17.955],
  ] as const)('MEC-1 / 2 / 3 · x = %s m',(a,A,B,M)=>{
    const s=cut({a},a)
    expect(s.A).toBeCloseTo(A,10)
    expect(s.B).toBeCloseTo(B,10)
    expect(s.before).toBeCloseTo(A,10)
    expect(s.after).toBeCloseTo(-B,10)
    expect(s.M).toBeCloseTo(M,10)
    expect(s.peak).toBeCloseTo(M,10)
    expect([s.from,s.to]).toEqual([a,a])
    expect(cut({a},6).after).toBe(0)
  })
  it('等载荷下最大值是一段。交换顺序、合并同点和直接压支座仍满足平衡',()=>{
    for(const p of [{load:6,second:6},{load:6,second:6,a:4,b:2}]){
      const s=cut(p,3)
      expect([s.from,s.to,s.peak,s.M,s.after]).toEqual([2,4,12,12,0])
      expect(s.corners.map(q=>q.right)).toEqual([6,0,-6,0])
    }
    expect(cut({load:4,second:8,b:2},2).corners).toEqual(cut({},2).corners)
    const ends=cut({a:0,second:4,b:6},2)
    expect([ends.from,ends.to,ends.peak,ends.before]).toEqual([0,6,0,0])
    const next=tuned(action,{type:'tune',target:'b',params:[{key:'a',value:3.15}],at:'load'})
    expect(checkModel(next)).toEqual([])
    expect(experimentFacts(next)).toContain('Section moment=17.955kN·m')
    expect(checkModel(action,{type:'tune',target:'b',params:[{key:'a',value:6.1}]}).join()).toContain('beyond')
  })
  it('跨内任意一段的弯矩增量等于剪力图的有向面积',()=>{
    for(const a of [0,2,2.4444,5.9,6]) for(const b of [0,2,4,6]){
      const s=cut({a,b,load:12.75,second:6.3},3)
      expect(s.A+s.B).toBeCloseTo(19.05,11)
      expect(6*s.B).toBeCloseTo(12.75*a+6.3*b,11)
      s.corners.slice(1).forEach((q,i)=>{
        const prev=s.corners[i]!
        expect(q.m-prev.m).toBeCloseTo(prev.right*(q.x-prev.x),10)
      })
    }
  })
  it('不把悬臂梁、均布载荷或力偶套进集中力模型',()=>{
    expect(selectModels(['简支梁支反力'])).toEqual(['simplebeam'])
    for(const ask of ['悬臂梁弯矩图','简支梁在均布荷载下的剪力','简支梁上有外加力偶','simply supported beam with a distributed load'])
      expect(selectModels([ask])).not.toContain('simplebeam')
  })
})
