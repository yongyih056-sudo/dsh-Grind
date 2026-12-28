/**
 * 学习者想多学一点：只加几节，或者把某几节拆细，别的课原样不动。
 *
 * 导师只交新的几节，说清跟在哪一节后面、换掉哪几节；放到哪、后面的日子往后挪几天，都在这里算。
 */
import type { PlanLesson } from './types.js'
import { unitsOf } from './units.js'

export interface AddTo { readonly after?: string | undefined; readonly insteadOf?: readonly string[] | undefined }

/** 以前排的课没写单元名。要加新单元，先把看得见的名字写上，不然新旧会混成一个单元。 */
function withNames(lessons: readonly PlanLesson[]): PlanLesson[] {
  const units = unitsOf(lessons)
  if (units.length < 2 || lessons.some(({ unit }) => unit)) return [...lessons]
  return units.flatMap(({ name, lessons: own }) => own.map((lesson) => ({ ...lesson, unit: name ?? own[0]!.title.slice(0, 30) })))
}

/**
 * 加好的整条路线；放不进去时是一句给导师看的原因。
 * `fixed`：日子不能往后推，比如考试就在那天。新课只能排在前后两节之间的日子里。
 */
export function addLessons(plan: readonly PlanLesson[], started: ReadonlySet<string>, fresh: readonly PlanLesson[], { after, insteadOf = [] }: AddTo, fixed = false): PlanLesson[] | string {
  const lost = [...(after === undefined ? [] : [after]), ...insteadOf].find((id) => !plan.some((lesson) => lesson.id === id))
  if (lost !== undefined) return `there is no lesson ${lost} on the route`
  const locked = insteadOf.find((id) => started.has(id))
  if (locked !== undefined) return `lesson ${locked} has started, so it stays. Leave it out of "instead_of" and put the new lessons behind it with "after"`
  const old = withNames(plan)
  const units = unitsOf(old)
  const at = after === undefined ? old.findIndex(({ id }) => insteadOf.includes(id)) : old.findIndex(({ id }) => id === after) + 1
  const place = after === undefined ? at : at - 1
  const home = units.findIndex(({ from, lessons }) => place >= from && place < from + lessons.length)
  const { name, from, lessons: own } = units[home]!
  const end = from + own.length
  // 没写单元、或者写的就是这个单元的，留在原地；写了新名字的，整个放到这个单元后面，不把它切成两半
  const here = fresh.filter(({ unit }) => unit === undefined || unit === name)
  const beyond = fresh.filter((lesson) => !here.includes(lesson))
  const taken = beyond.find(({ unit }) => units.some((one) => one.name === unit))
  if (taken && !beyond.every(({ unit }) => unit === units[home + 1]?.name)) return `the unit ${JSON.stringify(taken.unit)} is already on the route, somewhere else. Add to it in a call of its own, with "after" naming a lesson of that unit`
  const isNew = new Set(fresh.map(({ id }) => id))
  const all = [
    ...old.slice(0, at), ...here.map((lesson) => (name === undefined ? lesson : { ...lesson, unit: name })), ...old.slice(at, end), ...beyond, ...old.slice(end),
  ].filter(({ id }) => !insteadOf.includes(id))

  /** 原来跟前一节隔几天。挪了日子，休息的日子还在。 */
  const gap = new Map(old.map(({ id, day }, i) => [id, Math.max(0, day - (old[i - 1]?.day ?? day))]))
  // 以后不能再动的课（上过的，或考试卡住的）在哪一天。新加的课和还能挪的旧课都不能越过它。
  const nextFixed: Array<number | undefined> = []
  let nearest: number | undefined
  for (let i = all.length - 1; i >= 0; i -= 1) {
    nextFixed[i] = nearest
    const lesson = all[i]!
    if (!isNew.has(lesson.id) && (fixed || started.has(lesson.id))) nearest = lesson.day
  }
  let [last, shift] = [1, 0]
  return all.map((lesson, i) => {
    let day = lesson.day
    const ceiling = nextFixed[i]
    if (isNew.has(lesson.id)) {
      day = Math.max(last, day)
      // 后面最近一节挪不动的课会把新加的日子压住，给中间还能挪的旧课留出顺序。
      if (ceiling !== undefined) day = Math.max(last, Math.min(day, ceiling))
    } else if (!fixed && !started.has(lesson.id)) {
      const wait = isNew.has(all[i - 1]?.id ?? '') ? Math.min(1, gap.get(lesson.id)!) : 0
      shift = Math.max(shift, last + wait - day)
      day += shift
      // 挪过的旧课也不能越过下一节上过的或考试卡住的课。
      if (ceiling !== undefined) day = Math.max(last, Math.min(day, ceiling))
    }
    last = day
    return day === lesson.day ? lesson : { ...lesson, day }
  })
}
