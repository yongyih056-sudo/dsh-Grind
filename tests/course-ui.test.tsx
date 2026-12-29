// @vitest-environment jsdom
/** 课程界面：摸底一题一题答、路线自己改、小测当场看对错。真实组件配假的接口。 */
import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CourseBoard } from '../src/client/course/index.js'
import { getCourse, loadCourse, openLesson, resetCourseForTests, showRoute } from '../src/client/course/state.js'
import { CourseToolCard } from '../src/client/course/toolcard.js'
import { CMU, FONT_FACES, familyOf, setBoardPrefs, SYSTEM } from '../src/client/lecture/prefs.js'
import { Tune } from '../src/client/lecture/views/controls.js'
import { setLocale } from '../src/client/text.js'
import { courseView } from '../src/model/course/guide.js'
import type { Course, PlanLesson, Quiz } from '../src/model/course/types.js'
import type { LectureView } from '../src/model/lecture/types.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const at = '2026-12-24T01:00:00.000Z'
const lesson = (id: string, title: string, day = 1, kind: PlanLesson['kind'] = 'lesson'): PlanLesson => ({ id, kind, title, goal: `会做${title}`, points: ['要点一'], minutes: 20, day })
const BASE: Course = { v: 1, sessionId: 'a', kind: 'review', topic: '极限和导数', locale: 'zh', createdAt: at, rounds: [], lastLesson: 0 }
const ROUND = { id: 'r-1', askedAt: at, questions: [{ question: '哪一步你能自己做完？', options: ['求极限', '求导', '都不行'], multi: true }] }
const PLAN = { rev: 1, note: '先补极限', by: 'tutor' as const, lessons: [lesson('l1', '极限'), lesson('l2', '导数', 2), lesson('l3', '模拟考', 3, 'test')] }
const quiz = (answers: (number | null)[]): Quiz => ({ v: 1, sessionId: 'a', lessonId: 'l3', no: 1, createdAt: at, answers, questions: [
  { question: '1 + 1 = ?', options: ['1', '2'], right: 1, why: '数一数' }, { question: '2 + 2 = ?', options: ['4', '5'], right: 0, why: '再数一数' },
] })

let course: Course
let quizzes: Quiz[]
let running: boolean
let posts: { path: string; body: Record<string, unknown> }[]
let broken: boolean
let lecture: LectureView | undefined
const cleanup: (() => void)[] = []

beforeEach(() => {
  course = BASE; quizzes = []; running = false; posts = []; broken = false; lecture = undefined
  setLocale('zh'); resetCourseForTests(); localStorage.clear(); setBoardPrefs({ font: CMU, size: 'medium' })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  // jsdom 没有画布；量不出宽度，就当这些字体都没装
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.includes('/diagnostic-tutor/lecture')) {
      if (init?.method === 'POST') posts.push({ path: new URL(url, 'http://localhost').pathname, body: JSON.parse(String(init.body)) as Record<string, unknown> })
      return { ok: true, status: 200, json: async () => ({ ok: true, view: lecture ?? null, tutorRunning: running }) }
    }
    const path = new URL(url, 'http://localhost').pathname.replace('/diagnostic-tutor/course', '')
    if (init?.method === 'POST') {
      if (broken) return { ok: false, status: 500, json: async () => ({ ok: false, error: { code: 'internal' } }) }
      const { sessionId: _, ...body } = JSON.parse(String(init.body)) as Record<string, unknown>
      posts.push({ path, body })
      if (path === '/basics') course = { ...course, basics: body.answers as Course['basics'] & {}, way: body.way as string | undefined, rounds: [ROUND] }
      if (path === '/way') course = { ...course, way: (body.way as string | null) ?? undefined }
      if (path === '/intake/skip') course = { ...course, intakeSkippedAt: at, rounds: course.rounds.map(r => ({ ...r, skippedFrom: (body.answers as string[]).length, answers: [...body.answers as string[], null] })) }
      if (path === '/answers') course = { ...course, rounds: [{ ...ROUND, answers: body.answers as string[], answeredAt: at }] }
      if (path === '/plan/confirm') course = { ...course, confirmedAt: at, startOn: '2026-12-24' }
      if (path === '/quiz/answer') quizzes = quizzes.map((one) => ({ ...one, answers: [...one.answers, body.choice as number | null] }))
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, view: courseView({ course, quizzes, lectureOf: (id) => (id === 'l1' ? lecture : undefined) }), tutorRunning: running }) }
  })
})
afterEach(async () => { await act(async () => { while (cleanup.length) cleanup.pop()!() }); vi.useRealTimers(); vi.unstubAllGlobals() })

async function render(element: ReactElement): Promise<HTMLElement> {
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  cleanup.push(() => { root.unmount(); container.remove() })
  await act(async () => { root.render(element) })
  return container
}
const board = (props: Partial<Parameters<typeof CourseBoard>[0]> = {}): Promise<HTMLElement> => render(<CourseBoard sessionId="a" onHome={() => {}} {...props} />)
const $ = (from: HTMLElement, selector: string): HTMLElement => { const el = from.querySelector<HTMLElement>(selector); if (!el) throw new Error(`no ${selector} in ${from.textContent}`); return el }
const press = (el: HTMLElement): Promise<void> => act(async () => { el.click() })
const options = (from: HTMLElement): HTMLElement[] => [...from.querySelectorAll<HTMLElement>('.dt2-choice')]
const settle = (ms = 250): Promise<void> => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)) })

