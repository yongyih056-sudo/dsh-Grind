/** 状态摘要的预算：课多、板书长时也要压得住，同时不能把导师做决定要用的信息压丢。 */
import { describe, expect, it } from 'vitest'

import { courseSummary, courseView } from '../src/model/course/guide.js'
import { oftenLines } from '../src/model/course/evidence.js'
import type { Course, CourseView, LessonView, PlanLesson, PointView, Quiz } from '../src/model/course/types.js'
import type { Left } from '../src/model/course/carry.js'
import type { Slip } from '../src/model/course/slips.js'
import { stateSummary } from '../src/model/lecture/guide.js'
import type { Lecture, LectureView, LessonCard, Segment, Step } from '../src/model/lecture/types.js'

const NOW = '2026-12-28T12:00:00.000Z'
const SESSION = 'sess-0'
const TODAY = '2026-12-28'

/** 和 tools/bench/tokens.mjs 同一份夹具：40 节课、39 节有白板、78 套小测。 */
function makeLecture(key: string, topic: string, parts = 5, stepsPerPart = 6, finished = true, from = 1): LectureView {
  const sessionId = key
  const segments: Segment[] = []
  for (let p = 0; p < parts; p += 1) {
    const seq = from + p
    const steps: Step[] = Array.from({ length: stepsPerPart }, (_, j) => ({
      say: `This is spoken line ${j + 1} of part ${seq}. It explains one idea with a concrete number and a short reason.`,
      ...(j === 1 ? { do: { type: 'write' as const, id: `w${seq}_${j}`, text: `Part ${seq}: **${j + 1}** with $x^2$ and a short note.` } } : {}),
      ...(j === 4 ? { do: { type: 'write' as const, id: `w${seq}_${j}`, text: `Check: $2x = ${2 * j}$` } } : {}),
    }))
    segments.push({ v: 1, id: `s${seq}`, sessionId, seq, kind: 'lesson', title: `Part ${seq}: a concrete idea`, steps, createdAt: NOW, covers: [1, 2], ...(p === parts - 1 ? { last: true } : {}) })
  }
  const last = from + parts - 1
  const lecture: Lecture = {
    v: 1, sessionId, topic, locale: 'en', rules: 1, createdAt: NOW,
    ...(finished ? { finishedAt: NOW } : {}), heardTo: last, from, cursor: { segmentId: `s${last}`, step: stepsPerPart - 1 },
  }
  return { lecture, segments }
}

function makeLesson(i: number): PlanLesson {
  return {
    id: `l${i}`, kind: 'lesson', title: `Lesson ${i}: a useful idea`, en: `Useful idea ${i}`,
    ask: `How does idea ${i} work?`, goal: `Explain idea ${i} with an example.`,
    points: [`idea ${i}: its definition and use`, `example ${i}: a concrete case with numbers`],
    minutes: 30, day: i, unit: `Unit ${Math.ceil(i / 5)}`,
  }
}

function bigCourse(): { readonly view: CourseView; readonly lecture: LectureView } {
  const lessons = Array.from({ length: 40 }, (_, i) => makeLesson(i + 1))
  const course: Course = {
    v: 1, sessionId: SESSION, kind: 'short', topic: 'A short course on calculus ideas', locale: 'en', createdAt: NOW,
    basics: [{ question: 'What do you want to be able to do?', answer: 'Use derivatives with confidence.' }],
    rounds: [], plan: { rev: 1, note: 'A first route', lessons, by: 'tutor' },
    lastLesson: 40, open: 'l40', confirmedAt: NOW, startOn: '2026-12-01',
  }
  const quizzes: Quiz[] = []
  for (let i = 1; i <= 39; i += 1) {
    for (let no = 1; no <= 2; no += 1) {
      quizzes.push({
        v: 1, sessionId: SESSION, lessonId: `l${i}`, no, createdAt: NOW, answeredAt: NOW,
        questions: Array.from({ length: 4 }, (_, q) => ({
          question: `Question ${q + 1} about lesson ${i}: which statement is right?`,
          options: ['the first option', 'the second option', 'the third option'],
          right: (q + i) % 2, why: 'The second option follows from the definition; the first is a common mix-up.', point: (q % 2) + 1,
        })),
        answers: [0, 0, 0, 0],
      })
    }
  }
  const lectures = new Map<string, LectureView>()
  for (let i = 1; i <= 39; i += 1) {
    const key = `${SESSION}--l${i}`
    lectures.set(key, makeLecture(key, `Lesson ${i}`, 5, 6, true))
  }
  const lectureOf = (id: string): LectureView | undefined => lectures.get(`${SESSION}--${id}`)
  const view = courseView({ course, quizzes, lectureOf, pastOf: () => [] })
  const lecture = makeLecture(`${SESSION}--l1`, 'A topic with many prepared parts', 30, 6, false)
  lecture.lecture.cursor = { segmentId: 's30', step: 5 }
  lecture.lecture.heardTo = 5
  return { view, lecture }
}

