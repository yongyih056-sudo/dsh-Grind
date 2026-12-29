/** 一门课从头走到尾：摸底、排课、改路线、一节节上、小测、回看。走真的接口和真的工具，导师的话由测试来说。 */
import { describe, expect, it, vi } from 'vitest'

import { COURSE_PREFIX } from '../src/host/course/http.js'
import { STUDY_PREFIX } from '../src/host/http-study.js'
import { API_PREFIX as LECTURE_PREFIX } from '../src/host/lecture/http.js'
import { courseView } from '../src/model/course/guide.js'
import { dayDate, lessonKey, localDay, splitKey, waysOf } from '../src/model/course/types.js'
import type { CourseView, PlanLesson } from '../src/model/course/types.js'
import { tidyUnits, unitsOf } from '../src/model/course/units.js'
import { PREPARED } from './lecture/lesson.js'
import { BASICS, heard, lesson, PLAN, planned, quiz, QUESTIONS, start, TEACH } from './course-flow.js'
import type { Started } from './course-flow.js'

describe('摸底和排课', () => {
  it('普通对话没有课程的规则；课程确认路线前只有课程工具，确认后才有白板工具', async () => {
    const it = await start()
    expect((await it.sees(await it.agent('plain'))).names).toEqual([])
    const seen = await it.sees(it.a)
    expect(seen.names.sort()).toEqual(['course_ask', 'course_plan', 'course_quiz'])
    expect(seen.text).toContain('[Course State]')
    expect(seen.text).toContain('Call course_ask now')
    expect(it.asked()[0]).toContain('我想学「极限和导数」')
  })

  it('标准题和导师的题都答完，才轮到排课；答案原样交给导师', async () => {
    const it = await start()
    await expect(it.use(it.a, 'course_plan', PLAN)).rejects.toThrow()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const first = await it.post('/basics', { answers: BASICS })
    expect(first.view.phase).toBe('asking')
    expect(it.asked()).toHaveLength(1)
    const second = await it.post('/answers', { roundId: first.view.asking!.id, answers: ['求导', null] })
    expect(second.view.phase).toBe('planning')
    expect(it.asked().at(-1)).toContain('请按我的回答排课')
    const { text } = await it.sees(it.a)
    expect(text).toContain('- 什么时候考？ → 明天')
    expect(text).toContain('- 最怕哪种题？ → (left it to you)')
  })

  it('导师没说单选还是多选，三个选项以上就能多选；说了只能选一个就照它', async () => {
    const it = await start()
    const three = ['看懂论文', '自己做项目', '准备考试']
    await it.use(it.a, 'course_ask', { questions: [{ question: '学完想用它做什么？', options: three }, { question: '用的哪一本教材？', options: three, multi: false }, { question: '学过导数吗？', options: ['学过', '没学过'] }] })
    const { view } = await it.post('/basics', { answers: BASICS })
    expect(view.asking!.questions.map(({ multi }) => multi)).toEqual([true, false, false])
  })

  it('导师排的只是草稿，只有学习者能点头；点头之前开不了课', async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', '计算'] })
    expect(await it.use(it.a, 'course_plan', PLAN)).toMatchObject({ ok: true, rev: 1, lessonCount: 3 })
    expect((await it.post('/lesson', { lessonId: 'l1' })).status).toBe(409)
    expect((await it.sees(it.a)).names.some((name) => /confirm/.test(name))).toBe(false)
    expect((await it.sees(it.a)).names.sort()).toEqual(['course_ask', 'course_plan', 'course_quiz'])
    expect((await it.post('/plan/confirm', { rev: 9, today: '2026-12-24' })).status).toBe(409)
    const done = await it.post('/plan/confirm', { rev: 1, today: '2026-12-24' })
    expect(done.view).toMatchObject({ phase: 'learning', next: 'l1', course: { startOn: '2026-12-24' } })
    expect((await it.sees(it.a)).names.sort()).toEqual(['course_ask', 'course_plan', 'course_quiz', 'whiteboard_pictures', 'whiteboard_teach'])
  })

  it('学习者自己改：换顺序、改名、加一节、删一节；上过的删不掉', async () => {
    const it = await planned()
    await heard(it, 'l1')
    const [first, second, exam] = PLAN.lessons
    const edited = await it.post('/plan/edit', { rev: 1, lessons: [{ id: 'l1', ...first }, { kind: 'lesson', title: '练十道', goal: '', points: [], minutes: 15, day: 2 }, { id: 'l3', ...exam, title: '最后一考' }] })
    expect(edited.view.lessons.map(({ id, title }) => [id, title])).toEqual([['l1', '极限'], ['l4', '练十道'], ['l3', '最后一考']])
    expect(edited.view.course.plan).toMatchObject({ rev: 2, by: 'learner' })
    expect((await it.post('/plan/edit', { rev: 2, lessons: [{ id: 'l2', ...second }] })).status).toBeGreaterThanOrEqual(400)
    // 导师改路线时照着这份改，学习者自己写的都得看得见
    const { text } = await it.sees(it.a)
    expect(text).toContain('"最后一考", day 3 (2026-12-26), 20 min, not started; goal: "会做模拟考"; points: "要点"')
    expect(text).toContain('"练十道", day 2 (2026-12-25), 15 min, not started')
    expect(text).toMatch(/l1 "极限 \(Limit\)"[^\n]*taught, quiz not taken; taught: [^;]*$/m)
    // 别处已经改过，旧的一份交上来不算
    expect((await it.post('/plan/edit', { rev: 1, lessons: [{ id: 'l1', ...first }] })).status).toBe(409)
  })

  it('参数不对时说清楚哪里不对，什么都不存', async () => {
    const it = await start()
    await expect(it.use(it.a, 'course_ask', { questions: [{ question: '选哪个？', options: ['同一个', '同一个'] }] })).rejects.toThrow(/question 1.*must all be different/)
    expect((await it.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view).toMatchObject({ course: { rounds: [] } })
    // 有的模型把数组写成一段文字
    await expect(it.use(it.a, 'course_ask', { questions: JSON.stringify(QUESTIONS.questions) })).resolves.toMatchObject({ ok: true, questionCount: 2 })
  })
})

