/**
 * Prompt-size benchmark: how many characters/tokens the tutor sees on a typical turn.
 *
 * Run after `pnpm build`:
 *   node tools/bench/tokens.mjs
 *
 * The token column is a rough estimate (CJK characters count as one token,
 * other characters as four per token), not a model tokenizer. It is meant for
 * comparing revisions of the same prompt, not for billing.
 */
import { writeFileSync } from 'node:fs'

import { BOOK_PROTOCOL, EXAM_PROTOCOL, PAPER_PROTOCOL, WEB_PROTOCOL } from '../../lib/host/book/protocol.js'
import { COURSE_PROTOCOL } from '../../lib/host/course/protocol.js'
import { COURSE_PROTOCOL_INTAKE, COURSE_PROTOCOL_PLANNING } from '../../lib/host/course/protocol-split.js'
import { courseProtocols } from '../../lib/host/course/prompt.js'
import { LECTURE_PROTOCOL, LESSON_KINDS_PROTOCOL } from '../../lib/host/lecture/protocol.js'
import { TUTOR_PROTOCOL } from '../../lib/host/tutor/protocol.js'
import { demosFor } from '../../lib/host/lecture/demos.js'
import { toSpec } from '../../lib/host/lecture/tool-spec.js'
import { courseSummary, courseView } from '../../lib/model/course/guide.js'
import { AskArgsSchema, PlanArgsSchema, QuizArgsSchema } from '../../lib/model/course/schema.js'
import { stateSummary } from '../../lib/model/lecture/guide.js'
import { TeachArgsSchema } from '../../lib/model/lecture/schema.js'
import { measure } from './time.mjs'

const NOW = '2026-12-28T12:00:00.000Z'
const SESSION = 'sess-0'
const TODAY = '2026-12-28'

const estimateTokens = (text) => {
  const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length
  return cjk + Math.ceil((text.length - cjk) / 4)
}

function makeLecture(key, topic, parts = 5, stepsPerPart = 6, finished = true, from = 1) {
  const sessionId = key
  const segments = []
  for (let p = 0; p < parts; p++) {
    const seq = from + p
    const steps = Array.from({ length: stepsPerPart }, (_, j) => ({
      say: `This is spoken line ${j + 1} of part ${seq}. It explains one idea with a concrete number and a short reason.`,
      ...(j === 1 ? { do: { type: 'write', id: `w${seq}_${j}`, text: `Part ${seq}: **${j + 1}** with $x^2$ and a short note.` } } : {}),
      ...(j === 4 ? { do: { type: 'write', id: `w${seq}_${j}`, text: `Check: $2x = ${2 * j}$` } } : {}),
    }))
    segments.push({
      v: 1, id: `s${seq}`, sessionId, seq, kind: 'lesson', title: `Part ${seq}: a concrete idea`, steps, createdAt: NOW,
      covers: [1, 2], ...(p === parts - 1 ? { last: true } : {}),
    })
  }
  const last = from + parts - 1
  const lecture = {
    v: 1, sessionId, topic, locale: 'en', rules: 1, createdAt: NOW,
    ...(finished ? { finishedAt: NOW } : {}), heardTo: last, from, cursor: { segmentId: `s${last}`, step: stepsPerPart - 1 },
  }
  return { rawLecture: lecture, rawSegments: segments, view: { lecture, segments } }
}

function makeLesson(i) {
  return {
    id: `l${i}`, kind: 'lesson', title: `Lesson ${i}: a useful idea`, en: `Useful idea ${i}`,
    ask: `How does idea ${i} work?`, goal: `Explain idea ${i} with an example.`,
    points: [`idea ${i}: its definition and use`, `example ${i}: a concrete case with numbers`],
    minutes: 30, day: i, unit: `Unit ${Math.ceil(i / 5)}`,
  }
}

