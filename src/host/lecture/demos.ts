/**
 * 给导师看本节可用的实验。直接命中、知识点和备课卡合并后只分配一次参数。
 * 可能合用的只给名字和问题，支持下一次在备课卡上点名。
 */
import type { PlanLesson } from '../../model/course/types.js'
import { modelOf, studies } from '../../model/lecture/physics/registry.js'
import { allowedOffer, offersFor, type ShelfLesson } from '../../model/lecture/shelf.js'
import { cardOf } from '../../model/lecture/talk.js'
import type { LectureView } from '../../model/lecture/types.js'
import { boardGuidance } from './demo-guidance.js'
import { demoInstructions, demoSettings, directDemos } from './physics.js'

const HOW = 'physics {id, model, params?:[{key,value}], at?, focus?, guess?} puts one on the board. Use tune {target, params?, at?, focus?} to change a condition or time. Keep the given units and conditions. If assumptions differ, draw it yourself. For a listed guess, state conditions first and withhold the answer.'

export function demosFor(view: LectureView | undefined, lesson: PlanLesson | undefined, course: string | undefined): string {
  if (lesson?.kind === 'test') return ''
  const { title, segment, names, active } = directDemos(view, lesson, course)
  if (title === undefined) return ''
  const card = view && cardOf(view.segments)
  const lecture = view?.lecture
  const scope: ShelfLesson = {
    title, segment, en: lesson?.en, ask: lesson?.ask, points: lesson?.points, topic: course ?? lecture?.topic, unit: lesson?.unit,
    now: lecture?.raised ? lecture.question : undefined, selected: lecture?.point,
  }

  // 先看学生当前的问题和选点，再看卡上的明确选择，最后补本节的其他知识点。
  const ready = new Map<string, string>()
  const near = new Map<string, string>()
  // 没指定当前点或插话实验时，术语里的限制也适用于卡上点名的实验。
  const words = scope.selected || active.length ? [] : card?.words.map(({ word, en, plain }) => `${word} ${en ?? ''} ${plain}`) ?? []
  const offer = (name: string, from: string, sure = true) => {
    if (!modelOf(name) || ready.has(name)) return
    const notes = card?.see?.filter(item => item.with === name).map(item => item.what) ?? []
    if (!allowedOffer(name, scope, notes, words)) return
    if (sure) {
      ready.set(name, from)
      near.delete(name)
    } else if (!near.has(name)) near.set(name, from)
  }
  for (const name of active) offer(name, scope.selected ? `current question or point ${scope.selected}` : 'current question')
  for (const item of card?.see ?? []) offer(item.with, 'card')
  const offers = offersFor(scope)
  for (const name of names) {
    const point = offers.find(one => one.model === name && one.sure)?.point
    offer(name, point ? `point ${point}` : 'current topic')
  }
  for (const { model, point, sure } of offers) offer(model, point ? `near point ${point}` : 'lesson', sure)

  // 中性课名和泛称知识点才需要卡上词条补充。卡上第 n 个术语不等于课程第 n 点。
  if (!ready.size && words.length) {
    for (const { model, point, sure } of offersFor({ ...scope, points: words, selected: undefined }))
      if (point) offer(model, `card term ${point}`, sure)
  }

  const full = demoSettings([...ready.keys()])
  const direct = boardGuidance(scope, card?.see?.map(item => item.what) ?? [], full)
  const guidance = !direct && words.length ? boardGuidance(scope, words, full) : direct
  const sources = [...full.keys()].map(name => `${name} from ${ready.get(name)}`)
  const rest = [...ready, ...near].filter(([name]) => !full.has(name))
  const list = (compact: boolean): string => {
    const lines: string[] = []
    if (full.size) {
      lines.push(compact ? `\nReady experiments. ${HOW}\n${[...full.values()].join('\n')}` : demoInstructions(full))
      lines.push(`Sources: ${sources.join(', ')}.`)
    }
    if (rest.length) {
      lines.push('\nOther possible experiments. Leave out what does not fit. For settings, put the relevant name first in "see" on the card or select its point.')
      for (const [name, from] of rest) {
        const why = !compact && near.has(name) && studies[name]?.whyEn
        lines.push(`- ${name} (${modelOf(name)!.en}), ${from}${why ? ': ' + why : ''}`)
      }
    }
    return lines.join('\n') + guidance
  }
  const text = list(false)
  return text.length < 3600 ? text : list(true)
}
