// 课程的剧本：假模型扮演导师。照着插件给的 `Next:` 做，正好也验证这些提示够不够一个只会照做的模型走完全程。
import { decideBook } from './book-script.mjs'
import { decideExam } from './exam-script.mjs'
import { ANSWER, CLASSROOM, FIX, LAB, LESSON } from './lecture-script.mjs'
import { decideHand } from './hand-script.mjs'
import { decideOften } from './often-script.mjs'
import { decidePaper } from './paper-script.mjs'

const lesson = (title, en, ask, day, goal, points, minutes = 20, kind = 'lesson', unit = '微分入门（Differentiation）') => ({ kind, title, ...(en ? { en, ask } : {}), goal, points, minutes, day, unit })
const ASK = { questions: [
  { question: '下面哪些你能自己做完？', options: ['算 (x² − 4)/(x − 2) 在 x → 2 的极限', '求 3x² 的导数', '写出 x³ 在 x = 1 处的切线'], multi: true },
  { question: '卷子上最怕哪种题？', options: ['求极限的计算题', '应用题', '画图和看图'] },
] }
const PLAN = { note: '你说最怕应用题，所以先补平均速度和坡度，再练一次。', lessons: [
  lesson('平均变化率', 'Average rate of change', '一段路走下来，平均走得有多快？', 1, '能用两点算出平均变化率', ['割线（secant line）：穿过曲线上两个点的直线', '增量（increment）：两个点之间差了多少，记作 $\\Delta x$']),
  lesson('梯度下降', 'Gradient descent', '看不见全貌，怎么一步步走到最低处？', 1, '能说清楚坡度和步子的关系', ['梯度（gradient）：这一处往哪边最陡、有多陡', '学习率（learning rate）：每一步迈多大的系数'], 25),
  lesson('模拟考', undefined, undefined, 2, '按真题的样子走一遍', ['全部内容'], 30, 'test'),
] }
const BEAM = lesson('简支梁的剪力和弯矩', 'Simply supported beam', '两头搁着的一根梁，中间压上东西，哪里最吃力？', 1, '能画出剪力图和弯矩图', ['支座反力（reaction）：两头各往上顶多少', '弯矩（bending moment）：这一处被掰弯的劲有多大'], 20, 'lesson', '静力学（Statics）')
const quiz = (id, round) => ({ lesson: id, questions: [
  { question: `（第 ${round} 份）一辆车 2 小时走了 100 公里，中间堵了半小时。平均速度是多少？`, options: ['50 公里/小时', '40 公里/小时', '66 公里/小时'], point: 1, answer: '50 公里/小时', why: '只看总路程和总时间，堵车的时间也算在里面。' },
  { question: `（第 ${round} 份）$f(x) = x^2$ 从 1 到 3 的平均变化率是？`, options: ['2', '4', '8'], point: 1, answer: '4', why: '(9 − 1) ÷ (3 − 1) = 4，只算 9 − 1 会得到 8。' },
  { question: `（第 ${round} 份）哪种情况里，平均速度等于每一刻的速度？`, options: ['一直加速', '匀速', '先快后慢'], answer: '匀速', why: '每一刻都一样快，平均下来还是它。' },
] })
/** 学习者只想考停下来的那几处：每处一题，写明考的是第几处。 */
const checkQuiz = (id, state) => ({ lesson: id, questions: [...state.slice(state.lastIndexOf('Places to test, by number:')).matchAll(/^(\d+)\) (?:circled|asked|guessed|chose a wrong option on the board\.) ("(?:[^"\\]|\\.)*")/gm)].map(([, no, what]) => (
  { question: `（考第 ${no} 处）说到${JSON.parse(what)}，下面哪句对？`, options: ['先说清要找哪里，再去拿', '随便拿一个就行'], point: 1, place: Number(no), answer: '先说清要找哪里，再去拿', why: '没说清地址，就不知道该拿哪一个。' }
)) })
/**
 * 学习者自己讲了一遍，一句句标。认得的错只有一样：说停在最高点。
 * `sloppy`：第一次故意抄错一个字，看插件会不会退回、能不能改对。
 */