const lessons = Array.from({ length: 40 }, (_, i) => makeLesson(i + 1))
const course = {
  v: 1, sessionId: SESSION, kind: 'short', topic: 'A short course on calculus ideas', locale: 'en', createdAt: NOW,
  basics: [{ question: 'What do you want to be able to do?', answer: 'Use derivatives with confidence.' }],
  rounds: [], plan: { rev: 1, note: 'A first route', lessons, by: 'tutor' },
  lastLesson: 40, open: 'l40', confirmedAt: NOW, startOn: '2026-12-01',
}
const quizzes = []
for (let i = 1; i <= 39; i++) {
  for (let no = 1; no <= 2; no++) {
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

const lecturesByKey = new Map()
for (let i = 1; i <= 39; i++) {
  const key = `${SESSION}--l${i}`
  lecturesByKey.set(key, makeLecture(key, `Lesson ${i}`, 5, 6, true).view)
}
const tellings = (key) => (lecturesByKey.has(key) ? [lecturesByKey.get(key)] : [])
const courseV = { course, quizzes, lectureOf: (id) => tellings(`${SESSION}--${id}`).at(-1), pastOf: () => [] }
const view = courseView(courseV)
const { plan: _plan, confirmedAt: _confirmedAt, open: _open, ...courseBase } = course
const askingCourse = { ...courseBase, lastLesson: 0, rounds: [{ id: 'r1', askedAt: NOW, questions: [], answers: undefined }] }
const planningCourse = { ...courseBase, lastLesson: 0, rounds: [{ id: 'r1', askedAt: NOW, questions: [], answers: ['yes'] }] }
const askingView = courseView({ course: askingCourse, quizzes: [], lectureOf: () => undefined, pastOf: () => [] })
const planningView = courseView({ course: planningCourse, quizzes: [], lectureOf: () => undefined, pastOf: () => [] })

const bigLecture = makeLecture(`${SESSION}--l1`, 'A topic with many prepared parts', 30, 6, false).view
bigLecture.lecture.cursor = { segmentId: 's30', step: 5 }
bigLecture.lecture.heardTo = 5

const demoLesson = {
  id: 'l1', kind: 'lesson', title: '标准误', en: 'Standard error', ask: '标准误衡量什么？',
  goal: '解释标准误', points: ['标准误的定义', '抽样分布'], minutes: 20, day: 1,
}

const text = {
  'protocol.lecture': LECTURE_PROTOCOL,
  'protocol.lecture.kinds': LESSON_KINDS_PROTOCOL,
  'protocol.course': COURSE_PROTOCOL,
  'protocol.course.intake': COURSE_PROTOCOL_INTAKE,
  'protocol.course.planning': COURSE_PROTOCOL_PLANNING,
  'protocols.course.intake': courseProtocols(askingCourse).join('\n\n'),
  'protocols.course.planning': courseProtocols(planningCourse).join('\n\n'),
  'protocols.course.learning': courseProtocols(course).join('\n\n'),
  'protocol.book': BOOK_PROTOCOL,
  'protocol.exam': EXAM_PROTOCOL,
  'protocol.paper': PAPER_PROTOCOL,
  'protocol.web': WEB_PROTOCOL,
  'protocol.tutor': TUTOR_PROTOCOL,
  'schema.whiteboard_teach': JSON.stringify(toSpec(TeachArgsSchema)),
  'schema.course_ask': JSON.stringify(toSpec(AskArgsSchema)),
  'schema.course_plan': JSON.stringify(toSpec(PlanArgsSchema)),
  'schema.course_quiz': JSON.stringify(toSpec(QuizArgsSchema)),
  'state.lecture (30 parts)': stateSummary(bigLecture, undefined, false),
  'state.course (40 lessons)': courseSummary(view, undefined, TODAY),
  'state.course (planning)': courseSummary(planningView, undefined, TODAY),
  'state.course (intake)': courseSummary(askingView, undefined, TODAY),
  'demos (standard error)': demosFor(undefined, demoLesson, '统计'),
}

const rows = Object.entries(text).map(([name, value]) => ({
  name, chars: value.length, tokens: estimateTokens(value),
}))
const pick = (names) => rows.filter(({ name }) => names.includes(name))
const sum = (list) => list.reduce((total, row) => ({ chars: total.chars + row.chars, tokens: total.tokens + row.tokens }), { chars: 0, tokens: 0 })
const courseSchemas = ['schema.course_ask', 'schema.course_plan', 'schema.course_quiz']
const totals = {
  'course turn total (learning)': sum(pick(['protocols.course.learning', 'schema.whiteboard_teach', ...courseSchemas, 'state.course (40 lessons)', 'demos (standard error)'])),
  'course turn total (planning)': sum(pick(['protocols.course.planning', ...courseSchemas, 'state.course (planning)'])),
  'course turn total (intake)': sum(pick(['protocols.course.intake', ...courseSchemas, 'state.course (intake)'])),
}

const timings = [
  ['stateSummary (30 parts)', () => stateSummary(bigLecture, undefined, false), 20],
  ['courseSummary (40 lessons)', () => courseSummary(view, undefined, TODAY), 10],
  ['demosFor (standard error)', () => demosFor(undefined, demoLesson, '统计'), 20],
].map(([name, fn, iterations]) => {
  const result = measure(fn, iterations, { warmup: 5 })
  return { name, wallMs: +result.wallMs.toFixed(3), cpuMs: +result.cpuMs.toFixed(3), iterations: result.iterations }
})

console.log('name'.padEnd(30), 'chars'.padStart(8), '~tokens'.padStart(9))
for (const row of rows) console.log(row.name.padEnd(30), String(row.chars).padStart(8), String(row.tokens).padStart(9))
console.log('-'.repeat(50))
for (const [name, total] of Object.entries(totals)) console.log(name.padEnd(30), String(total.chars).padStart(8), String(total.tokens).padStart(9))
console.log('\ntimings (median, warmed):')
for (const row of timings) console.log(`${row.name.padEnd(30)} ${row.wallMs.toFixed(3)} ms/op  (${row.iterations} iters, cpu ${row.cpuMs.toFixed(3)} ms)`)

writeFileSync(new URL('./tokens.json', import.meta.url), JSON.stringify({ rows, totals, timings }, null, 2) + '\n', 'utf8')