describe('状态摘要的字符预算', () => {
  const { view, lecture } = bigCourse()
  const courseText = courseSummary(view, undefined, TODAY)
  const stateText = stateSummary(lecture, undefined, false)

  it('40 节课的课程摘要不超过 11,500 字符', () => {
    expect(courseText.length).toBeLessThanOrEqual(11_500)
  })

  it('30 段白板的状态摘要不超过 2,900 字符', () => {
    expect(stateText.length).toBeLessThanOrEqual(2_900)
  })

  it('课程摘要仍保留每节课的日期、状态、小测结果、薄弱点和错题', () => {
    expect(courseText).toContain('[Course State]')
    expect(courseText).toContain('Topic: "A short course on calculus ideas"')
    expect(courseText).toContain('Today: 2026-12-28, phase: learning')
    expect(courseText).toContain('Route (rev 1, tutor): A first route')
    for (let i = 1; i <= 40; i += 1) expect(courseText).toContain(`- l${i} `)
    expect(courseText).toContain('2026-12-01')
    expect(courseText).toContain('2027-01-09')
    expect(courseText).toContain(', done')
    expect(courseText).toContain('not started')
    expect(courseText).toContain('quiz: 2 of 4 answered correctly')
    expect(courseText).toContain('weak: "idea 1: its definition and use"')
    expect(courseText).toContain('weak: "example 2: a concrete case with numbers"')
    expect(courseText).toContain('Recent quiz items (66 earlier omitted).')
    expect(courseText).toContain('Still wrong in quizzes')
    expect(courseText).toContain('- l34 "Question 2 about lesson 34: which statement is right?" (chose "the first option"; right: "the second option")')
    expect(courseText).toContain('Went wrong more than once')
    expect(courseText).toContain('Nobody has come back to it yet')
    expect(courseText).toContain('"of": "l1", "point": 1')
    expect(courseText).toContain('4 times')
    expect(courseText).toContain('fresh question')
    expect(courseText).toContain('Check the first step where the attempts differ with one fresh example.')
    expect(courseText).toContain('Taught before these rules were last changed: l1 to l39, 39 lessons')
    expect(courseText).toContain('Open lesson: l40')
    expect(courseText).toContain('1) idea 40: its definition and use; 2) example 40: a concrete case with numbers')
    expect(courseText).toContain('Next:')
    expect(courseText).not.toContain('undefined')
  })

  it('白板状态仍保留每段、当前进度、板书和下一步', () => {
    expect(stateText).toContain('[Whiteboard Lecture State]')
    expect(stateText).toContain('Topic: A topic with many prepared parts')
    expect(stateText).toContain('Learner background: not given')
    expect(stateText).toContain('Language: English')
    for (let i = 1; i <= 30; i += 1) expect(stateText).toContain(`- s${i} `)
    expect(stateText).toContain('"Part 1: a concrete idea"')
    expect(stateText).toContain('"Part 30: a concrete idea"')
    expect(stateText).toContain('6 steps')
    expect(stateText).toContain('taught')
    expect(stateText).toContain('in progress')
    expect(stateText).toContain('Learner is at: s30 step 6/6')
    expect(stateText).toContain('On the board:')
    for (let p = 1; p <= 30; p += 1) {
      expect(stateText).toContain(`w${p}_1`)
      expect(stateText).toContain(`w${p}_4`)
    }
    expect(stateText).toContain('Next: If the learner\'s latest message is a question you have not answered')
    expect(stateText).not.toContain('undefined')
  })
})

