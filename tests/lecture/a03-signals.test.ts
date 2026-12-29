import { it, expect } from 'vitest'
import { aliasAt, aliasMatch, filterAt } from '../../src/model/lecture/labs/signals.js'
import { modelOf, settings, experimentFacts, checkModel } from '../../src/model/lecture/physics/registry.js'
import { selectModels } from '../../src/model/lecture/physics/choose.js'
const base=(model:string)=>settings(modelOf(model)!,{type:'physics',id:'q',model})

it('SIG-2 · 混叠由频率关系决定，不能用画出的几个样点代替证明',()=>{
  const p=base('aliaspair')
  expect(aliasMatch(p)).toBe(true)
  for(let n=0;n<100;n++){
    const [a,b]=aliasAt(p,n)
    expect(a).toBeCloseTo(b,10)
    expect(a).toBeCloseTo(Math.cos(Math.PI*n/5),10)
  }
  const faster={...p,rate:1200}
  expect(aliasMatch(faster)).toBe(false)
  expect(aliasAt(faster,1)[0]).toBeCloseTo(Math.sqrt(3)/2,14)
  expect(aliasAt(faster,1)[1]).toBe(0)
  const edge={...p,fa:500,fb:500,wave:1}
  expect(aliasMatch(edge)).toBe(false)
  for(let n=0;n<=8;n++)expect(aliasAt(edge,n)).toEqual([0,n%2?-1:1])
  expect(aliasMatch({...p,wave:2})).toBe(false)
  expect(aliasMatch({...edge,wave:2,fb:1500})).toBe(true)
  expect(aliasMatch({...p,fb:1100})).toBe(true)
  expect(aliasMatch({...p,fb:900.00001})).toBe(false)
  expect(aliasAt({...edge,fa:.1,fb:.1,rate:.2},3)).toEqual([0,-1])
})

it('SIG-3 · 严格不等式在截止点留空，补上增益才画输出',()=>{
  const p=base('tonefilter')
  const a=filterAt(p),b=filterAt({...p,cut:350}),c=filterAt({...p,cut:300})
  expect([a.a,a.b,b.a,b.b,c.a,c.b]).toEqual([2,0,2,1,2,null])
  expect(c.output(0)).toBeNull()
  const d=filterAt({...p,cut:300,known:1,edge:.5})
  expect(d.b).toBe(.5)
  for(const t of [0,.0005,.001,.0025,.009]){
    expect(a.output(t)).toBeCloseTo(2*Math.cos(200*Math.PI*t),10)
    expect(b.output(t)).toBeCloseTo(b.input(t),10)
    expect(d.output(t)).toBeCloseTo((a.output(t)!+b.input(t))/2,10)
  }
  const action={type:'physics',id:'lp',model:'tonefilter',params:[{key:'cut',value:300}]} as const
  expect(experimentFacts({...action,params:[...action.params]})).toContain('B output peak=unspecified')
  expect(checkModel({...action,params:[{key:'fb',value:100}]}).join('')).toContain('Equal frequencies')
  expect(selectModels(['RC 低通滤波器的截止频率'])).not.toContain('tonefilter')
  expect(selectModels(['统计抽样与图像采样'])).not.toContain('aliaspair')
})