describe('一节节上课', () => {
  it('讲课写进这一节自己的白板；讲完、测完才算上完', async () => {
    const it = await planned()
    await it.post('/lesson', { lessonId: 'l1' })
    expect(it.asked().at(-1)).toContain('开始上第 1 节「极限」')
    expect(String((await it.use(it.a, 'whiteboard_teach', TEACH)).next)).toContain('call course_quiz now for lesson l1')
    const mid = (await it.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view as CourseView
    expect(mid.lessons[0]).toMatchObject({ started: true, taught: false, done: false })
    expect(((await it.call(`${LECTURE_PREFIX}/state?sessionId=${lessonKey('a', 'l1')}`)).body.view as { segments: unknown[] }).segments).toHaveLength(1)

    await heard(it, 'l1')
    await it.use(it.a, 'course_quiz', quiz('l1'))
    const before = ((await it.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view as CourseView).lessons[0]!
    expect(before).toMatchObject({ taught: true, done: false, quiz: { answered: 0, done: false } })
    // 没答的题，答案不会先送到界面上
    expect(before.quiz!.items.every((item) => item.right === undefined && item.why === undefined)).toBe(true)

    // 选项存的时候洗过牌，正确答案不会总在同一个位置
    const two = before.quiz!.items[0]!.options.indexOf('2')
    const right = await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index: 0, choice: two })
    expect(right.view.lessons[0]!.quiz!.items[0]).toMatchObject({ chosen: two, right: two, why: '数一数' })
    expect((await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index: 0, choice: 0 })).status).toBe(409)
    // 做到一半回主页：主页说得出做了几题
    expect((await it.call(`${STUDY_PREFIX}/topics`)).body.topics[0]!.course!.next).toMatchObject({ no: 1, quiz: { answered: 1, total: 2 } })
    const end = await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index: 1, choice: null })
    expect(end.view).toMatchObject({ next: 'l2', lessons: [{ done: true, quiz: { correct: 1, done: true } }, { done: false }, { done: false }] })
    expect((await it.sees(it.a)).text).toMatch(/quiz: 1 of 2 answered correctly\n[^]*Uncertain in quizzes[^\n]*\n- l1 "2 \+ 2 = \?" \(chose "not sure"; right: "4"\)/)
  })

  it('回看不再叫导师，也不会退回没上完；再测一次是新的一份', async () => {
    const it = await planned()
    await heard(it, 'l1')
    await it.use(it.a, 'course_quiz', quiz('l1'))
    for (const index of [0, 1]) await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index, choice: 0 })
    const calls = it.asked().length
    await it.post('/lesson', { lessonId: 'l1' })
    expect(it.asked()).toHaveLength(calls)
    await it.post('/quiz', { lessonId: 'l1' })
    expect(it.asked().at(-1)).toContain('再出一份新的小测')
    await it.use(it.a, 'course_quiz', quiz('l1'))
    const { view } = await it.post('/lesson', { lessonId: 'l1' })
    expect(view.lessons[0]).toMatchObject({ done: true, quiz: { no: 2, answered: 0 } })
  })

  it('没开过的课，导师写不进去；下一节先备好第一段，点开就能听；测试不用白板', async () => {
    const it = await planned()
    await expect(it.use(it.a, 'whiteboard_teach', { ...TEACH, lesson: 'l2' })).rejects.toThrow(/l2 has not been opened/)
    // 路线一点头，第一节的第一段就开始备了
    expect(it.asked().at(-1)).toContain('先把第 1 节')
    await it.use(it.a, 'whiteboard_teach', { ...TEACH, last: false, lesson: 'l1' })
    const before = it.asked().length
    const opened = await it.post('/lesson', { lessonId: 'l1' })
    expect(opened.view.course.open).toBe('l1')
    expect(it.asked()).toHaveLength(before)
    await it.post('/lesson', { lessonId: 'l3' })
    expect(it.asked().at(-1)).toContain('我来做第 3 节「模拟考」，请出题')
    await expect(it.use(it.a, 'whiteboard_teach', TEACH)).rejects.toThrow(/rejected/)
    await it.use(it.a, 'course_quiz', quiz('l3'))
    await it.post('/quiz/answer', { lessonId: 'l3', no: 1, index: 0, choice: 1 })
    expect((await it.post('/quiz/answer', { lessonId: 'l3', no: 1, index: 1, choice: 0 })).view.lessons[2]).toMatchObject({ done: true, taught: false })
  })

  it('重启以后都还在，主页上算一个主题，不会把每一节拆开列', async () => {
    const it = await planned()
    await heard(it, 'l1')
    await it.stop()
    const again = await start('review', it.root)
    const { topics } = (await again.call(`${STUDY_PREFIX}/topics`)).body
    expect(topics).toHaveLength(1)
    expect(topics[0]).toMatchObject({ sessionId: 'a', title: '极限和导数', mode: 'course', course: { phase: 'learning', done: 0, total: 3, next: { no: 1, title: '极限', started: true, taught: true } } })
  })
})