describe('压缩后仍保留导师要看的短语', () => {
  const mark = (again: PointView['again'], slips: Slip[] = []): PointView => ({ heard: true, asked: 0, right: 0, missed: true, again, ...(slips.length ? { slips } : {}) })
  const lesson = (id: string, point: string, marks: PointView[]): LessonView => ({
    id, kind: 'lesson', title: id, goal: '', points: [point], minutes: 10, day: 1,
    marks, started: true, taught: true, pauses: [], done: false,
  })
  const quizSlip: Slip = { in: 'l1', on: 'quiz', question: 'q', chose: 'a', right: 'b', quiz: { no: 1, index: 0 } }

  it('反复错的三种回看状态、原题回顾和新题次数都还在', () => {
    const mended = oftenLines([lesson('l1', '甲', [mark({ since: 1, mended: true, count: 2 }, [quizSlip, { in: 'l1', on: 'board', question: 'q2', chose: 'c', right: 'd' }])])], () => true).join('\n')
    expect(mended).toContain('Went wrong more than once')
    expect(mended).toContain('You have come back to it since')
    expect(mended).toContain('1 fresh question')
    expect(mended).toContain('1 original question')
    expect(mended).toContain('"of": "l1", "point": 1')
    expect(mended).toContain('2 times')
    const prepared = oftenLines([lesson('l1', '甲', [mark({ since: 0, mended: false, count: 2, mend: { lesson: 'l1', part: 's2' } })])], () => false).join('\n')
    expect(prepared).toContain('prepared but not heard through')
    const nobody = oftenLines([lesson('l1', '甲', [mark({ since: 0, mended: false, count: 2 })])], () => false).join('\n')
    expect(nobody).toContain('Nobody has come back to it yet')
  })

  it('通用检查步骤只在标题说一次；有证据的乘法检查仍跟在条目里', () => {
    const lines = oftenLines([
      lesson('l1', '甲', [mark({ since: 0, mended: false, count: 2 })]),
      lesson('l2', '乙', [mark({ since: 0, mended: false, count: 2 })]),
    ], () => false)
    expect(lines[0]).toContain('Check the first step where the attempts differ with one fresh example.')
    expect(lines.slice(1).join('\n')).not.toContain('Check the first step where the attempts differ')
    const product = oftenLines([lesson('l1', '七排每排八个', [mark({ since: 0, mended: false, count: 2 }, [
      { in: 'l1', on: 'board', question: '七排，每排八个，怎样列式？', chose: '7+8', right: '7×8' },
      { in: 'l1', on: 'words', question: '七排，每排八个，列式并算出数量。', chose: '7×8，答案 49' },
    ])])], () => false)
    expect(product.join('\n')).toMatch(/7\+8.*7×8，答案 49.*setup.*product/i)
  })

  it('课程摘要仍写教过的词、薄弱点、停下来的地方、没把握的题和测验结果', () => {
    const at = '2026-12-24T01:00:00.000Z'
    const plan: PlanLesson = { id: 'l1', kind: 'lesson', title: '热茶', goal: '', points: ['茶的温度'], minutes: 10, day: 1 }
    const next: PlanLesson = { id: 'l2', kind: 'lesson', title: '冷饮', goal: '', points: ['冰的温度'], minutes: 10, day: 2 }
    const course: Course = {
      v: 1, sessionId: 'a', kind: 'short', topic: '热茶', locale: 'zh', createdAt: at, rounds: [], lastLesson: 2,
      confirmedAt: at, startOn: '2026-12-24', open: 'l1', plan: { rev: 1, note: '', by: 'tutor', lessons: [plan, next] },
    }
    const lessonView: LessonView = {
      ...plan, marks: [{ heard: true, asked: 2, right: 0, missed: true, slips: [{ in: 'l1', on: 'quiz', question: '2 + 2 = ?', chose: '5', right: '4' }] }], started: true, taught: true, done: false,
      pauses: [{ id: 's1:0', kind: 'guess', what: '茶的温度', said: '差了一点' }],
      quiz: {
        no: 1, createdAt: at, answered: 2, correct: 0, done: true,
        items: [
          { question: '2 + 2 = ?', options: ['4', '5'], chosen: 1, right: 0, why: '再数一数' },
          { question: '3 + 3 = ?', options: ['6', '7'], chosen: null, right: 0, why: '再数一数' },
        ],
      },
    }
    const view: CourseView = {
      course, phase: 'learning', asking: null, next: 'l2',
      lessons: [lessonView, { ...next, marks: [{ heard: false, asked: 0, right: 0, missed: false }, { heard: false, asked: 0, right: 0, missed: false }], started: false, taught: false, pauses: [], done: false }],
    }
    const left: Left = { sheet: { words: [{ word: '极限', def: '越来越靠近的那个数' }], learned: ['茶会变凉'] } }
    const text = courseSummary(view, undefined, '2026-12-25', 'l2', () => false, () => left)
    expect(text).toContain('; taught: 极限')
    expect(text).toContain('; weak: "茶的温度"')
    expect(text).toContain('; paused at: "茶的温度"')
    expect(text).toContain('quiz: 0 of 2 answered correctly')
    expect(text).toContain('Still wrong in quizzes')
    expect(text).toContain('- l1 "2 + 2 = ?" (chose "5"; right: "4")')
    expect(text).toContain('Uncertain in quizzes')
    expect(text).toContain('- l1 "3 + 3 = ?" (chose "not sure"; right: "6")')
  })

  it('白板状态仍写备课卡、要亲眼看见的东西和保留编号', () => {
    const card: LessonCard = {
      want: '看懂标准误', stuck: '把标准误当成标准差', because: '样本均值的波动更小',
      words: [{ word: '标准误', en: 'standard error', plain: '样本均值的标准差' }],
      see: [{ what: '平均数越来越挤', with: 'sampling' }, { what: '两条曲线一宽一窄', with: 'plot' }],
      try: '解释为什么样本越大标准误越小', next: '置信区间',
    }
    const one: Segment = {
      v: 1, id: 's1', sessionId: 'x', seq: 1, kind: 'lesson', title: '标准误', createdAt: NOW, card,
      steps: [
        { say: '先看一个。', do: { type: 'write', id: 'a', text: '样本均值' } },
        { say: '看这条线。', do: { type: 'plot', id: 'p', fn: 'x', xMin: 0, xMax: 1 } },
      ],
    }
    const two: Segment = {
      v: 1, id: 's2', sessionId: 'x', seq: 2, kind: 'lesson', title: '下一段', createdAt: NOW,
      steps: [{ say: '再看一个。', do: { type: 'write', id: 'b', text: '还没讲到' } }],
    }
    const lecture: Lecture = { v: 1, sessionId: 'x', topic: '标准误', locale: 'zh', createdAt: NOW, cursor: { segmentId: 's1', step: 1 } }
    const text = stateSummary({ lecture, segments: [one, two] })
    expect(text).toContain('Your card for this lesson')
    expect(text).toContain('- to get done: 看懂标准误')
    expect(text).toContain('- gets stuck: 把标准误当成标准差')
    expect(text).toContain('- why it works: 样本均值的波动更小')
    expect(text).toContain('- new words: "标准误 (standard error)" = 样本均值的标准差')
    expect(text).toContain('they have to see: 平均数越来越挤 (sampling, not shown yet); 两条曲线一宽一窄 (plot)')
    expect(text).toContain('- at the end they try: 解释为什么样本越大标准误越小')
    expect(text).toContain('- leads on to: 置信区间')
    expect(text).toContain('Learner is at: s1 step 2/2')
    expect(text).toContain('On the board: a (write), p (plot)')
    expect(text).toContain('Reserved IDs outside the current playback (do not reuse): b')
  })
})