describe('下课以后', () => {
  it('没找到对应讲解的知识点照实说，旁边能补讲；讲过的照样点得回去', async () => {
    Element.prototype.scrollTo = (() => {}) as never
    const part = (n: number, more: object = {}) => ({ v: 1 as const, id: `s${n}`, sessionId: 'a--l1', seq: n, kind: 'lesson' as const, title: `第 ${n} 段`, steps: [{ say: '看' }], covers: [n], createdAt: at, ...more })
    lecture = { lecture: { v: 1, sessionId: 'a--l1', topic: '生产可能性', locale: 'zh', createdAt: at, finishedAt: at, heardTo: 2, cursor: { segmentId: 's2', step: 0 } }, segments: [part(1), part(2, { last: true })] }
    course = { ...BASE, basics: [], rounds: [{ ...ROUND, answers: [null] }], confirmedAt: at, startOn: '2026-12-24', open: 'l1', plan: { ...PLAN, lessons: [{ ...lesson('l1', '生产可能性'), points: ['两个方向：各代表什么', '图上的点：说明什么', '整条线移动：为什么'] }, lesson('l2', '导数', 2)] } }
    const it = await board()
    // 小测还没做，打开就停在这一节的白板上；先回到课程页
    await act(async () => { showRoute() })
    if (!it.querySelector('.dt2-points')) await press($(it, '[data-dt2-lesson="l1"]'))
    const rows = [...it.querySelectorAll<HTMLElement>('.dt2-points > li')]
    expect(rows.map((row) => [row.dataset.point, row.querySelector('small')!.textContent])).toEqual([['heard', '讲过了'], ['heard', '讲过了'], ['unfound', '没找到对应讲解']])
    expect(rows.map((row) => row.querySelector('button')!.textContent)).toEqual(['回到这里', '回到这里', '补讲'])
    expect($(it, '.dt2-legend').textContent).toContain('没找到对应讲解')
    await press($(it, '[data-dt2-make-up="3"]'))
    await settle(50)
    expect(posts.filter(({ path }) => /lesson|question/.test(path))).toEqual([{ path: '/lesson', body: { lessonId: 'l1' } },
      { path: '/diagnostic-tutor/lecture/question', body: { sessionId: 'a--l1', text: '这一节的第 3 个知识点「整条线移动」，我没找到是在哪一段讲的。请给我补讲一下。', known: true, point: 3 } }])
    expect(getCourse()).toMatchObject({ lesson: 'l1', tab: 'board', question: null, point: null })
  })
})

