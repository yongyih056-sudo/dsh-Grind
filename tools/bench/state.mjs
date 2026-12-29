import { writeFileSync } from 'node:fs'
import { courseSummary, courseView } from '../../lib/model/course/guide.js'
import { stateSummary } from '../../lib/model/lecture/guide.js'
import { demosFor } from '../../lib/host/lecture/demos.js'
import { LectureStore } from '../../lib/host/lecture/store.js'
import { CourseStore } from '../../lib/host/course/store.js'
import { registerCoursePrompt } from '../../lib/host/course/prompt.js'
import { registerPrompt as registerLecturePrompt } from '../../lib/host/lecture/prompt.js'
import { measure } from './time.mjs'

const NOW = '2026-12-28T12:00:00.000Z'
const SESSION = 'sess-0'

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
      v: 1, id: `s${seq}`, sessionId, seq, kind: 'lesson', title: `Part ${seq}: a concrete idea`,
      steps, createdAt: NOW, covers: [1, 2], ...(p === parts - 1 ? { last: true } : {}),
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
const lectureRecords = new Map()
const segmentRecords = new Map()
for (let i = 1; i <= 39; i++) {
  const key = `${SESSION}--l${i}`
  const made = makeLecture(key, `Lesson ${i}`, 5, 6, true)
  lecturesByKey.set(key, made.view)
  lectureRecords.set(key, made.rawLecture)
  for (const seg of made.rawSegments) segmentRecords.set(`${key}--${seg.id}`, seg)
}
// Background sessions make the per-record tables realistically non-trivial.
for (let j = 1; j <= 200; j++) {
  const key = `noise-${j}`
  const made = makeLecture(key, `Noise topic ${j}`, 10, 6, true)
  lectureRecords.set(key, made.rawLecture)
  for (const seg of made.rawSegments) segmentRecords.set(`${key}--${seg.id}`, seg)
}

const tellings = (key) => (lecturesByKey.has(key) ? [lecturesByKey.get(key)] : [])
const localDay = '2026-12-28'
const courseV = { course, quizzes, lectureOf: (id) => tellings(`${SESSION}--${id}`).at(-1), pastOf: () => [] }
const courseViewResult = courseView(courseV)

const timings = []
function bench(name, fn, iterations = 100, warmup = 10) {
  const result = measure(fn, iterations, { warmup })
  console.log(`${name.padEnd(50)} ${result.wallMs.toFixed(3)} ms/op  (${result.iterations} iters)`)
  timings.push({ name, wallMs: +result.wallMs.toFixed(3), cpuMs: +result.cpuMs.toFixed(3), iterations: result.iterations })
  return result.wallMs
}

const bigLecture = makeLecture(`${SESSION}--l1`, 'A topic with many prepared parts', 30, 6, false).view
bigLecture.lecture.cursor = { segmentId: 's30', step: 5 }
bigLecture.lecture.heardTo = 5
// Current segment s30 is not in the list above unless parts=30 quoted from from=1: it is.
bench('stateSummary (30 parts, 180 steps)', () => stateSummary(bigLecture, undefined, false), 100)
bench('stateSummary + demosFor (host prompt text)', () => stateSummary(bigLecture, undefined, false) + demosFor(bigLecture, undefined, undefined), 100)
bench('courseView (40 lessons, 39 with lectures/quizzes)', () => courseView(courseV), 100)
bench('courseSummary (40 lessons, 78 quizzes)', () => courseSummary(courseViewResult, undefined, localDay), 50)