describe('怎么讲', () => {
  const wants = async (it: Started): Promise<string> => /How they want to be taught: (.*)/.exec((await it.sees(it.a)).text)![1]!
  const opening = (say: string, more = {}): Record<string, unknown> => ({ kind: 'lesson', title: '杯子里的茶', steps: [{ say, do: { type: 'write', id: 'n', text: '越来越近' } }, { say: '就这样' }], card: { ...PREPARED.card, words: [{ word: '极限', en: 'limit', plain: '越来越靠近的那个数' }] }, ...more })

  it('没说就交给导师定；上课中途也能换，导师看得到，不为这个叫它', async () => {
    const it = await planned()
    expect(await wants(it)).toMatch(/^left to you/)
    const before = it.asked().length
    expect((await it.post('/way', { way: 'direct' })).view.course.way).toBe('direct')
    expect(await wants(it)).toBe('direct')
    await it.post('/way', { way: '多举厨房里的例子' })
    expect(await wants(it)).toBe('in their own words: "多举厨房里的例子"')
    expect((await it.post('/way', { way: null })).view.course.way).toBeUndefined()
    expect((await it.post('/way', { way: ' ' })).status).toBe(400)
    expect(it.asked()).toHaveLength(before)
  })

  it('开课时说的听法存得住，重启还在', async () => {
    const it = await start()
    await it.post('/basics', { answers: BASICS, way: 'direct', learn: 'tell' })
    await it.stop()
    const again = await start('review', it.root)
    expect(await wants(again)).toBe('direct')
    expect((await again.sees(again.a)).text).toContain('How they want to learn: tell')
    // 以前只有一个选项时存下来的「我先试试」，现在算学法
    expect(waysOf({ way: 'try' })).toEqual({ way: undefined, learn: 'try' })
  })

  it('课名写成一句问话、漏了英文、目标看不见摸不着，退一次；再写成这样也收下，学习者自己能改', async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
    const bookish = { note: '从头讲起', lessons: [{ ...lesson('为什么越来越近？'), en: undefined, goal: '理解极限的概念' }] }
    await expect(it.use(it.a, 'course_plan', bookish)).rejects.toThrow(/"en" is missing[\s\S]*is a question[\s\S]*cannot be seen from outside/)
    expect(await it.use(it.a, 'course_plan', bookish)).toMatchObject({ ok: true })
  })

  it('一节课的第一段没有备课卡就退回，只退一次；收下以后导师一直看得到自己的卡', async () => {
    const it = await planned()
    await it.post('/lesson', { lessonId: 'l1' })
    expect((await it.sees(it.a)).text).toContain('Work out its "card" first')
    await expect(it.use(it.a, 'whiteboard_teach', opening('这杯茶 90 度，放在桌上。', { card: undefined }))).rejects.toThrow(/this part: the first part of a lesson needs "card"/)
    await expect(it.use(it.a, 'whiteboard_teach', opening('这杯茶 90 度，放在桌上。', { card: undefined }))).resolves.toMatchObject({ ok: true })
    await it.post('/lesson', { lessonId: 'l2' })
    await expect(it.use(it.a, 'whiteboard_teach', opening('先记住极限这个词。'))).rejects.toThrow(/step 1: "极限" is a new word/)
    await it.use(it.a, 'whiteboard_teach', opening('这杯茶 90 度，放在桌上。'))
    const { text } = await it.sees(it.a)
    expect(text).toContain(`- to get done: ${PREPARED.card.want}`)
    expect(text).toContain('- new words: "极限 (limit)" = 越来越靠近的那个数. Not said yet: "极限"')
  })

  it('要直接讲重点的，名字一开口就能说', async () => {
    const it = await planned()
    await it.post('/way', { way: 'direct' })
    await it.post('/lesson', { lessonId: 'l1' })
    await expect(it.use(it.a, 'whiteboard_teach', opening('极限，就是越来越靠近的那个数。'))).resolves.toMatchObject({ ok: true })
  })
})