describe('摸底', () => {
  it('一次只问一题；选、自己写、交给导师都行，答完才一起交', async () => {
    const it = await board()
    expect($(it, '.dt2-grill-q').textContent).toBe('这次怎么复习？')
    await press(options(it)[0]!)
    await settle()
    expect(posts).toEqual([])
    const total = Number(/共 (\d)/.exec(it.textContent!)![1])
    // 退回去，上一题还能改
    await press($(it, '[data-dt2-action="previous"]'))
    expect($(it, '.dt2-grill-q').textContent).toBe('这次怎么复习？')
    for (let i = 0; i < total; i += 1) await press($(it, '[data-dt2-action="you-decide"]'))
    expect(posts.map(({ path }) => path)).toEqual(['/basics'])
    expect((posts[0]!.body.answers as { answer: string | null }[]).every(({ answer }) => answer === null)).toBe(true)
    // 接着就是导师按主题出的题
    expect($(it, '.dt2-grill-q').textContent).toBe('哪一步你能自己做完？')
  })

  it('最后分开问讲法和学法：选了记哪一种，自己写的照原话记，不混进别的回答里', async () => {
    for (const [answer, way, learn] of [['pick', 'story', 'try'], ['多举工作里的例子', '多举工作里的例子', undefined], [null, undefined, undefined]] as const) {
      course = BASE; posts = []; resetCourseForTests()
      const it = await board()
      for (let i = 0; i < 4; i += 1) await press($(it, '[data-dt2-action="you-decide"]'))
      expect($(it, '.dt2-grill-q').textContent).toBe('讲法你想让导师怎么讲？')
      // 先说几种的共同点；每一项都说清楚区别，讲法还带一句真话打样
      expect($(it, '.dt2-grill-card > .dt2-muted').textContent).toMatch(/讲清来龙去脉/)
      expect(options(it).every((el) => el.querySelector('.dt2-choice-hint')?.textContent && el.querySelector('.dt2-choice-sample')?.textContent)).toBe(true)
      if (answer === 'pick') { await press(options(it)[1]!); await settle() } else if (answer === null) await press($(it, '[data-dt2-action="you-decide"]'))
      else {
        const field = $(it, 'textarea') as HTMLTextAreaElement
        await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, answer); field.dispatchEvent(new Event('input', { bubbles: true })) })
        await press($(it, '.dt2-answer-row button[type="submit"]'))
      }
      expect($(it, '.dt2-grill-q').textContent).toBe('学法你想怎么学？')
      expect($(it, '.dt2-grill-card > .dt2-muted').textContent).toMatch(/有讲、有问、有练/)
      if (learn) { await press(options(it)[1]!); await settle() } else await press($(it, '[data-dt2-action="you-decide"]'))
      expect(posts[0]!.body.way, String(answer)).toBe(way)
      expect(posts[0]!.body.learn, String(answer)).toBe(learn)
      expect(posts[0]!.body.answers).toHaveLength(4)
      await act(async () => { while (cleanup.length) cleanup.pop()!() })
    }
  })

  it('能多选的题，选好再确认；答完就等排课，并把说过的话摆出来', async () => {
    course = { ...BASE, basics: [{ question: '什么时候考？', answer: '明天' }], rounds: [ROUND] }
    running = true
    const it = await board()
    await press(options(it)[1]!)
    await press(options(it)[0]!)
    await press($(it, '[data-dt2-action="picked"]'))
    expect(posts).toEqual([{ path: '/answers', body: { roundId: 'r-1', answers: ['求极限、求导'] } }])
    expect($(it, '[data-dt2-course="waiting"]').textContent).toContain('明天')
  })

  it('选了几个又自己写了几个字，点「选好了」一起交；只写字也能点', async () => {
    const write = async (it: HTMLElement, text: string): Promise<void> => {
      const field = $(it, 'textarea') as HTMLTextAreaElement
      await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text); field.dispatchEvent(new Event('input', { bubbles: true })) })
    }
    for (const [pick, answer] of [[true, '求极限、会一点积分'], [false, '会一点积分']] as const) {
      course = { ...BASE, basics: [{ question: '什么时候考？', answer: '明天' }], rounds: [ROUND] }; posts = []; resetCourseForTests()
      const it = await board()
      const done = $(it, '[data-dt2-action="picked"]') as HTMLButtonElement
      expect(done.disabled).toBe(true)
      if (pick) await press(options(it)[0]!)
      await write(it, '会一点积分')
      await press(done)
      expect(posts.at(-1)!.body.answers).toEqual([answer])
      await act(async () => { while (cleanup.length) cleanup.pop()!() })
    }
  })
  it('标准题里，想学到什么地步可以选好几个', async () => {
    course = { ...BASE, kind: 'long' }
    const it = await board()
    expect(it.querySelector('[data-dt2-action="picked"]')).toBeNull()
    await press($(it, '[data-dt2-action="you-decide"]'))
    expect($(it, '.dt2-grill-q').textContent).toBe('想学到什么地步？')
    await press(options(it)[1]!)
    await press(options(it)[2]!)
    await press($(it, '[data-dt2-action="picked"]'))
    expect(getCourse().answers.given).toEqual([null, '能自己动手做点东西、能用在学习或工作里'])
  })

  it('键盘按 A、B 也能选，正在打字时不算', async () => {
    const it = await board()
    const field = $(it, 'textarea, input')
    await act(async () => { field.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })) })
    expect(options(it).some((el) => el.getAttribute('aria-pressed') === 'true')).toBe(false)
    await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true })) })
    await settle()
    expect(getCourse().answers.given).toEqual(['速通复习'])
  })

  it('「这些都还没学过」点了就算答完，后面同一类的留作未知；退回去，退到自己点的那一题', async () => {
    const none = '这些都还没学过'
    const ask = (question: string, more: object = {}) => ({ question, options: ['配平方程式', '算物质的量', none], multi: true, none, ...more })
    const round = { ...ROUND, questions: [ask('下面哪些你会做？'), ask('哪一步会卡住？'), { question: '学它是为了什么？', options: ['考试', '工作'], newcomer: true }] }
    course = { ...BASE, basics: [{ question: '什么时候考？', answer: '明天' }], rounds: [round] }
    const it = await board()
    await press(options(it)[0]!)
    await press(options(it)[2]!)
    await settle()
    // 前面选的「配平方程式」不算了，第二题也不再问
    expect(getCourse().answers.given).toEqual([none, null])
    expect($(it, '.dt2-grill-q').textContent).toBe('学它是为了什么？')
    await press($(it, '[data-dt2-action="previous"]'))
    expect($(it, '.dt2-grill-q').textContent).toBe('下面哪些你会做？')
    await press(options(it)[2]!)
    await settle()
    await press(options(it)[0]!)
    await settle()
    expect(posts).toEqual([{ path: '/answers', body: { roundId: 'r-1', answers: [none, null, '考试'] } }])
    expect($(it, '.dt2-told').textContent).not.toContain('哪一步会卡住？')
  })

  it('等学科摸底时可主动略过，标准题未完成前不显示', async () => {
    const it = await board()
    expect(it.querySelector('[data-dt2-action="skip-intake"]')).toBeNull()
    course = { ...BASE, kind: 'long', basics: [{ question: '基础？', answer: '学过一些' }] }
    await act(async () => { await loadCourse('a') })
    await press($(it, '[data-dt2-action="skip-intake"]'))
    expect(posts).toEqual([{ path: '/intake/skip', body: {} }])
    expect(getCourse().reply!.view?.phase).toBe('planning')
    expect(it.querySelector('[data-dt2-action="skip-intake"]')).toBeNull()
  })
  it('略过余题保留实际答过的一题，等待排课时不显示被略过的回答', async () => {
    course = { ...BASE, basics: [{ question: '基础？', answer: '学过一些' }], rounds: [{ ...ROUND, questions: [{ question: '哪一步会做？', options: ['求导', '积分'] }, { question: '哪一步容易错？', options: ['代入', '求逆'] }] }] }
    const it = await board()
    await press(options(it)[0]!)
    await settle()
    await press($(it, '[data-dt2-action="skip-intake"]'))
    expect(posts).toEqual([{ path: '/intake/skip', body: { roundId: 'r-1', answers: ['求导'] } }])
    expect($(it, '.dt2-told').textContent).toContain('求导')
    expect($(it, '.dt2-told').textContent).not.toContain('哪一步容易错？')
  })

  it('没交成功时说出来，答案还在，再点一次就行', async () => {
    course = { ...BASE, basics: [{ question: '什么时候考？', answer: '明天' }], rounds: [{ ...ROUND, questions: [{ question: '最怕哪种题？', options: ['计算', '证明'] }] }] }
    broken = true
    const it = await board()
    await press($(it, '[data-dt2-action="you-decide"]'))
    expect($(it, '[role="alert"]').textContent).not.toBe('')
    broken = false
    await press($(it, '[data-dt2-action="you-decide"]'))
    expect(posts).toEqual([{ path: '/answers', body: { roundId: 'r-1', answers: [null] } }])
  })
})

