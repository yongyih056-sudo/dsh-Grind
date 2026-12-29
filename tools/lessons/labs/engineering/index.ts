import { topics as models, lesson, type Pair } from '../cases.js'
import { explain, type Problem } from './problem.js'
import { wording } from './wording.js'
import { networks, signals } from './signals.js'
import { mechanics, design } from './mechanics.js'
import { electrical, power } from './electrical.js'
import { embedded } from './embedded.js'
import { optics } from './optics.js'

/** --engineering 专用。实验键打开通用讲解，题号打开该题原数值和条件。 */
export function engineering() {
  const guides = ['simplebeam','pwm','gpio','irq','sketchlock','holeoffset','boredepth',
    'threephase','neutralwire','rotatingfield','gridbalance','powerangle','inertiaresponse',
    'roundtrip','tcpwindow','flightcap','pulsewidth','aliaspair','tonefilter','lens']
  const subjects:[Pair,Problem[]][]=[
    [['机械工程','Mechanics'],mechanics()],
    [['CAD 与工程设计','CAD and design'],design()],
    [['嵌入式系统','Embedded systems'],embedded()],
    [['电气工程','Electrical engineering'],electrical()],
    [['电力系统','Power systems'],power()],
    [['计算机网络','Computer networks'],networks()],
    [['信号与系统','Signals and systems'],signals()],
    [['工程光学','Engineering optics'],optics()],
  ]
  const questions=new Map(subjects.flatMap(([,list])=>list.map(q=>[q.id,q] as const)))
  const topics:Record<string,Pair>={}
  for(const key of guides)topics[key]=models[key]!
  for(const [id,q] of questions)topics[id]=[id+' · '+q.label[0],id+' · '+q.label[1]]
  const groups:{title:Pair,keys:string[]}[]=[
    {title:['实验讲解','Guided experiments'],keys:guides},
    ...subjects.map(([title,list])=>({title,keys:list.map(q=>q.id)})),
  ]
  return {
    topics,groups,questions,
    subject:['理工科课堂','Engineering'] as Pair,
    question(id:string,zh:boolean){
      const q=questions.get(id)
      return q?(zh?wording[id]:q.setup[1]+' '+q.title[1]):undefined
    },
    lesson(id:string,zh:boolean){
      const q=questions.get(id)
      return q?explain(q,zh):lesson(id,zh)
    },
  }
}
