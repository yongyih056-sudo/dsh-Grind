import type { Element } from '../../model/lecture/elements.js'
import type { LectureView, Step } from '../../model/lecture/types.js'
import { moments } from '../../model/lecture/physics/moments.js'
import { experimentFacts, modelOf, studies, settings, stopTime, tuned } from '../../model/lecture/physics/registry.js'

import { subjects } from '../../model/lecture/labs/catalog.js'
import { selectModels } from '../../model/lecture/physics/choose.js'
import type { PlanLesson } from '../../model/course/types.js'

export const PHYSICS = `- physics, tune: ready experiments, computed by the program, for many subjects and not only physics (sampling, grammar, algorithms, markets, reactions). The state lists the ones for this lesson with their settings. Each answers one question, printed next to its name. When that is the question the learner has at this line, use it: they watch it happen, and can change the conditions themselves afterwards. When it is not, draw your own; a listed experiment is an offer, not a task.`

/** 只说明当前题目能用的实验。参数、时刻和讲课工具用的是同一份表。 */
export function modelLine(name: string): string {
  const spec = modelOf(name)!
  const p = settings(spec, { type: 'physics', id: 'demo', model: name })
  const stops = moments(name, p, spec.duration(p)).map(m => m.key)
  const controls = spec.controls.map(c => `${c.key}=${c.windowFor?'auto':c.initial}${c.unit}[${c.min}..${c.max}]${c.choices?' ('+c.choices.map(([,word],i)=>i+'='+word).join('/')+')':c.count?' integer':''}`)
  const study = studies[name]
  const focus = [...(spec.focuses ?? []), ...(study?.traces?.length ? ['trace'] : [])]
  const invitation = name === 'spring' ? 'first reversal (compressed), or where speed peaks (equilibrium)'
    : name === 'buoyancy' ? 'block centre when settled (end). Use at:5 only if explicitly asking for 5 seconds'
    : name === 'projectile' ? 'landing position (landing)' : study?.forecast?.en
  return [`${name} (${spec.en})`, study?.whyEn, study?.assumptionEn, controls.join(' '),
    spec.controls.some(c=>c.key==='field') && 'For teslas use fieldT instead of field (mT)',
    name === 'titration' && 'Leave maxVolume out unless a limit was given. It sets the axis in mL, not the equivalence volume',
    name === 'lens' && 'One thin converging lens with a real object. Distances refer to this lens only. Use a signed table for virtual objects or a separate area table for an aperture',
    name === 'roundtrip' && 'Fixed 2×10^8 m/s. Read Elapsed in ms. Playback time is separate. sent = last bit sent, bit = first bit arrives, reply = whole request received, end = reply received. Set reply=0 for one-way only and stop at reply',
    name === 'tcpwindow' && 'loss=0 means no loss. At burst count the first sends. At firstAck and batch check unused slots = min(8, contiguous + window) minus distinct sent. Duplicate ACKs do not advance the cap',
    name === 'descent' && 'start=0 is already the minimum, so nothing moves. Each update multiplies x by (1-rate): below 1 it closes in from one side, from 1 to 2 it crosses and still settles, above 2 it runs away. Below 0.05 six steps barely move. Pick the rates you ask them to try from these ranges, another loss has other thresholds',
    name === 'motion' && 'Constant acceleration continues past rest. For braking, stop at turn (v=0) when it lies inside the time window', stops.length && `at: ${stops.join('/')}`,
    focus.length && `focus: ${focus.join('/')}`, invitation && `guess: ${invitation}`].filter(Boolean).join(' · ')
}

/** 课程名只消歧。点选与插话都用原上下文，不把学生原文拼进提示。 */
export function directDemos(view?: LectureView, lesson?: PlanLesson, course?: string) {
  const lecture = view?.lecture
  const current = view?.segments.find(s => !s.dropped && s.id === lecture?.cursor?.segmentId)
  const point = lecture?.point ? lesson?.points[lecture.point - 1] : undefined
  const title = lesson?.title ?? lecture?.topic
  const main = [lecture?.question, point]
  const rest = [current?.title, title, lesson?.ask, lesson?.en]
  const names = selectModels([...main, ...rest], [course], lesson?.unit)
  const active = main.some(Boolean) ? selectModels(main, [...rest, course, lesson?.unit]).filter(name => names.includes(name)) : []
  return { title, segment: current?.title, names, active }
}