describe('每天学了多少', () => {
  it('只记真做过的：听了几步、答了几题，和第一次来的时间', async () => {
    const it = await planned()
    const empty = (await it.call(`${STUDY_PREFIX}/activity`)).body
    expect(empty.days).toEqual([])
    await heard(it, 'l1')
    await it.use(it.a, 'course_quiz', quiz('l1'))
    await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index: 0, choice: 0 })
    await vi.waitFor(async () => {
      const { days, firstAt } = (await it.call(`${STUDY_PREFIX}/activity`)).body
      expect(days).toEqual([{ date: localDay(), steps: 1, answers: 1 }])
      expect(localDay(new Date(String(firstAt)))).toBe(localDay())
    })
  })
})

describe('单元和知识点', () => {
  const row = (title: string, unit?: string, kind: PlanLesson['kind'] = 'lesson') => ({ title, kind, ...(unit === undefined ? {} : { unit }) })
  const names = (rows: ReturnType<typeof row>[]) => unitsOf(rows).map(({ name, lessons }) => [name, lessons.length])
  it('导师写了单元名就按名字归；以前没写的课，靠阶段测验分', () => {
    expect(names([row('a', '向量'), row('b', '向量'), row('c', '矩阵')])).toEqual([['向量', 2], ['矩阵', 1]])
    const old = [row('a'), row('b'), row('阶段测验一：向量和方程组', undefined, 'test'), row('c'), row('d'), row('综合测验：从头到尾', undefined, 'test')]
    expect(names(old)).toEqual([['向量和方程组', 3], ['从头到尾', 3]])
    // 开头就摸底测一次，不会自己成一个单元；课少的不分
    expect(names([row('摸底', undefined, 'test'), row('a'), row('b'), row('c'), row('模拟考', undefined, 'test')])).toEqual([[undefined, 5]])
    expect(names([row('a'), row('b'), row('小测', undefined, 'test'), row('c')])).toEqual([[undefined, 4]])
  })
  it('挪了位置以后，一个单元不会断成两截', () => {
    expect(tidyUnits([row('a', '向量'), row('x', '矩阵'), row('b', '向量'), row('y', '矩阵')]).map(({ unit }) => unit)).toEqual(['向量', '矩阵', '矩阵', '矩阵'])
  })

  it('课多了必须分单元，说清楚缺哪一节', async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
    const many = ['一', '二', '三', '四', '五'].map((title, i) => ({ ...lesson(title, i + 1), ...(i === 3 ? {} : { unit: '极限' }) }))
    await expect(it.use(it.a, 'course_plan', { note: '分单元', lessons: many })).rejects.toThrow('lesson 4 has no unit')
    await it.use(it.a, 'course_plan', { note: '分单元', lessons: many.map((one) => ({ ...one, unit: '极限' })) })
    expect((await it.post('/plan/edit', { rev: 1, lessons: many.map((one) => ({ ...one, unit: '极限入门' })) })).view.lessons.map(({ unit }) => unit)).toEqual(Array(5).fill('极限入门'))
  })

  it('大课排得下：各单元不一样长，改一处整张单子也存得下', async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
    const sizes = [6, 8, 5, 4, 3, 7, 8, 6, 5, 8]
    const point = '线性组合（linear combination）：把几支箭头各自放大缩小以后，再头尾相接地加起来，能走到哪里'
    const big = sizes.flatMap((size, u) => Array.from({ length: size }, (_, i) => ({ ...lesson(`第 ${u + 1} 块的第 ${i + 1} 节`, u * 7 + i + 1), unit: `向量空间与线性映射（Vector spaces）${u + 1}`, goal: '给两支箭头，说得出它们走不走得遍整张地图，走不遍时能指出哪些地方去不了，再换两支箭头自己验证一遍，说清为什么', points: Array.from({ length: 6 }, (_, n) => `${point} ${n + 1}`), ask: '两支箭头什么时候走得遍整张地图，什么时候走不遍？' })))
    // 比 64 KB 大：以前的上限，这样一份改完存不进去
    expect(Buffer.byteLength(JSON.stringify(big))).toBeGreaterThan(64 * 1024)
    await it.use(it.a, 'course_plan', { note: '一整门课', lessons: big })
    const edited = await it.post('/plan/edit', { rev: 1, lessons: big.map((one, i) => (i === 40 ? { ...one, title: '我改的名字' } : one)) })
    expect(edited.view.lessons[40]!.title).toBe('我改的名字')
    expect(unitsOf(edited.view.lessons).map(({ lessons }) => lessons.length)).toEqual(sizes)
  })

  it('每个知识点讲没讲过、考得怎么样，都从真做过的事里算出来', async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
    await it.use(it.a, 'course_plan', { note: '一节', lessons: [{ ...lesson('极限'), points: ['左右极限', '无穷小'] }, lesson('导数', 2)] })
    await it.post('/plan/confirm', { rev: 1, today: '2026-12-24' })
    await it.post('/lesson', { lessonId: 'l1' })
    const marks = async () => (await it.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view as CourseView
    const board = { sessionId: lessonKey('a', 'l1') }
    await it.use(it.a, 'whiteboard_teach', { ...TEACH, covers: [1], last: false })
    // 备好了还没听，不算讲过
    expect((await marks()).lessons[0]!.marks.map(({ heard }) => heard)).toEqual([false, false])
    expect((await it.sees(it.a)).text).toContain('1) 左右极限; 2) 无穷小')
    const [first] = ((await it.call(`${LECTURE_PREFIX}/state?sessionId=${board.sessionId}`)).body.view as { segments: { id: string }[] }).segments
    await it.call(`${LECTURE_PREFIX}/cursor`, { ...board, cursor: { segmentId: first!.id, step: 0 } })
    expect((await marks()).lessons[0]!.marks[0]).toMatchObject({ heard: false, part: first!.id })
    await it.call(`${LECTURE_PREFIX}/cursor`, { ...board, cursor: { segmentId: first!.id, step: 1 } })
    expect((await marks()).lessons[0]!.marks).toEqual([{ heard: true, part: first!.id, asked: 0, right: 0, missed: false }, { heard: false, asked: 0, right: 0, missed: false }])
    expect((await it.sees(it.a)).text).toContain('Points no part covers yet: 2')

    // 翻回去重听，已经听过的不会退回「还没讲」
    await it.call(`${LECTURE_PREFIX}/cursor`, { ...board, cursor: { segmentId: first!.id, step: 0 } })
    expect((await marks()).lessons[0]!.marks[0]!.heard).toBe(true)

    const paper = quiz('l1').questions.map((question, i) => ({ ...question, point: i + 1 }))
    await expect(it.use(it.a, 'course_quiz', { lesson: 'l1', questions: [{ ...paper[0]!, point: 3 }, paper[1]!] })).rejects.toThrow('points 1 to 2')
    await it.use(it.a, 'course_quiz', { lesson: 'l1', questions: paper })
    const { items } = (await marks()).lessons[0]!.quiz!
    // 还没答的题，连考的是哪个知识点也不说
    expect(items[0]).toEqual({ question: '1 + 1 = ?', options: expect.any(Array) as unknown })
    await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index: 0, choice: items[0]!.options.indexOf('1') })
    await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index: 1, choice: items[1]!.options.indexOf('4') })
    expect((await marks()).lessons[0]!.marks.map(({ asked, right, missed }) => [asked, right, missed])).toEqual([[1, 0, true], [1, 1, false]])
  })
})

