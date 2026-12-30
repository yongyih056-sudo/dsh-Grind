/** 两种模式：装上整个插件，从接口开课、出题、切换，看导师实际拿到哪套规则和工具。 */
import { HEAR_PREFIX } from '../src/host/lecture/dictate.js'
import { VOICE_PREFIX } from '../src/host/lecture/speech.js'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'

import { BOOK_PREFIX } from '../src/host/book/http.js'
import { WEB_PREFIX } from '../src/host/web/http.js'
import { OBSIDIAN_PREFIX } from '../src/host/obsidian/http.js'
import { COURSE_PREFIX } from '../src/host/course/http.js'
import { ART_PREFIX } from '../src/host/art.js'
import { STUDY_PREFIX } from '../src/host/http-study.js'
import { API_PREFIX } from '../src/host/http.js'
import { API_PREFIX as LECTURE_PREFIX } from '../src/host/lecture/http.js'
import { PICTURE_PREFIX } from '../src/host/lecture/pictures-tool.js'
import { SHARE_PREFIX } from '../src/host/lecture/share.js'
import { boot } from './boot.js'
import { TEACH as TEACH_ONE } from './course-flow.js'

/** 只比这三样，别的字段不关心。 */
const rules = async (what: Promise<{ tools: (string | undefined)[]; protocols: string[]; states: string[] }>) => { const { tools, protocols, states } = await what; return { tools, protocols, states } }
const NOTHING = { tools: [], protocols: [], states: [] }
const TEACH = { tools: ['whiteboard'], protocols: ['WHITEBOARD LECTURE PROTOCOL'], states: ['[Whiteboard Lecture State]'] }
const REVIEW = { tools: ['tutor'], protocols: ['DIAGNOSTIC TUTOR PROTOCOL'], states: ['[Diagnostic Tutor State]'] }
const lecture = (sessionId: string, topic = '总线') => [`${LECTURE_PREFIX}/start`, { sessionId, topic, locale: 'zh' }] as const
const goal = (sessionId: string, text = '总线') => [`${API_PREFIX}/start`, { sessionId, goal: text, background: '会一点 Python' }] as const

