/** 排课的检查：课名要用专业的叫法，一看就知道学的是什么；目标是他能做到的一件事。不合适就请导师重写一次。 */
import type { PlanArgs } from './schema.js'

const VAGUE = /^(?:能够?|可以|会)?(?:深入|初步|基本)?(?:理解|掌握|了解|熟悉|认识|体会|领会)|^(?:can |be able to )?(?:understand|master|learn(?: about)?|be familiar with|get to know)\b/i
/** 一句问话，不是一个名字。 */
const QUESTION = /[？?]\s*$|^(?:为什么|怎么|如何|什么是)|(?:是什么|怎么办|怎么做|吗|呢)$|^(?:why|how|what|when|where|who|which|can|does|do|is|are)\b/i
const CHINESE = /[\u3400-\u9fff]/
/** 没学过的人，第一节最多讲几点。真课里排过 5 点，一节课全是新词。 */
const FIRST_POINTS = 3

/** 对最终排好顺序的首课也要检查，不能靠交换输入顺序或重试绕开。 */
export function firstLoad(lessons: readonly Pick<PlanArgs['lessons'][number], 'kind' | 'points'>[]): string[] {
  const first = lessons.findIndex(({ kind }) => kind === 'lesson')
  const load = lessons[first]?.points.length ?? 0
  return load > FIRST_POINTS ? [`lesson ${first + 1}: ${load} points are too many for the first lesson of somebody who has never learned any of this. Keep the ${FIRST_POINTS} or fewer that the first step really needs and move the others to later lessons, or leave them out and say so in "note"`] : []
}

/**
 * 中文的课每一节还要有英文名。整张单子缺一处也只说一次，免得一节一条。
 * `fresh`：没学过的人，还一节都没上过。这时第一节不能排满。
 */
export function checkPlan(lessons: PlanArgs['lessons'], zh: boolean, fresh = false): string[] {
  const nameless = zh ? lessons.flatMap(({ kind, title, en }, i) => (kind === 'lesson' && !en && CHINESE.test(title) ? [i + 1] : [])) : []
  return [
    ...(fresh ? firstLoad(lessons) : []),
    ...(nameless.length > 0 ? [`lesson ${nameless.join(', ')}: "en" is missing. Give the English name of what the lesson teaches, or use that English as the title when it is what people really say`] : []),
    ...lessons.flatMap(({ kind, title, goal }, i) => (kind === 'test' ? [] : [
      ...(QUESTION.test(title) ? [`lesson ${i + 1}: ${JSON.stringify(title)} is a question. The title is the professional name of what is taught, such as "Markov decision process"; put the question in "ask"`] : []),
      ...(VAGUE.test(goal) ? [`lesson ${i + 1}: the goal ${JSON.stringify(goal)} cannot be seen from outside. Say what they can do afterwards, such as "can say why ..." or "can work out ..."`] : []),
    ])),
  ]
}