describe('下课以后找得到每个知识点', () => {
  /** 一节课三个知识点，导师只标了前两个。 */
  const three = async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: BASICS })
    await it.post('/answers', { roundId: view.asking!.id, answers: ['求导', null] })
    await it.use(it.a, 'course_plan', { note: '一节', lessons: [{ ...lesson('生产可能性'), points: ['两个方向', '图上的点', '整条线移动'] }, lesson('导数', 2)] })
    await it.post('/plan/confirm', { rev: 1, today: '2026-12-24' })
    await it.post('/lesson', { lessonId: 'l1' })
    const board = { sessionId: lessonKey('a', 'l1') }
    const first = async () => (await it.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view as CourseView
    const segments = async () => ((await it.call(`${LECTURE_PREFIX}/state?sessionId=${board.sessionId}`)).body.view as { segments: { id: string; covers?: number[] }[] }).segments
    const hear = (segmentId: string, step = 1) => it.call(`${LECTURE_PREFIX}/cursor`, { ...board, cursor: { segmentId, step } })
    const teach = (more: object) => it.use(it.a, 'whiteboard_teach', { ...TEACH, ...more })
    await teach({ covers: [1], last: false })
    return { ...it, board, segments, hear, teach, marks: async () => (await first()).lessons[0]!.marks, note: async () => (await first()).lessons[0]! }
  }
  const part = (id: string) => ({ steps: [{ say: '看这里', do: { type: 'write', id, text: '往外移' } }, { say: '就这样' }] })

  it('最后一段还有没标到的，退回一次说清是哪几个；第二次照收', async () => {
    const it = await three()
    await expect(it.teach({ ...part('m'), covers: [2] })).rejects.toThrow('points no part covers: 3) 整条线移动')
    expect(await it.teach({ ...part('m'), covers: [2] })).toMatchObject({ ok: true })
  })
  it('整节放完，没标到的说找不到，不算听过；补讲听完才算，还能点回去', async () => {
    const it = await three()
    await it.teach({ ...part('m'), covers: [2] }).catch(() => undefined)
    await it.teach({ ...part('m'), covers: [2] })
    const [one, two] = await it.segments()
    await it.hear(one!.id)
    expect((await it.marks())[2]).toEqual({ heard: false, asked: 0, right: 0, missed: false })
    await it.hear(two!.id)
    expect(await it.note()).toMatchObject({ taught: true, marks: [{ heard: true, part: one!.id }, { heard: true, part: two!.id }, { heard: false, unfound: true }] })
    expect((await it.sees(it.a)).text).toContain('no part covers: "整条线移动"')

    await it.call(`${LECTURE_PREFIX}/question`, { ...it.board, text: '请补讲第 3 个', known: true, point: 3 })
    // 导师忘了标是第几个，程序记着
    await it.use(it.a, 'whiteboard_teach', { kind: 'answer', title: '线为什么会移动', ...part('x') })
    const extra = (await it.segments()).at(-1)!
    expect(extra.covers).toEqual([3])
    await it.call(`${LECTURE_PREFIX}/anchor`, { ...it.board, segmentId: extra.id, anchor: `${two!.id}:1` })
    await it.hear(extra.id, 0)
    expect((await it.marks())[2]).toMatchObject({ unfound: true })
    await it.hear(extra.id)
    expect((await it.marks())[2]).toMatchObject({ heard: true, part: extra.id })
    expect((await it.marks())[2]).not.toHaveProperty('unfound')
    expect((await it.note()).pauses).toEqual([])
  })
  it('以前的课整节都没标过，照旧算听过', () => {
    const at = '2026-12-24T01:00:00.000Z'
    const old = { v: 1 as const, sessionId: 'a', kind: 'review' as const, topic: '极限', locale: 'zh' as const, createdAt: at, rounds: [], lastLesson: 1, confirmedAt: at, plan: { rev: 1, note: '', by: 'tutor' as const, lessons: [{ id: 'l1', ...lesson('极限'), points: ['甲', '乙'] }] } }
    const lecture = { lecture: { v: 1 as const, sessionId: 'a--l1', topic: '极限', locale: 'zh' as const, createdAt: at, finishedAt: at, cursor: { segmentId: 's1', step: 0 } }, segments: [{ v: 1 as const, id: 's1', sessionId: 'a--l1', seq: 1, kind: 'lesson' as const, title: '极限', steps: [{ say: '看' }], last: true, createdAt: at }] }
    expect(courseView({ course: old, quizzes: [], lectureOf: () => lecture }).lessons[0]!.marks.map(({ heard, unfound }) => [heard, unfound])).toEqual([[true, undefined], [true, undefined]])
  })
})