describe('路线', () => {
  const told = { basics: [{ question: '什么时候考？', answer: '明天' }], rounds: [{ ...ROUND, answers: ['求导'], answeredAt: at }], plan: PLAN, lastLesson: 3 }
  it('草稿要学习者点头才开始', async () => {
    course = { ...BASE, ...told }
    const it = await board()
    expect(it.textContent).toContain('先补极限')
    expect([...it.querySelectorAll('.dt2-btn-accent')]).toHaveLength(1)
    await press($(it, '[data-dt2-action="confirm-plan"]'))
    expect(posts).toEqual([{ path: '/plan/confirm', body: { rev: 1, today: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) as string } }])
  })

  it.each(['zh', 'en'] as const)('01-019 %s 42 节用分钟合计，按每周课表给出不足提示，保留确认和手动编辑', async locale => {
    setLocale(locale)
    const zh = locale === 'zh'
    const lessons = Array.from({ length: 42 }, (_, i) => ({ ...lesson('l' + (i + 1), '练习' + (i + 1), Math.floor(i / 11) * 7 + i % 6 + 1), unit: '第' + (Math.floor(i / 7) + 1) + '组', minutes: 6 }))
    const question = zh ? '每周能花多少时间？' : 'How much time do you have each week?'
    course = { ...BASE, ...told, kind: 'long', locale, basics: [{ question, answer: zh ? '三到五个小时' : 'Three to five hours' }], plan: { ...PLAN, lessons } }
    const it = await board()
    expect($(it, '.dt2-route-head').textContent).toContain(zh ? '4 小时 12 分钟' : '4 h 12 min')
    const estimate = $(it, '[data-dt2-schedule]')
    expect(estimate.textContent).toContain(zh ? '3 小时至 5 小时' : '3 h to 5 h')
    expect(estimate.textContent).toContain(zh ? '第 1 周安排了 1 小时 6 分钟' : 'Week 1 has 1 h 6 min')
    expect(estimate.textContent).toContain(zh ? '低于' : 'below')
    expect(estimate.textContent).toContain(zh ? '课后小测' : 'after-class quizzes')
    expect(estimate.querySelectorAll('li')).toHaveLength(4)
    expect(posts).toHaveLength(0)
    expect($(it, '[data-dt2-action="confirm-plan"]')).toBeTruthy()
    await press($(it, '[data-dt2-action="adjust-schedule"]'))
    expect(posts).toHaveLength(1)
    expect(posts[0]!.path).toBe('/plan/ask')
    expect(posts[0]!.body.request).toContain(zh ? '3 小时至 5 小时' : '3 h to 5 h')
    await press($(it, '[data-dt2-action="edit-plan"]'))
    const field = $(it, zh ? 'select[aria-label="多久"]' : 'select[aria-label="Length"]') as HTMLSelectElement
    expect(field.value).toBe('6')
    await act(async () => { field.value = '20'; field.dispatchEvent(new Event('change', { bubbles: true })) })
    await press($(it, '[data-dt2-action="save-plan"]'))
    expect(posts.at(-1)!.path).toBe('/plan/edit')
    expect((posts.at(-1)!.body.lessons as PlanLesson[])[0]?.minutes).toBe(20)
    expect(posts.some(post => post.path === '/plan/confirm')).toBe(false)
  })
  it('明天考，晚排的节次在确认之前提醒，能一键请求缩短。确认后不按旧相对日期重排', async () => {
    course = { ...BASE, ...told, basics: [...told.basics, { question: '现在是什么感觉？', answer: '没学过，第一次接触' }] }
    const it = await board()
    const banner = $(it, '[data-dt2-schedule]')
    expect(banner.textContent).toMatch(/明天.*第 3 天/)
    expect(banner.textContent).toMatch(/先修.*示范.*独立/)
    await press($(banner, '[data-dt2-action="adjust-schedule"]'))
    expect(posts[0]!.body.request).toMatch(/今天.*先修.*示范.*独立/)
    await press($(it, '[data-dt2-action="confirm-plan"]'))
    expect(it.querySelector('[data-dt2-action="adjust-schedule"]')).toBeNull()
    expect(posts.map(p => p.path)).toEqual(['/plan/ask', '/plan/confirm'])
    expect(getCourse().reply!.view!.lessons.map(l => l.day)).toEqual([1, 2, 3])
  })
  it('导师在忙别的，不说成「正在改路线」；学习者请它改了才这么说', async () => {
    course = { ...BASE, ...told }
    running = true
    const it = await board()
    expect(it.textContent).not.toContain('导师正在改路线')
    expect(it.textContent).toContain('先补极限')
    running = false
    await act(async () => { await loadCourse('a') })
    const field = $(it, '.dt2-route-foot textarea, .dt2-route-foot input') as HTMLTextAreaElement
    await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field) as object, 'value')!.set!.call(field, '第 2 天没空'); field.dispatchEvent(new Event('input', { bubbles: true })) })
    running = true
    await press($(it, '.dt2-route-foot button[type="submit"]'))
    expect(posts.at(-1)!.path).toBe('/plan/ask')
    expect(it.textContent).toContain('导师正在改路线')
  })

  const units = ['向量', '向量', '矩阵', '矩阵', '矩阵']
  const long = { ...PLAN, lessons: units.map((unit, i) => ({ ...lesson(`l${i + 1}`, `第${i + 1}课`, i + 1), unit, points: ['怎么算', '坐标（coordinate）：$u = (2, 1)$ 里的两个数'], ...(i === 0 ? { en: 'Vector', ask: '它朝哪边、有多长？' } : {}) })) }
  it('分单元列成目录，一节一行；点开看到它的每个知识点；也能换成地图', async () => {
    course = { ...BASE, ...told, plan: long, confirmedAt: at, startOn: '2026-12-24' }
    quizzes = [{ ...quiz([0, 0]), lessonId: 'l1', questions: quiz([]).questions.map((question, i) => ({ ...question, point: i + 1 })) }]
    const it = await board()
    expect([...it.querySelectorAll('.dt2-unit-head h2')].map((el) => el.textContent)).toEqual(['向量', '矩阵'])
    expect(it.querySelectorAll('[data-dt2-lesson]')).toHaveLength(5)
    // 名字是专业名词，后面跟英文，下面一行小字是要弄明白的问题
    expect($(it, '[data-dt2-lesson="l1"] .dt2-line-name').textContent).toBe('第1课Vector它朝哪边、有多长？')
    // 每一行后面的小点就是知识点：第一课两题，错一题对一题
    expect([...$(it, '[data-dt2-lesson="l1"]').querySelectorAll<HTMLElement>('.dt2-pips > i')].map((el) => el.dataset.point)).toEqual(['missed', 'right'])
    // 轮到的那一节已经展开；点别的换一节，再点一次收起
    await press($(it, '[data-dt2-lesson="l2"]'))
    expect([...it.querySelectorAll<HTMLElement>('[data-dt2-detail]')].map((el) => el.dataset.dt2Detail)).toEqual(['l2'])
    await press($(it, '[data-dt2-lesson="l2"]'))
    expect(it.querySelectorAll('[data-dt2-detail]')).toHaveLength(0)
    await press($(it, '[data-dt2-lesson="l1"]'))
    const points = [...$(it, '[data-dt2-detail="l1"]').querySelectorAll<HTMLElement>('.dt2-points > li')]
    expect(points[0]!.textContent).toContain('答对 0/1')
    // 知识点里的公式排好版，不会把 $ 露出来
    expect(points[1]!.querySelector('.katex, math')).not.toBeNull()
    expect(points[1]!.textContent).not.toContain('$')
    expect(points[1]!.querySelector('b')!.textContent).toBe('坐标（coordinate）')
    expect(it.querySelectorAll('.dt2-btn-accent')).toHaveLength(1)
    await press($(it, '[data-dt2-view="map"]'))
    expect(it.querySelectorAll('.dt2-stop')).toHaveLength(5)
    expect(it.querySelectorAll('[data-dt2-detail]')).toHaveLength(1)
  })

  it('想多学：在单元里挑一样，说清加在哪；加好了标出新的，问的那块收起来', async () => {
    const own = (id: string, unit: string, day: number) => ({ ...lesson(id, `课${id}`, day), unit })
    course = { ...BASE, basics: [], confirmedAt: at, startOn: '2026-12-24', plan: { ...PLAN, lessons: [own('l1', '向量', 1), own('l2', '向量', 2), own('l3', '矩阵', 3), own('l4', '矩阵', 4), own('l5', '矩阵', 5)] } }
    const it = await board()
    expect(it.querySelector('.dt2-more:not(.dt2-more-end)')).toBeNull()
    await press($(it, '[data-dt2-more="矩阵"]'))
    expect($(it, '.dt2-more').textContent).toContain('这个单元想怎么学细一点')
    running = true
    await press($(it, '.dt2-more [data-dt2-more-way]'))
    expect(posts.at(-1)).toMatchObject({ path: '/plan/ask', body: { request: expect.stringMatching(/^「矩阵」这个单元我想学细一点：.+只在这个单元里加课/) as string } })
    expect(it.querySelector('.dt2-more-busy')).not.toBeNull()
    running = false
    course = { ...course, plan: { ...course.plan!, rev: 2, lessons: [...course.plan!.lessons, own('l6', '矩阵', 6)] } }
    await act(async () => { await loadCourse('a') })
    expect(it.querySelector('.dt2-more:not(.dt2-more-end)')).toBeNull()
    expect([...it.querySelectorAll('.dt2-new')].map((tag) => tag.closest('.dt2-line')!.querySelector('b')!.textContent)).toEqual(['课l6'])
  })

  it('改单元的名字，这个单元里的每一节一起改', async () => {
    course = { ...BASE, ...told, plan: long }
    const it = await board()
    await press($(it, '[data-dt2-action="edit-plan"]'))
    const name = it.querySelector<HTMLInputElement>('.dt2-edit-unit input')!
    expect(it.querySelectorAll('.dt2-edit-unit')).toHaveLength(2)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, '向量入门')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await press([...it.querySelectorAll<HTMLElement>('.dt2-btn-accent')].at(-1)!)
    expect((posts.at(-1)!.body.lessons as PlanLesson[]).map(({ unit }) => unit)).toEqual(['向量入门', '向量入门', '矩阵', '矩阵', '矩阵'])
  })

  it('重新打开时，测试答到一半就直接回到那一题', async () => {
    course = { ...BASE, ...told, confirmedAt: at, startOn: '2026-12-24', open: 'l3' }
    quizzes = [quiz([1])]
    const it = await board()
    expect($(it, '[data-dt2-quiz-item]').dataset.dt2QuizItem).toBe('1')
  })
})

