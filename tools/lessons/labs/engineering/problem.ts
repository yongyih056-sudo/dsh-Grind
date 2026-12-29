/** 一道原题就是一段课堂。只使用播放器已有的板书动作，可用同一套校验器复核。 */
import type { Segment, Step } from '../../../../src/model/lecture/types.js'
import { working } from './working.js'
import { lesson, type Example, type Pair } from '../cases.js'

export interface Problem extends Example {
  id: string
  model: string
  label: Pair
  title: Pair
  setup: Pair
  p: Record<string, number>
  // 不能把未给出的条件填成默认值。先停在这一步，下一步才有补充条件。
  missing?: Pair
  // 单个实验解释不了的后半题，继续在原板上推导。
  finish?: (zh: boolean) => Step[]
}
export type Variant = 'A'|'B'|'C'
export const variants: Variant[] = ['A','B','C']

export function explain(q:Problem,zh:boolean):Segment {
  const i=zh?0:1
  const part=lesson(q.model,zh,{[q.model]:q})
  const write=(id:string,line:Pair):Step=>({say:line[i],do:{type:'write',id,text:line[i]}})
  if(!q.ask)part.steps.unshift(write('given',q.setup))
  if(q.missing)part.steps.splice(1,0,write('missing',q.missing))
  const written=working(q,zh)
  if(written)part.steps.push(written)
  if(q.finish)part.steps.push(...q.finish(zh))
  return {...part,id:q.id,title:q.title[i]}
}