const listen = (state, sloppy) => {
  const at = state.lastIndexOf('Their lines, by number:')
  const told = [...state.slice(at).split('\nNext: ')[0].matchAll(/^(\d+)\) ("(?:[^"\\]|\\.)*")/gm)].map(([, no, text]) => ({ line: Number(no), text: JSON.parse(text) }))
  const wrong = /最后停在最高点/
  const off = told.some(({ text }) => wrong.test(text))
  return {
    marks: told.flatMap(({ line, text }) => (wrong.test(text) ? [
      { line, quote: text.slice(0, text.search(wrong)), heard: 'right' },
      { line, quote: sloppy ? '最后停到最高点' : '最后停在最高点', heard: 'wrong', note: '停在最低点，那里的坡是平的。', show: { target: 'loss', x: 1 } },
    ] : [{ line, heard: 'right' }])),
    ...(off ? { missed: [{ what: '步子为什么会变小', note: '坡变缓了，步子就跟着变小。', show: { target: 'rule', snippet: '越陡步子越大' } }], hard: ['梯度下降'], why: '要是步子一直很大，会怎么样？' } : {}),
    say: off ? '前面我听懂了。可是往低处走，怎么会停在最高点呢？' : '这回我听明白了。',
  }
}
/** 状态里写的是「中文名 (English)」，拆开。学习者自己加的那节没有英文名，补一个。 */
const named = (whole) => { const at = /^(.*) \(([^()]*)\)$/.exec(whole); return at ? { title: at[1], en: at[2] } : { title: whole, en: 'Practice' } }
/** 从课程状态里读出还没上的课。读得全，才说明真导师也有东西可照着改。 */
const routeIn = (state) => [...state.matchAll(/^- l\d+( \[test\])? ("(?:[^"\\]|\\.)*"), day (\d+)[^,]*, (\d+) min, not started(.*)$/gm)].map(([, test, title, day, minutes, rest]) => ({
  kind: test ? 'test' : 'lesson', ...named(JSON.parse(title)), ...(/; question: /.test(rest) ? { ask: JSON.parse(/; question: ("(?:[^"\\]|\\.)*")/.exec(rest)[1]) } : {}), day: Number(day), minutes: Number(minutes),
  goal: JSON.parse(/; goal: ("(?:[^"\\]|\\.)*")/.exec(rest)?.[1] ?? '"把学过的练熟"'),
  points: JSON.parse(`[${/; points: (.*)$/.exec(rest)?.[1] ?? '"练习"'}]`),
}))
/** 学习者想多学一点：只交新的两节。说了单元名就加在它的测试前面；没说就在最后加一个单元。 */
const more = (said, state, seq) => {
  const unit = /「(.+)」这个单元我想学细一点/.exec(said)?.[1]
  let now
  const all = [...state.matchAll(/^(?:Unit ("(?:[^"\\]|\\.)*")[^\n]*:|- (l\d+)( \[test\])? .*?, day (\d+))/gm)].flatMap(([, name, id, test, day]) => {
    if (name) { now = JSON.parse(name); return [] }
    return [{ unit: now, id, test, day: Number(day) }]
  })
  const last = (unit === undefined ? all : all.filter((one) => one.unit === unit && !one.test)).at(-1)
  const lessons = ['拆开', '再练'].map((name, i) => lesson(`${name}${seq}`, 'Practice', '换一个数，还成立吗？', last.day + 1 + i, '能换一个数再做对一遍', ['换个数（another number）：只换数，走法不变'], 10, 'lesson', unit ?? '积分入门（Integration）'))
  return { note: unit === undefined ? '后面加了一个单元，前面的都没动。' : '这个单元拆细了，多了两节。', after: last.id, lessons }
}
const tool = (name, args) => ({ kind: 'tool', name, args })
const textOf = (content) => (typeof content === 'string' ? content : Array.isArray(content) ? content.map((part) => part?.text ?? '').join('\n') : '')

/** 主题里写着「漏标」的课是给 `gap-walk.mjs` 用的：第一段有一步怎么改都画不出来，第二个知识点一直没标在哪讲的。 */
const gap = (state, part, covers) => (!state.includes('漏标') ? { ...part, covers } : {
  ...part, covers: [1], steps: part.steps.map((step, i) => (part === LESSON[0] && i === 3 ? { say: '看这个点，它就是四十二。', do: { type: 'point', target: 'nowhere', x: 1 } } : step)),
})

