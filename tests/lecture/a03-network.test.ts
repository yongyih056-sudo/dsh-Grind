import { expect, it } from 'vitest'
import { flight } from '../../src/model/lecture/labs/computer.js'
import { tcpEvent } from '../../src/model/lecture/labs/memory-net.js'
import { moments } from '../../src/model/lecture/physics/moments.js'
import { allowance } from '../../src/model/lecture/labs/flowcontrol.js'
import { checkModel, experimentFacts, modelOf } from '../../src/model/lecture/physics/registry.js'
import { selectModels } from '../../src/model/lecture/physics/choose.js'

it('NET-3 · 已经发出的要占窗口，剩余字节最后才取整',()=>{
  const p={rwnd:4,cwnd:8,flight:3,bytes:0,mss:1000}
  expect(allowance(p)).toMatchObject({full:1,limiting:'rwnd',cap:4})
  expect(allowance({...p,rwnd:10})).toMatchObject({full:5,limiting:'cwnd'})
  expect(allowance({...p,rwnd:8})).toMatchObject({full:5,limiting:'both'})
  expect(allowance({...p,rwnd:0,flight:0})).toMatchObject({full:0,limiting:'rwnd'})
  expect(allowance({...p,rwnd:2})).toMatchObject({full:0,free:0})
  const data={...p,bytes:1,rwnd:4500,cwnd:6400,flight:1000}
  expect(allowance(data)).toMatchObject({full:3,remainder:500,unit:'B',free:3500})
  expect(allowance({...data,flight:1300})).toMatchObject({full:3,remainder:200})
  const q={type:'physics' as const,id:'t',model:'flightcap',at:'end',params:Object.entries(data).map(([key,value])=>({key,value}))}
  expect(checkModel(q)).toEqual([])
  expect(experimentFacts(q)).toMatch(/More full segments=3.*Remainder=500 B/i)
  for(const value of [-1,10.5]) expect(checkModel({...q,params:[{key:'flight',value}]})).not.toEqual([])
})

it('双窗和拍末的短课题不混进单个窗口或实时调度',()=>{
  for (const title of ['TCP 流量控制与拥塞控制','TCP flow and congestion control','TCP 滑动窗口为零时还能发送新数据吗？'])
    expect(selectModels([title])).toEqual(['flightcap'])
  for(const title of ['中断响应时序','Interrupt timing']) expect(selectModels([title])).toEqual(['irq'])
  expect(selectModels(['Hardware interrupt latency with a 3 ms ISR'])).toEqual(['realtime'])
  expect(selectModels(['TCP Reno 拥塞控制'])).not.toContain('flightcap')
})

it('NET-1 · 只问单程时不产生回复包或额外传播时延',()=>{
  const p={request:1500,rate:10,distance:2000,reply:0}
  for(const [rate,distance,send,delay,arrival] of [[10,2000,1.2,10,11.2],[20,2000,.6,10,10.6],[10,1000,1.2,5,6.2]] as const){
    const q={...p,rate,distance}
    const a=flight(q,1e3)
    expect(a).toMatchObject({send,delay,arrival,end:arrival,forward:{received:1},back:{received:0}})
    expect(checkModel({type:'physics',model:'roundtrip',id:'link',at:'reply',params:Object.entries(q).map(([key,value])=>({key,value}))})).toEqual([])
  }
  expect(flight({...p,reply:500},1e3).end).toBeCloseTo(21.6)
  expect(flight({...p,distance:0},0).back.front).toBe(0)
})

it('NET-2 · 一次累计确认向前滑，重复确认不再空出名额',()=>{
  for(const [window,loss] of [[4,0],[2,0],[4,2]] as const){
    const p={window,loss,bytes:100}
    const keys=moments('tcpwindow',p,modelOf('tcpwindow')!.duration(p))
    const at=(k:string)=>tcpEvent(p,keys.find(n=>n.key===k)!.t,true)
    expect(at('burst')).toMatchObject({ack:1,slots:0,last:window})
    expect(at('firstAck')).toMatchObject({ack:101,slots:1,last:window+1})
    if(loss)expect(at('batch')).toMatchObject({i:8,ack:101,slots:1,last:5,v:{dup:2}})
  }
})