describe('小测', () => {
  beforeEach(() => {
    course = { ...BASE, basics: [{ question: '什么时候考？', answer: '明天' }], rounds: [{ ...ROUND, answers: ['求导'], answeredAt: at }], plan: PLAN, lastLesson: 3, confirmedAt: at, startOn: '2026-12-24', open: 'l3' }
    quizzes = [quiz([])]
  })
  it('答一题看一题的对错和原因，点了才往下走；最后只报对了几题', async () => {
    const it = await board()
    await press(options(it)[0]!)
    expect(posts).toEqual([{ path: '/quiz/answer', body: { lessonId: 'l3', no: 1, index: 0, choice: 0 } }])
    expect($(it, '[data-dt2-quiz-item]').dataset.dt2QuizItem).toBe('0') // 停在这一题
    expect(options(it).map((el) => el.dataset.mark)).toEqual(['wrong', 'right'])
    expect($(it, '.dt2-verdict').textContent).toContain('数一数')
    await press($(it, '[data-dt2-action="next-question"]'))
    await press(options(it)[0]!)
    await press($(it, '[data-dt2-action="next-question"]'))
    expect($(it, '[data-dt2-quiz-result]').dataset.dt2QuizResult).toBe('1/2')
    expect($(it, '.dt2-cq-result').textContent).not.toMatch(/%|掌握/)
  })
  it('同一个知识点又错了：说清错过几次，点一下就请导师专门补这一处；只错一次的不提', async () => {
    const points = ['机会成本（Opportunity cost）：放掉的里面最好的', '边际（Margin）：再多一份']
    const plan = { ...PLAN, lessons: [{ ...lesson('l1', '取舍'), points }, lesson('l2', '交换', 2)] }
    const one = (question: string, point: number) => ({ question, options: ['一样', '两样'], right: 0, why: '只放掉一样。', point })
    const done = (no: number, answers: number[]): Quiz => ({ v: 1, sessionId: 'a', lessonId: 'l1', no, createdAt: `2026-12-24T0${no}:00:00.000Z`, answers, answeredAt: `2026-12-24T0${no}:30:00.000Z`, questions: [one(`第 ${no} 份：放掉了什么？`, 1), one('再多一份呢？', 2)] })
    const part = { v: 1 as const, id: 's1', sessionId: 'a--l1', seq: 1, kind: 'lesson' as const, title: '取舍', steps: [{ say: '看' }], covers: [1, 2], last: true, createdAt: at }
    lecture = { lecture: { v: 1, sessionId: 'a--l1', topic: '取舍', locale: 'zh', createdAt: at, finishedAt: at, heardTo: 1, cursor: { segmentId: 's1', step: 0 } }, segments: [part] }
    course = { ...course, plan, open: 'l1' }
    quizzes = [done(1, [1, 0]), done(2, [1, 1])]
    const it = await board()
    await act(async () => { await openLesson(getCourse().reply!.view!.lessons[0]!, 'quiz') })
    const rows = [...it.querySelectorAll<HTMLElement>('.dt2-cq-result li')]
    expect(rows.map((row) => row.querySelector('.dt2-often')?.textContent ?? null)).toEqual(['同一个知识点错过 2 次了：机会成本（Opportunity cost）专门补一补', null])
    await press($(rows[0]!, '[data-dt2-mend="1"]'))
    await settle(50)
    const sent = posts.find(({ path }) => path.endsWith('/lecture/question'))!.body
    expect(sent).toMatchObject({ sessionId: 'a--l1', point: 1, known: true })
    expect(sent.text).toMatch(/错过好几次：第 1 节小测「第 1 份：放掉了什么？」，我选的是「两样」；第 1 节小测「第 2 份/)
  })
  it('纯测试五道全错，补讲打开对话并带原课号、卷号、题号和知识点', async () => {
    const points = ['一字节有多少比特']
    const test = { ...lesson('l1', '单位换算', 1, 'test'), points }
    course = { ...course, plan: { ...PLAN, lessons: [test, lesson('l2', '排队时延', 2)] }, open: 'l1' }
    const questions = [1, 2, 3, 4, 5].map(n => ({ question: n + ' B 等于多少 bit？', options: [n + ' bit', 8 * n + ' bit', 10 * n + ' bit'], right: 1, point: 1, why: '一个字节有八个比特。' }))
    quizzes = [{ ...quiz([0, 0, 0, 0, 0]), no: 3, lessonId: 'l1', answeredAt: at, questions }]
    const onChat = vi.fn()
    const it = await board({ onChat })
    await act(async () => { await openLesson(getCourse().reply!.view!.lessons[0]!, 'quiz') })
    const rows = [...it.querySelectorAll<HTMLElement>('.dt2-cq-result li')]
    await press($(rows[1]!, '[data-dt2-mend="1"]'))
    expect(onChat).toHaveBeenCalledOnce()
    const sent = posts.filter(({ path }) => path === '/ask')
    expect(sent).toHaveLength(1)
    expect(sent[0]!.body.request).toMatch(/第 1 节.*单位换算.*第 1 个知识点.*第 3 份.*第 2 题/)
    expect(getCourse()).toMatchObject({ question: null, point: null })
    await press($(it, '[data-dt2-action="next-lesson"]'))
    expect(getCourse()).toMatchObject({ lesson: 'l2', question: null, point: null })
    expect(posts.filter(({ path }) => path.endsWith('/lecture/question'))).toHaveLength(0)
  })
  it.each(['全错', '部分', '全对', '全不确定', '英语'])('01-021 %s时针对已答题给出不同建议，继续和重测始终可选', async mode => {
    if (mode === '英语') setLocale('en')
    const en = mode === '英语'
    const test = { ...lesson('l1', '单位换算', 1, 'test'), points: [en ? 'Bits per byte' : '一字节含多少比特'] }
    course = { ...course, locale: en ? 'en' : 'zh', plan: { ...PLAN, lessons: [test, lesson('l2', '排队时延', 2)] }, open: 'l1' }
    const questions = [1, 2, 3, 4, 5].map(n => ({ question: n + ' B 等于多少 bit？', options: [n + ' bit', 8 * n + ' bit', 10 * n + ' bit'], right: 1, point: 1, why: '一个字节有八个比特。' }))
    const answers = questions.map((_, i) => mode === '全不确定' ? null : mode === '全对' || mode === '部分' && i === 0 ? 1 : 0)
    quizzes = [{ ...quiz(answers), lessonId: 'l1', answeredAt: at, questions }]
    const onChat = vi.fn()
    const it = await board({ onChat })
    await act(async () => { await openLesson(getCourse().reply!.view!.lessons[0]!, 'quiz') })
    const result = $(it, '[data-dt2-quiz-result]')
    expect($(result, '[data-dt2-action="next-lesson"]').textContent).toContain('排队时延')
    expect($(result, '[data-dt2-action="retake"]')).toBeTruthy()
    expect(posts.some(p => p.path === '/ask')).toBe(false)
    if (mode === '部分' || mode === '全对') {
      expect(result.querySelector('[data-dt2-first-step]')).toBeNull()
      expect(result.textContent).toContain(mode === '部分' ? '哪一步' : '全对')
      return
    }
    expect($(result, '[data-dt2-first-step]').textContent).toContain(test.points[0])
    if (mode === '全不确定') {
      expect(result.querySelectorAll('s,[data-dt2-mend]')).toHaveLength(0)
      expect(result.textContent).not.toContain('错过 5 次')
    }
    await press($(result, '[data-dt2-action="try-one"]'))
    expect(onChat).toHaveBeenCalledOnce()
    const requests = posts.filter(p => p.path === '/ask')
    expect(requests).toHaveLength(1)
    expect(requests[0]!.body.request).toContain('1 B 等于多少 bit')
    expect(requests[0]!.body.request).toContain(en ? 'Wait for my answer' : '等我自己答')
    expect(requests[0]!.body.request).toContain(mode === '全不确定' ? '还拿不准' : '1 bit')
    expect(posts.some(p => p.path === '/quiz')).toBe(false)
    expect(getCourse().reply!.view!.lessons[0]!.quiz!.done).toBe(true)
  })

  it.each([false, true])('01-014 点开已有补讲回到原白板，不重复要求生成。已听完 %s', async heard => {
    Element.prototype.scrollTo = (() => {}) as never
    const initial = { v: 1 as const, sessionId: 'a--l1', id: 's1', seq: 1, kind: 'lesson' as const, title: '计量单位', steps: [{ say: '看一看。' }], last: true, createdAt: at }
    const part = { ...initial, id: 's2', seq: 2, last: false, kind: 'answer' as const, mends: 'l1:1', heard, steps: [{ say: '想一想。' }, { say: '每字节有八个比特。' }], createdAt: '2026-12-24T02:00:00.000Z' }
    lecture = { lecture: { v: 1, sessionId: 'a--l1', topic: '计量', locale: 'zh', createdAt: at, finishedAt: at, heardTo: 1, cursor: { segmentId: 's1', step: 0 } }, segments: [initial, part] }
    course = { ...course, open: 'l1' }
    quizzes = [{ ...quiz([0, 1]), lessonId: 'l1', answeredAt: at, questions: quiz([]).questions.map(q => ({ ...q, point: 1 })) }]
    const it = await board()
    await act(async () => { await openLesson(getCourse().reply!.view!.lessons[0]!, 'quiz') })
    const button = $(it, '[data-dt2-hear-mend="1"]')
    expect(button.textContent).toContain(heard ? '重听补讲' : '补讲已备好')
    expect(it.querySelector('[data-dt2-mend]')).toBeNull()
    await press(button)
    expect(getCourse()).toMatchObject({ lesson: 'l1', tab: 'board', part: 's2', question: null })
    expect(posts.some(p => p.path.endsWith('/question') || p.path === '/ask')).toBe(false)
  })
  it('老题的解析指着打乱前的字母：提醒一句，别照字母看', async () => {
    quizzes = [{ ...quiz([]), questions: [{ question: '1 + 1 = ?', options: ['1', '2'], right: 1, why: '选 A 是少数了一个。' }] }]
    const it = await board()
    await press(options(it)[0]!)
    expect($(it, '[data-dt2-astray]').textContent).toContain('可能不一样')
  })
  it('解析拿字母指选项：答完字母还在；小测结果不列选项，就把几个选项连字母写出来', async () => {
    const lettered = (answers: Quiz['answers']): Quiz => ({ ...quiz(answers), questions: [{ question: '1 + 1 = ?', options: ['1', '2'], right: 1, why: '选 A 是少数了一个。', kept: true }] })
    quizzes = [lettered([])]
    const it = await board()
    await press(options(it)[0]!)
    expect(options(it).map((one) => one.dataset.letter)).toEqual(['A', 'B'])
    expect(it.querySelector('[data-dt2-astray], [data-dt2-lettered]')).toBeNull()
    await press($(it, '[data-dt2-action="next-question"]'))
    expect($(it, '.dt2-cq-result [data-dt2-lettered]').textContent).toBe('A 1B 2')
  })
  it('说不准也是一种回答', async () => {
    const it = await board()
    await press($(it, '[data-dt2-action="unsure"]'))
    expect(posts[0]!.body.choice).toBeNull()
    expect($(it, '.dt2-verdict').dataset.right).toBe('false')
  })
})