/** 看学习者最后一句话、这一轮的工具结果和最新的课程状态，决定这一步。 */
export function decideCourse(messages, seq) {
  let said = ''
  let results = []
  let state = ''
  for (const message of messages) {
    const text = textOf(message.content)
    if (text.includes('[Course State]')) state = text.slice(text.lastIndexOf('[Course State]'))
    // 工具带回来的图，DSH 另起一条消息递过来，不是学习者说的话
    const picture = Array.isArray(message.content) && message.content.some((one) => one?.type === 'image_url')
    if (message.role === 'user' && !picture && text.trim() && !text.trim().startsWith('<system-reminder>')) { said = text.trim(); results = [] }
    if (message.role === 'tool') results.push(text)
  }
  const done = results.filter((text) => text.includes('"ok":true'))
  // 工具结果里的 next 比状态摘要新
  const next = done.length ? JSON.parse(done.at(-1)).next : /Next: ([^\n]*)/g.exec(state.slice(state.lastIndexOf('Next: ')))?.[1] ?? ''
  const open = /Open lesson: (l\d+)/.exec(state)?.[1]
  const parts = state.includes('简支梁怎么受力') ? CLASSROOM : state.includes('学习率怎么选') ? LAB : LESSON
  if (results.length > 8) return { kind: 'text', text: '（假模型）停在这里。' }
  const byOften = decideOften({ said, state, results, next, open, seq })
  if (byOften) return byOften
  const byHand = decideHand({ state, results, next, open })
  if (byHand) return byHand
  const byExam = decideExam({ said, state, results, next, open, seq })
  if (byExam) return byExam
  const byPaper = decidePaper({ said, state, results, next, open, seq })
  if (byPaper) return byPaper
  const byBook = decideBook({ said, state, results, next, open, seq })
  if (byBook) return byBook
  if (done.length === 0) {
    if (/我想(学细|多学)一点/.test(said)) return tool('course_plan', more(said, state, seq))
    if (said.startsWith('请按我的要求改')) return tool('course_plan', { note: '按你说的，第二天空出来。', lessons: routeIn(state).map((one) => ({ ...one, day: one.day === 2 ? 3 : one.day })) })
    if (said.includes('再出一份')) return tool('course_quiz', quiz(open, 2))
    if (said.startsWith('我打断一下') && said.includes('讲错了')) return tool('whiteboard_teach', { ...FIX, lesson: open })
    if (said.startsWith('我打断一下')) return tool('whiteboard_teach', { ...JSON.parse(JSON.stringify(ANSWER).replaceAll('"why"', `"why${seq}"`)), lesson: open })
  }
  // 学习者还没打开这一节，先把第一段备好
  const early = /prepare lesson (l\d+) before/.exec(next)?.[1]
  if (early && done.length === 0) return tool('whiteboard_teach', { ...gap(state, parts[0], [1]), lesson: early })
  if (/Respond to what the learner wrote/.test(next)) return tool('whiteboard_teach', { kind: 'answer', title: '你说的这一点', lesson: open, steps: [{ say: '对，慢就慢在每个数都要来回跑一趟。', do: { type: 'write', id: `own${seq}`, text: '来回一趟，叫一次**往返（round trip）**' } }] })
  if (next.includes('Call whiteboard_listen now')) return tool('whiteboard_listen', listen(state, results.length === 0))
  if (next.includes('Call course_ask now')) return tool('course_ask', ASK)
  if (/course_plan now/.test(next)) return tool('course_plan', parts === LAB ? { ...PLAN, lessons: [PLAN.lessons[1], PLAN.lessons[0], PLAN.lessons[2]] } : parts === CLASSROOM ? { ...PLAN, lessons: [BEAM, ...PLAN.lessons] } : PLAN)
  const checking = /numbered places where they paused in lesson (l\d+)/.exec(next)?.[1]
  if (checking) return tool('course_quiz', checkQuiz(checking, state))
  const test = /call course_quiz now for lesson (l\d+)/.exec(next)?.[1]
  if (test) return tool('course_quiz', quiz(test, 1))
  if (/Call whiteboard_teach (again )?now/.test(next)) {
    // 两段课轮着用；同一块白板上编号不能重
    const part = /- s\d+ \[lesson\]/.test(state) || done.some((text) => text.includes('"part"')) ? parts[1] : parts[0]
    return tool('whiteboard_teach', { ...gap(state, part, part === parts[0] ? [1] : [2]), lesson: open })
  }
  return { kind: 'text', text: '好了，去白板上看吧。' }
}