describe('一点没学过的人', () => {
  const NEW = [{ question: '什么时候考？', answer: '明天' }, { question: '现在是什么感觉？', answer: '没学过，第一次接触' }]
  const [quizzing, open] = [QUESTIONS.questions, { question: '用的是哪本教材？', options: ['高教版', '人教版'], newcomer: true }]

  it('导师先出好的考点题一道都不弹，直接去排课', async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    const { view } = await it.post('/basics', { answers: NEW })
    expect(view).toMatchObject({ phase: 'planning', asking: null, course: { rounds: [] } })
    expect(it.asked().at(-1)).toContain('请按我的回答排课')
    expect((await it.sees(it.a)).text).toMatch(/Next: Call course_plan now/)
    expect(await it.use(it.a, 'course_plan', PLAN)).toMatchObject({ ok: true, rev: 1 })
  })
  it('导师的题来晚了也不弹，告诉它直接排课', async () => {
    const it = await start()
    expect((await it.post('/basics', { answers: NEW })).view.phase).toBe('planning')
    await expect(it.use(it.a, 'course_ask', QUESTIONS)).rejects.toThrow(/never learned this.*Plan the route now/)
    expect((await it.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view).toMatchObject({ phase: 'planning', asking: null })
  })
  it('不用懂也答得上来的那道留下，先到后到都一样', async () => {
    const early = await start()
    await early.use(early.a, 'course_ask', { questions: [...quizzing, open] })
    const { view } = await early.post('/basics', { answers: NEW })
    expect(view.asking?.questions.map(({ question }) => question)).toEqual([open.question])
    expect((await early.post('/answers', { roundId: view.asking!.id, answers: ['高教版'] })).view.phase).toBe('planning')
    const late = await start()
    await late.post('/basics', { answers: NEW })
    await late.use(late.a, 'course_ask', { questions: [...quizzing, open] })
    expect(((await late.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view as CourseView).asking?.questions).toHaveLength(1)
  })
  it('学过一些的，照旧都问', async () => {
    const it = await start()
    await it.use(it.a, 'course_ask', QUESTIONS)
    expect((await it.post('/basics', { answers: [{ question: '现在是什么感觉？', answer: '学过，大部分忘光了' }] })).view.asking?.questions).toHaveLength(2)
  })
})

describe('考前复习', () => {
  it('不先认定学过：照学生说的来，换了基础，导师看到的就不一样', async () => {
    const seen = async (answer: string): Promise<string> => {
      const it = await start()
      await it.use(it.a, 'course_ask', QUESTIONS)
      await it.post('/basics', { answers: [{ question: '什么时候考？', answer: '明天' }, { question: '现在是什么感觉？', answer }] })
      return (await it.sees(it.a)).text
    }
    const [fresh, rusty] = [await seen('没学过，第一次接触'), await seen('学过，大部分忘光了')]
    expect(fresh).toContain('现在是什么感觉？ → 没学过，第一次接触')
    expect(rusty).toContain('现在是什么感觉？ → 学过，大部分忘光了')
    // 排课阶段先给“第一次学”的路线提示；整份讲课规则等确认路线后再给。
    expect(fresh).toContain('Start on day 1 with one prerequisite, a worked example and an independent question before any test.')
    expect(rusty).not.toContain('Start on day 1 with one prerequisite')
    for (const text of [fresh, rusty]) expect(text).not.toContain('has seen this before')
  })
})

describe('日期和编号', () => {
  it('第几天落在哪一天，跨月跨年都对', () => {
    expect([dayDate('2026-12-24', 1), dayDate('2026-12-24', 3), dayDate('2026-12-24', 9), dayDate('2028-02-28', 2)]).toEqual(['2026-12-24', '2026-12-26', '2027-01-01', '2028-02-29'])
  })
  it('一节课的编号拆得回来', () => {
    expect([splitKey(lessonKey('a--b', 'l12')), splitKey('plain')]).toEqual([{ sessionId: 'a--b', lessonId: 'l12' }, { sessionId: 'plain', lessonId: undefined }])
  })
})