describe('对话里的卡片', () => {
  const block = (body: unknown): object => ({ phase: 'result', block: { content: [{ type: 'text', text: JSON.stringify(body) }] } })
  it('说清楚做了什么，点一下就到那一页', async () => {
    const open = vi.fn()
    const it = await render(<CourseToolCard {...{ ...block({ ok: true, lessonCount: 6 }), tool: 'course_plan', onOpen: open } as unknown as Parameters<typeof CourseToolCard>[0]} />)
    expect(it.textContent).toContain('6 节课')
    await press($(it, 'button'))
    expect(open).toHaveBeenCalled()
  })
})

describe('白板的字体和字号', () => {
  it('上标、下标的小数字都用同一款字体，不从宋体里取：有的华文宋体把 ¹ 画成带斜杠的', () => {
    const ranges = [...FONT_FACES.matchAll(/font-family: dt2-small;[^}]*unicode-range: ([^;]+);/g)].flatMap(([, list]) => list!.split(',').map((one) => one.trim().slice(2).split('-').map((code) => Number.parseInt(code, 16))))
    const covered = (ch: string): boolean => ranges.some(([from, to = from]) => ch.codePointAt(0)! >= from! && ch.codePointAt(0)! <= to!)
    expect(Array.from('⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿ₀₁₂₃₄₅₆₇₈₉ₙₖ').filter((ch) => !covered(ch))).toEqual([])
    // 平常的字还是照选好的字体
    expect(Array.from('1=N即½°').filter(covered)).toEqual([])
  })
  const tune = <Tune player={{ setRate: () => {}, setMuted: () => {}, setVoice: () => {} } as never} view={{ rate: 1, pace: 'flow' } as never} listen="sound" locale="zh" onListen={() => {}} />
  it('选了就记住，自己填的名字不会混进别的样式', async () => {
    const it = await render(tune)
    if (!it.querySelector('[data-dt2-size]')) await press($(it, 'button'))
    await press($(it, '[data-dt2-size="large"]'))
    const pick = $(it, '[data-dt2-font]') as HTMLSelectElement
    await act(async () => { pick.value = SYSTEM; pick.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(JSON.parse(localStorage.getItem('dsh-diagnostic-tutor:board')!)).toEqual({ font: SYSTEM, size: 'large', voice: 'edge:xiaoxiao', trying: 'ask', sound: true, read: false, effort: '' })
    expect(familyOf(CMU)).toMatch(/^dt2-cmu, dt2-small, "Songti SC"/)
    expect(familyOf('x"; } body { color: red')).not.toMatch(/[;{}]/)
  })
})