let segmentScans = 0
const fakeLectureDomain = {
  table(name) {
    if (name === 'lectures') return { get: (id) => lectureRecords.get(id), entries: () => lectureRecords.entries() }
    if (name === 'segments') return { entries: () => { segmentScans++; return segmentRecords.entries() } }
    throw new Error(`unexpected table ${name}`)
  },
}
const lectureStore = new LectureStore(fakeLectureDomain)
let tellingCalls = 0
let lectureViewCalls = 0
let lectureBestCalls = 0
const countedLectures = {
  tellings(key) { tellingCalls++; return lectureStore.tellings(key) },
  tellingsMany(keys) { return lectureStore.tellingsMany(keys) },
  view(key, no) { lectureViewCalls++; return lectureStore.view(key, no) },
  best(key) { lectureBestCalls++; return lectureStore.best(key) },
  need: (key) => lectureStore.need(key),
  sessionIds: () => lectureStore.sessionIds(),
  change: fakeLectureDomain,
}
fakeLectureDomain.change = fakeLectureDomain
const quizRecords = new Map()
for (const q of quizzes) quizRecords.set(`${q.lessonId}-${q.no}`, q)
for (let j = 0; j < 500; j++) quizRecords.set(`noise-${j}`, { v: 1, sessionId: `noise-${j}`, lessonId: 'l1', no: 1, createdAt: NOW, questions: [], answers: [] })
const courseRecords = new Map([[SESSION, course]])
const fakeCourseDomain = {
  table(name) {
    if (name === 'courses') return { get: (id) => courseRecords.get(id), entries: () => courseRecords.entries() }
    if (name === 'quizzes') return { entries: () => quizRecords.entries() }
    throw new Error(`unexpected table ${name}`)
  },
}
const courseStore = new CourseStore(fakeCourseDomain, countedLectures)
bench('LectureStore.view (3.6k global segments)', () => lectureStore.view(`${SESSION}--l1`), 200)
bench('CourseStore.view (40 lectures, 80+500 quizzes)', () => courseStore.view(SESSION), 20)

const sections = []
const contexts = []
const stubPrompt = {
  section(options) { sections.push(options); return () => {} },
  context(options) { contexts.push(options); return () => {} },
}
registerCoursePrompt(stubPrompt, courseStore, countedLectures, () => true, () => false)
registerLecturePrompt(stubPrompt, lectureStore, () => true)
const assembly = { agent: { id: SESSION } }
const counters = (() => {
  let viewCalls = 0
  const original = courseStore.view.bind(courseStore)
  courseStore.view = (...args) => { viewCalls++; return original(...args) }
  let tellCalls = 0
  const originalTellings = countedLectures.tellings.bind(countedLectures)
  countedLectures.tellings = (...args) => { tellCalls++; return originalTellings(...args) }
  segmentScans = 0; lectureViewCalls = 0; lectureBestCalls = 0
  const courseContext = contexts.find((context) => context.name === 'learning-course:state')
  courseContext.text(assembly)
  console.log(`per learning-course:state context: CourseStore.view=${viewCalls}, lecture.tellings=${tellCalls}, lecture.view=${lectureViewCalls}, lecture.best=${lectureBestCalls}, segments.entries=${segmentScans}`)
  if (segmentScans > 1) process.exitCode = 1
  return { courseViewCalls: viewCalls, lectureTellingsCalls: tellCalls, lectureViewCalls, lectureBestCalls, segmentScans }
})()
for (const [index, context] of contexts.entries()) {
  bench(`systemPrompt.context[${index}] (${context.name})`, () => context.text(assembly), 10, 2)
}
for (const [index, section] of sections.entries()) {
  bench(`systemPrompt.section[${index}] (${section.name})`, () => section.text(assembly), 10, 2)
}
writeFileSync(new URL('./state.json', import.meta.url), JSON.stringify({ ...counters, timings }, null, 2) + '\n', 'utf8')

console.log(`record counts: lectures=${lectureRecords.size} segments=${segmentRecords.size} quizzes=${quizRecords.size}`)
console.log(`CourseStore.view lecture tellings calls: ${(() => { tellingCalls = 0; courseStore.view(SESSION); return tellingCalls })()}`)
console.log(`bigLecture parts=${bigLecture.segments.length}, steps=${bigLecture.segments.reduce((n, s) => n + s.steps.length, 0)}`)