describe('学习模式', () => {
  it('普通对话什么都看不到；开课只给讲课规则，开诊断只给诊断规则', async () => {
    const { agent, call, sees } = await boot()
    const [plain, a, b] = [await agent('plain'), await agent('a'), await agent('b')]
    await call(...lecture('a'))
    await call(...goal('b'))
    expect(await rules(sees(plain))).toEqual(NOTHING)
    expect(await rules(sees(a))).toEqual(TEACH)
    expect(await rules(sees(b))).toEqual(REVIEW)
  })

  it('收起来的主题就是普通对话；正在备的这一轮先做完，再打开来学规则才回来', async () => {
    const { agent, call, sees, event } = await boot()
    const a = await agent('a')
    await call(...lecture('a'))
    event('a', 'user/message', { source: { kind: 'whiteboard-lecture' } })
    await call(`${STUDY_PREFIX}/arrange`, { sessionId: 'a', away: true })
    expect(await rules(sees(a))).toEqual(TEACH)
    event('a', 'turn/end', { reason: { kind: 'completed' } })
    expect(await rules(sees(a))).toEqual(NOTHING)
    await call(`${STUDY_PREFIX}/open`, { sessionId: 'a', mode: 'teach' })
    expect(await rules(sees(a))).toEqual(TEACH)
  })

  it('同一个主题两边都开过，来回切换时始终只有一套', async () => {
    const { ctx, agent, call, sees } = await boot()
    const a = await agent('a')
    const blocked = () => ctx.tools.checkGuards({ callId: 'c', rootCallId: 'c', token: Symbol('c'), name: 'ask_user_question', arguments: {}, signal: new AbortController().signal, agent: a } as never)
    await call(...lecture('a'))
    expect(blocked()).toBeUndefined()
    await call(...goal('a'))
    expect(await rules(sees(a))).toEqual(REVIEW)
    expect(blocked()?.reason).toMatch(/tutor_ask/)
    const back = await call(`${STUDY_PREFIX}/open`, { sessionId: 'a', mode: 'teach' })
    expect(back.body.topic).toMatchObject({ mode: 'teach', title: '总线', teach: { ready: false }, review: { phase: 'intake', answered: 0 } })
    expect(await rules(sees(a))).toEqual(TEACH)
    expect(blocked()).toBeUndefined()
  })

  it('导师正忙时切换：这一轮照旧做完，下一轮才换规则', async () => {
    const { agent, call, sees, event } = await boot()
    const a = await agent('a')
    await call(...lecture('a'))
    a.status = 'running'
    await call(...goal('a'))
    expect((await call(`${STUDY_PREFIX}/topic?sessionId=a`)).body.topic?.mode).toBe('review')
    expect(await rules(sees(a))).toEqual(TEACH)
    expect(a.followup).toHaveBeenCalledOnce()
    event('a', 'turn/end', { reason: { kind: 'completed' } })
    expect(await rules(sees(a))).toEqual(REVIEW)
    // 诊断这一轮还没完，又回去听课并打断提问：不能插进诊断那一轮里
    a.steer.mockClear()
    a.followup.mockClear()
    await call(`${STUDY_PREFIX}/open`, { sessionId: 'a', mode: 'teach' })
    await call(`${LECTURE_PREFIX}/question`, { sessionId: 'a', text: '为什么？' })
    expect(await rules(sees(a))).toEqual(REVIEW)
    expect(a.steer).not.toHaveBeenCalled()
    expect(a.followup).toHaveBeenCalledOnce()
    event('a', 'turn/end', { reason: { kind: 'completed' } })
    expect(await rules(sees(a))).toEqual(TEACH)
    // 正在讲课时打断，照旧马上插进去
    await call(`${LECTURE_PREFIX}/question`, { sessionId: 'a', text: '再说一遍？' })
    expect(a.steer).toHaveBeenCalledOnce()
  })

  it('忙的时候切过去又切回来，等于没切', async () => {
    const { agent, call, sees, event } = await boot()
    const a = await agent('a')
    await call(...goal('a'))
    await call(...lecture('a'))
    a.status = 'running'
    await call(`${STUDY_PREFIX}/open`, { sessionId: 'a', mode: 'review' })
    await call(`${STUDY_PREFIX}/open`, { sessionId: 'a', mode: 'teach' })
    expect(await rules(sees(a))).toEqual(TEACH)
    event('a', 'turn/end', { reason: { kind: 'completed' } })
    expect(await rules(sees(a))).toEqual(TEACH)
  })

  it('没开过的那一边打不开，也不会改掉现在的模式', async () => {
    const { agent, call, sees } = await boot()
    const a = await agent('a')
    expect((await call(`${STUDY_PREFIX}/open`, { sessionId: 'a' })).status).toBe(404)
    expect((await call(`${STUDY_PREFIX}/topic?sessionId=a`)).body.topic).toBeNull()
    await call(...lecture('a'))
    expect((await call(`${STUDY_PREFIX}/open`, { sessionId: 'a', mode: 'review' })).status).toBe(404)
    expect((await call(`${STUDY_PREFIX}/open`, { sessionId: '../etc' })).status).toBe(400)
    expect((await call(`${STUDY_PREFIX}/open`, { sessionId: 'a', mode: 'exam' })).status).toBe(400)
    expect((await call(`${STUDY_PREFIX}/nope`)).status).toBe(404)
    expect(await rules(sees(a))).toEqual(TEACH)
  })

  it('没登录的请求一律拒绝', async () => {
    const { routes } = await boot()
    expect(routes.map(({ path, auth }) => [path, auth])).toEqual([[STUDY_PREFIX, 'required'], [VOICE_PREFIX, 'required'], [HEAR_PREFIX, 'required'], [ART_PREFIX, 'required'], [API_PREFIX, 'required'], [PICTURE_PREFIX, 'required'], [SHARE_PREFIX, 'required'], [LECTURE_PREFIX, 'required'], [BOOK_PREFIX, 'required'], [WEB_PREFIX, 'required'], [OBSIDIAN_PREFIX, 'required'], [COURSE_PREFIX, 'required']])
    for (const route of routes) {
      const res = { statusCode: 200, setHeader() {}, end() {} }
      await route.handler({ method: 'GET', url: `${route.path}/topics`, headers: {} } as unknown as IncomingMessage, res as unknown as ServerResponse, undefined)
      expect(res.statusCode).toBe(401)
    }
  })

  it('主页列表：最近学的在前，重启后还在', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const first = await boot()
      for (const id of ['a', 'b']) await first.agent(id)
      vi.setSystemTime('2026-12-20T10:00:00Z')
      await first.call(...lecture('a', '内存'))
      vi.setSystemTime('2026-12-21T10:00:00Z')
      await first.call(...goal('b', 'HTTP 缓存'))
      const titles = async (host: typeof first) => (await host.call(`${STUDY_PREFIX}/topics`)).body.topics.map(({ title, mode }) => `${title} ${mode}`)
      expect(await titles(first)).toEqual(['HTTP 缓存 review', '内存 teach'])
      vi.setSystemTime('2026-12-22T10:00:00Z')
      await first.call(`${STUDY_PREFIX}/open`, { sessionId: 'a' })
      expect(await titles(first)).toEqual(['内存 teach', 'HTTP 缓存 review'])
      await first.stop()
      expect(await titles(await boot({ dir: first.root }))).toEqual(['内存 teach', 'HTTP 缓存 review'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('学完的打开看看，不算又学了一次；没学完的才算', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime('2026-12-20T10:00:00Z')
      const it = await boot()
      const a = await it.agent('a')
      await it.call(...lecture('a', '总线'))
      const open = async (day: string): Promise<string> => {
        vi.setSystemTime(`2026-12-${day}T10:00:00Z`)
        return ((await it.call(`${STUDY_PREFIX}/open`, { sessionId: 'a' })).body.topic as unknown as { lastAt: string }).lastAt.slice(8, 10)
      }
      expect(await open('21')).toBe('21')
      await it.use(a, 'whiteboard_teach', TEACH_ONE)
      const { view } = (await it.call(`${LECTURE_PREFIX}/state?sessionId=a`)).body as unknown as { view: { segments: { id: string }[] } }
      await it.call(`${LECTURE_PREFIX}/cursor`, { sessionId: 'a', cursor: { segmentId: view.segments[0]!.id, step: 1 } })
      expect(await open('23')).toBe('21')
    } finally {
      vi.useRealTimers()
    }
  })

  it('置顶、改名、收起来都存得住，不算学过一次；再打开来学就放回来', async () => {
    const first = await boot()
    await first.agent('a')
    await first.call(...lecture('a', '总线'))
    const topic = async (it = first) => (await it.call(`${STUDY_PREFIX}/topic?sessionId=a`)).body.topic
    const { lastAt } = await topic() as { lastAt: string }
    const arrange = (change: Record<string, unknown>, it = first) => it.call(`${STUDY_PREFIX}/arrange`, { sessionId: 'a', ...change })
    await arrange({ title: '计组第一章', pinned: true, away: true })
    expect(await topic()).toMatchObject({ title: '计组第一章', original: '总线', pinned: true, away: true, lastAt })
    await first.stop()
    const again = await boot({ dir: first.root })
    await again.agent('a')
    expect(await topic(again)).toMatchObject({ title: '计组第一章', pinned: true, away: true })
    await again.call(`${STUDY_PREFIX}/open`, { sessionId: 'a' })
    expect(await topic(again)).toMatchObject({ title: '计组第一章', pinned: true })
    expect(await topic(again)).not.toHaveProperty('away')
    // 名字清空，用回原来的
    await arrange({ title: null, pinned: false }, again)
    expect(await topic(again)).toMatchObject({ title: '总线' })
    expect(await topic(again)).not.toHaveProperty('original')
    expect((await arrange({ title: '' }, again)).status).toBe(400)
    expect((await again.call(`${STUDY_PREFIX}/arrange`, { sessionId: 'nobody', pinned: true })).status).toBe(404)
  })

  it('讲课记录打不开时，诊断照常能用', async () => {
    const { agent, call, sees, routes } = await boot({ broken: 'wblecture' })
    const a = await agent('a')
    expect((await call(...goal('a'))).status).toBe(200)
    expect(await rules(sees(a))).toEqual(REVIEW)
    expect(routes.some(({ path }) => path === LECTURE_PREFIX)).toBe(false)
    expect((await call(`${STUDY_PREFIX}/topics`)).body.topics).toHaveLength(1)
  })
})