/** 所有入口共用，限完整参数行（包括行间换行），不截断任何一行。 */
export function demoSettings(names: readonly string[]): Map<string, string> {
  const selected = new Map<string, string>()
  let room = 1800
  for (const name of new Set(names)) {
    if (selected.size === 3) break
    if (!modelOf(name)) continue
    const line = modelLine(name)
    const cost = line.length + Number(selected.size > 0)
    if (cost > room) continue
    selected.set(name, line)
    room -= cost
  }
  return selected
}

export function experimentsFor(view?: LectureView, lesson?: PlanLesson, course?: string): string {
  if (lesson?.kind === 'test') return ''
  return demoInstructions(demoSettings(directDemos(view, lesson, course).names))
}

export function demoInstructions(selected: ReadonlyMap<string, string>): string {
  if (!selected.size) return ''
  return `\nWorking demonstrations for this topic only:
physics {id, model, params?:[{key,value}], at?, focus?, guess?}. Match the example and units already in use. Defaults and [ranges] below. Never change the exercise to fit a demonstration. If its assumptions do not fit, use ordinary board actions in this part. Prefer named moments when valid. Read back the computed values and explain the change, one quantity at a time.
Use guess only for the listed prediction when genuinely useful. It may ask for a point or a reading. Give the conditions first. Keep the answer out of earlier speech, writing and guess. Put the explanation in say. They can skip the mark.
tune {target, params?, at?, focus?}: change one condition, or advance at the same settings. It also works in a later part or a reply: the program puts a copy of the experiment, as it stands now, next to your words. Start a fresh physics id only for a different set-up.
${[...selected.values()].join('\n')}`
}

/** 给正在备课的导师逐步回报计算结果，跟学生插话时的当前板面分开。 */
export function measurements(steps: readonly Step[], onBoard: ReadonlyMap<string, Element> = new Map()): string[] {
  const models = new Map([...onBoard.values()].flatMap((one) => (one.type === 'physics' ? [[one.id, one] as const] : [])))
  const out: string[] = []
  steps.forEach(({ do: action }, i) => {
    if (action?.type !== 'physics' && action?.type !== 'tune') return
    const prev = action.type === 'tune' ? models.get(action.target) : undefined
    const experiment = action.type === 'physics' ? action : prev && tuned(prev, action)
    if (!experiment) return
    models.set(experiment.id, experiment)
    const facts = experimentFacts(experiment)
    // 两个事件的常规显示精度可能相同。补报事件键和实际链路毫秒数，不拿播放坐标当读数。
    let event = ''
    if (experiment.model === 'roundtrip' && typeof experiment.at === 'string' && facts !== experiment.model) {
      const spec = modelOf(experiment.model)!
      const p = settings(spec, experiment)
      const elapsed = spec.sample(p, stopTime(experiment, p, spec), false).metrics.find(m => m.en === 'Elapsed')
      if (elapsed?.unit === 'ms' && typeof elapsed.value === 'number') event = `, ${experiment.at}=${Number(elapsed.value.toPrecision(15))}ms`
    }
    out.push(`step ${i + 1}, ${experiment.id}: ${facts}${event}`)
  })
  return out
}

// 本来就在讲「站在最低点不会动」，那就是对的。
const SAID = /不动|不会动|不再动|停在|留在原|斜率.{0,4}(?:0|零)|does(?:n['’]t| not) move|stays? (?:put|there|at)|slope is (?:0|zero)/i

/** 这一段的实验从头到尾停在原地，话里却没说为什么：给导师一句提醒。有一步动起来就不提。 */
export function motionless(steps: readonly Step[], onBoard: ReadonlyMap<string, Element> = new Map()): string | undefined {
  if (steps.some(({ say }) => SAID.test(say))) return
  const models = new Map([...onBoard.values()].flatMap((one) => (one.type === 'physics' ? [[one.id, one] as const] : [])))
  const stuck = new Map<string, string>()
  const moved = new Set<string>()
  for (const { do: action } of steps) {
    if (action?.type !== 'physics' && action?.type !== 'tune') continue
    const prev = action.type === 'tune' ? models.get(action.target) : undefined
    const experiment = action.type === 'physics' ? action : prev && tuned(prev, action)
    const spec = experiment && modelOf(experiment.model)
    if (!experiment || !spec) continue
    models.set(experiment.id, experiment)
    const why = subjects[experiment.model]?.still?.(settings(spec, experiment))
    if (why) stuck.set(experiment.id, why)
    else moved.add(experiment.id)
  }
  return [...stuck].find(([id]) => !moved.has(id))?.[1]
}
