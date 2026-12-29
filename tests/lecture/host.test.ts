import { mkdtemp, rm } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'

import { Context } from '@deepseek-ai/cordis'
import AgentRegistry, { type Agent } from '@deepseek-ai/dsh-agent'
import Storage from '@deepseek-ai/dsh-storage'
import * as storageDomain from '@deepseek-ai/dsh-storage-domain'
import * as storageJson from '@deepseek-ai/dsh-storage-json'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import Tools, { type ToolRunContext } from '@deepseek-ai/dsh-tools'
import { NativeToolRegistry } from '@deepseek-ai/dsh-tools/pipeline'
import { afterEach, describe, expect, it } from 'vitest'

import { ANSWER, LESSON, PREPARED, prepared } from './lesson.js'
import { API_PREFIX, createHandler } from '../../src/host/lecture/http.js'
import { Pictures } from '../../src/host/lecture/pictures.js'
import { openLectureStore } from '../../src/host/lecture/store.js'
import { motionless } from '../../src/host/lecture/physics.js'
import { createRegistry, TOOL_NAME } from '../../src/host/lecture/tools.js'
import { nextHint } from '../../src/model/lecture/guide.js'
import type { LectureView } from '../../src/model/lecture/types.js'
import { enroll } from '../enroll.js'

const dirs: string[] = []
const contexts: Context[] = []
afterEach(async () => {
  while (contexts.length) await contexts.pop()!.fiber.dispose()
  while (dirs.length) await rm(dirs.pop()!, { recursive: true, force: true })
})

async function host(dir?: string, pictures?: Pictures) {
  const root = dir ?? await mkdtemp(join(tmpdir(), 'wblecture-test-'))
  if (!dir) dirs.push(root)
  const ctx = new Context()
  contexts.push(ctx)
  await ctx.plugin(Storage)
  await ctx.plugin(storageJson, { root })
  await ctx.plugin(storageDomain, { backend: 'json' })
  const store = await openLectureStore(ctx.storageDomain)
  ctx.effect(() => () => store.close())
  ctx.provide('sessionProjections', { register: () => {} })
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(SystemPrompt, {})
  await ctx.plugin(Tools, {})
  ctx.tools.setRoot(new NativeToolRegistry())
  const registry = createRegistry(ctx, store, undefined, undefined, pictures)
  const agent = { id: 'sess-1', session: { id: 'sess-1' } } as unknown as Agent
  await enroll(ctx, agent)
  const woken: string[] = []
  let running = false
  const handler = createHandler({ store, wake: (_id, text) => { woken.push(text); return { prompted: true } }, running: () => running })
  const call = async (path: string, body?: unknown, peer: unknown = {}): Promise<{ status: number; body: { ok: boolean; view: LectureView; tutorRunning: boolean; error?: { code: string } } }> => {
    const req = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]), { method: body === undefined ? 'GET' : 'POST', url: `${API_PREFIX}${path}` }) as unknown as IncomingMessage
    const out = { statusCode: 0, text: '', setHeader() {}, end(text: string) { this.text = text } }
    await handler(req, out as unknown as ServerResponse, peer ?? undefined)
    return { status: out.statusCode, body: JSON.parse(out.text) }
  }
  const teach = (args: unknown): Promise<Record<string, unknown>> => {
    const tool = registry.getAll(agent as never)[0]
    if (!tool) throw new Error('tool hidden')
    return tool.execute(prepared(args) as never, { agent } as unknown as ToolRunContext) as Promise<Record<string, unknown>>
  }
  return { root, ctx, store, registry, agent, call, teach, woken, setRunning: (on: boolean) => { running = on } }
}
const start = { sessionId: 'sess-1', topic: '总线', locale: 'zh' }

describe('宿主端', () => {
  it('有实验能演却只画了框：手上没别的课听就先照讲、下一段再补，还有得听才退回一次', async () => {
    const { call, teach, store } = await host()
    await call('/start', { ...start, topic: '浮力' })
    const boxes = { type: 'diagram', id: 'flow', nodes: [{ id: 'a', label: '水', row: 0, col: 0 }, { id: 'b', label: '物体', row: 0, col: 1 }], edges: [{ from: 'a', to: 'b' }] }
    const first = { kind: 'lesson', title: '浮力', steps: [{ say: '水对物体有浮力。', do: boxes }, ...Array.from({ length: 5 }, () => ({ say: '慢慢讲清楚这一句。'.repeat(20) }))] }
    const result = await teach(first)
    expect(result).toMatchObject({ ok: true, steps: 6, look: expect.stringMatching(/buoyancy.*next part/s) as string })
    expect(result.readings).toBeUndefined()
    expect(store.need('sess-1').segments[0]?.steps).toEqual(first.steps)
    const second = { kind: 'lesson', title: '浮力有多大', steps: [{ say: '再看水和物体。', do: { ...boxes, id: 'flow2' } }] }
    await expect(teach(second)).rejects.toThrow(/buoyancy/)
    expect(await teach(second)).toMatchObject({ ok: true })
  })
  it('导师照抄教材带进来的、拆成两截的「≠」，话里和板书上都拼回一个字', async () => {
    const { call, teach, store } = await host()
    await call('/start', { ...start, topic: '正规子群' })
    expect(await teach({ kind: 'lesson', title: '正规子群', steps: [{ say: '这时 gNg⁻¹\u0338=N。', do: { type: 'write', id: 'w', text: 'gNg⁻¹\u0338=N' } }] })).toMatchObject({ ok: true })
    expect(store.need('sess-1').segments[0]?.steps[0]).toMatchObject({ say: '这时 gNg⁻¹≠N。', do: { text: 'gNg⁻¹≠N' } })
  })
  it('梯度下降的小球放在谷底不动：手上没课听先照讲，还有得听才提醒一次；话里说明了、后来动起来了都不提', async () => {
    const { call, teach, store } = await host()
    await call('/start', { ...start, topic: '学习率' })
    const ball = (id: string, from: number) => ({ type: 'physics', id, model: 'descent', params: [{ key: 'start', value: from }, { key: 'rate', value: 0.25 }] })
    const part = (title: string, steps: unknown[]) => ({ kind: 'lesson', title, steps })
    const long = Array.from({ length: 5 }, () => ({ say: '慢慢讲清楚这一句。'.repeat(20) }))
    expect(await teach(part('学习率', [{ say: '看小球一步一步往下走。', do: ball('a', 0) }, ...long]))).toMatchObject({ ok: true, look: expect.stringMatching(/never moves.*start=3.*next part/s) as string })
    // 接着上一段的实验只换学习率，还是不动，也要提醒
    const retune = part('换个学习率', [{ say: '学习率大一点，步子就大一点。', do: { type: 'tune', target: 'a', params: [{ key: 'rate', value: 0.1 }] } }])
    await expect(teach(retune)).rejects.toThrow(/start=0 is already the minimum/)
    expect(await teach(retune)).toMatchObject({ ok: true })
    const quiet = (steps: unknown[]) => motionless(steps as never)
    expect(quiet([{ say: '看它走。', do: ball('b', 0) }])).toMatch(/never moves/)
    expect(quiet([{ say: '站在最低点，斜率是 0，它就不动了。', do: ball('b', 0) }])).toBeUndefined()
    expect(quiet([{ say: '先放在这里。', do: ball('c', 0) }, { say: '再从 3 出发，看它往下走。', do: { type: 'tune', target: 'c', params: [{ key: 'start', value: 3 }] } }])).toBeUndefined()
    expect(quiet([{ say: '看它往下走。', do: ball('d', 3) }])).toBeUndefined()
    expect(store.need('sess-1').segments[0]?.steps[0]?.do).toMatchObject({ params: [{ key: 'start', value: 0 }, { key: 'rate', value: 0.25 }] })
  })
  it('超出模型假设一次说全，照原数改用普通板书能继续，同一个坏实验也不反复退', async () => {
    const { call, teach, store } = await host()
    await call('/start', { ...start, topic: '弹簧' })
    const steps = [
      { say: '这一步先写下条件。', do: { type: 'write', id: 'conditions', text: '核对方向和单位' } },
      { say: '先看质量和劲度系数。', do: { type: 'physics', id: 'coil', model: 'spring',
        params: [{ key:'mass', value:-1 }, { key:'stiffness', value:0 }] } },
    ]
    const attempt = { kind:'lesson', title:'检查题面', steps }
    await expect(teach(attempt)).rejects.toThrow(/ordinary board actions.*positive mass.*positive spring constant/s)
    expect(store.need('sess-1').segments).toHaveLength(0)
    expect(await teach({ ...attempt, steps: steps.slice(0,1) })).toMatchObject({ ok:true })
    const next = { ...attempt, steps: [steps[1]!] }
    await expect(teach(next)).rejects.toThrow(/ordinary board actions/)
    expect(await teach(next)).toMatchObject({ ok:true, droppedActions:[1] })
    expect(store.need('sess-1').segments.flatMap(s=>s.steps).filter(s=>s.do).map(s=>s.do?.type)).toEqual(['write'])
  })

  it('同一个工具能讲物理和回答插话。用指定条件保存实验', async () => {
    const { call, teach, store } = await host()
    await call('/start', { ...start, topic: '浮力' })
    const boxes = { type: 'diagram', id: 'flow', nodes: [{ id: 'a', label: '水', row: 0, col: 0 }, { id: 'b', label: '物体', row: 0, col: 1 }], edges: [{ from: 'a', to: 'b' }] }
    const first = { kind: 'lesson', title: '浮力', steps: [{ say: '水对物体有浮力。', do: boxes }] }
    const steps = [{ say: '把木块按在水下。', do: { type: 'physics', id: 'block', model: 'buoyancy', at: 0 } },
      { say: '一松手，木块就升起来。', do: { type: 'tune', target: 'block', at: 0.25 } }]
    const run = await teach({ ...first, steps })
    expect(run).toMatchObject({ ok: true, steps: 2 })
    expect(run.readings).toEqual([expect.stringContaining('Buoyancy=9.8N'), expect.stringContaining('Buoyancy=7.47N')])
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: 's1', step: 0 } })
    expect(await teach({ kind: 'answer', title: '换成更密的材料呢', steps: [{ say: '先换一种比水密的材料，看它沉下去。', do: { type: 'physics', id: 'sink', model: 'buoyancy', params: [{ key: 'density', value: 1400 }] } }] })).toMatchObject({ ok: true })
    expect(store.need('sess-1').segments[0]?.steps).toEqual(steps)
    expect(store.need('sess-1').segments[1]?.steps[0]?.do).toMatchObject({ model: 'buoyancy', id: 'sink' })
  })
  it('插话时只把本课试到的两帧按原条件重算，不改讲稿，不信失效的题号或时间', async () => {
    const { call, teach, woken, store } = await host()
    await call('/start', { ...start, topic: '浮力' })
    const steps = [{ say: '把木块按在水下。', do: { type: 'physics', id: 'wood', model: 'buoyancy', at: 0 } }]
    await teach({ kind: 'lesson', title: '浮力', steps })
    const question = (at: string, time: number) => call('/question', {
      sessionId: 'sess-1', text: '这两组怎么不一样？', trial: { at, setups: [
        { time: 0, values: [600, 1030, 1, 10, -10] }, { time, values: [900, 790, 1, 10, -10] },
      ] },
    })
    await question('s1:0', .01)
    expect(woken.at(-1)).toMatch(/A · buoyancy.*Buoyancy=10.3N.*\nB · buoyancy.*Buoyancy=7.9N/)
    expect(store.need('sess-1').segments[0]?.steps).toEqual(steps)
    await question('s2:0', .01)
    expect(woken.at(-1)).not.toContain('Buoyancy=')
    await question('s1:0', 120)
    expect(woken.at(-1)).not.toContain('Buoyancy=')
    expect((await call('/lab-art?key=../unknown')).status).toBe(404)
  })
  it('没开课的会话看不到工具，开课后才有', async () => {
    const { registry, agent, call } = await host()
    expect(registry.getAll(agent as never)).toEqual([])
    expect((await call('/start', start)).body.view.lecture.topic).toBe('总线')
    expect(registry.getAll(agent as never).map((t) => t.name)).toEqual([TOOL_NAME])
  })
  it('关掉网上找图，找图的工具就不见了；没有的图上不了板', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wblecture-pic-'))
    dirs.push(dir)
    const pictures = new Pictures(dir, async () => { throw new Error('offline') })
    const { registry, agent, call, teach } = await host(undefined, pictures)
    await call('/start', start)
    const names = (): string[] => registry.getAll(agent as never).map((t) => t.name)
    expect(names()).toEqual([TOOL_NAME, 'whiteboard_pictures'])
    await pictures.turn(false)
    expect(names()).toEqual([TOOL_NAME])
    const part = { kind: 'lesson', title: '看图', steps: [{ say: '先看这张照片。', do: { type: 'picture', id: 'f1', pick: 'p0123456789-960x640' } }, { say: '再写一句。', do: { type: 'write', id: 'n1', text: '记住它' } }] }
    await expect(teach(part)).rejects.toThrow(/unknown/)
  })
  it('更正：划掉了东西就算更正，普通回答和讲课不算', async () => {
    const { call, teach, store } = await host()
    await call('/start', start)
    await teach({ kind: 'lesson', title: '烧水', correction: true, steps: [{ say: '水九十度烧开。', do: { type: 'write', id: 'rule', text: '水 90 度烧开' } }] })
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: 's1', step: 0 } })
    const right = { say: '对的是这个。', do: { type: 'write', id: 'right', text: '水 100 度烧开' } }
    expect(await teach({ kind: 'answer', title: '我讲错了', steps: [{ say: '这里错了。', do: { type: 'cross', target: 'rule', snippet: '90 度' } }, right] })).toMatchObject({ ok: true, correction: true })
    expect(await teach({ kind: 'answer', title: '没讲错', steps: [{ say: '再算一遍，没有错。' }] })).not.toHaveProperty('correction')
    expect(store.need('sess-1').segments.map(({ correction }) => correction)).toEqual([undefined, true, undefined])
  })
  it('一整段没有东西看：手上还有得听就请导师补一次，快听完了先照讲、下一段再补', async () => {
    const { call, teach, store } = await host()
    await call('/start', start)
    const words = (title: string, id: string, long = 1) => ({ kind: 'lesson', title, steps: Array.from({ length: 4 }, (_, i) => ({ say: '这一句慢慢讲清楚。'.repeat(long), do: { type: 'write', id: `${id}${i}`, text: `要点 ${i}` } })) })
    expect(await teach(words('第一段', 'a', 20))).toMatchObject({ ok: true, look: expect.stringMatching(/next part/) as string })
    await expect(teach(words('第二段', 'b'))).rejects.toThrow(/only words and formulas.*send the same part again unchanged/s)
    const again = await teach(words('第二段', 'b'))
    expect(again).toMatchObject({ ok: true })
    expect(again).not.toHaveProperty('look')
    expect(store.need('sess-1').segments).toHaveLength(2)
  })
  it('备课卡上说好要让他亲眼看见的，到收尾还没摆出来：手上有得听就提一次，改了主意原样再送就行；摆过了不提', async () => {
    const card = { ...PREPARED.card, see: [{ what: '平均数越来越挤', with: 'sampling' }] }
    const table = { type: 'table', id: 't', rows: [['次数', '平均'], ['1', '7.1'], ['2', '6.6']] }
    const first = { kind: 'lesson', title: '第一段', card, steps: [{ say: '先看这张表。'.repeat(20), do: table }, ...Array.from({ length: 4 }, (_, i) => ({ say: '这一句慢慢讲清楚。'.repeat(20), do: { type: 'write', id: `a${i}`, text: `要点 ${i}` } }))] }
    const last = { kind: 'lesson', title: '收尾', last: true, card: undefined, steps: [{ say: '说完了。', do: { type: 'write', id: 'z', text: '说完了' } }] }
    const one = await host()
    await one.call('/start', start)
    await one.teach(first)
    await expect(one.teach(last)).rejects.toThrow(/has to see this to get it: "平均数越来越挤" \(sampling\).*send the same part again unchanged/s)
    expect(await one.teach(last)).toMatchObject({ ok: true })
    const two = await host()
    await two.call('/start', start)
    await two.teach({ ...first, steps: [...first.steps, { say: '真的抽几次。', do: { type: 'physics', id: 'd', model: 'sampling' } }] })
    expect(await two.teach(last)).toMatchObject({ ok: true })
  })
  it('学生答错时划掉刚写的个人错例，不把答疑变成可分享的老师更正', async () => {
    const { call, teach, store } = await host()
    await call('/start', start)
    await teach({ kind: 'lesson', title: '单价', steps: [{ say: '总价除以数量。', do: { type: 'write', id: 'price', text: '24 ÷ 4 = 6' } }] })
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: 's1', step: 0 } })
    const reply = await teach({ kind: 'answer', title: '两个量别放反', steps: [
      { say: '这是你写的。', do: { type: 'write', id: 'own', text: '4 ÷ 24' } },
      { say: '这个算的是每元能买几斤。', do: { type: 'cross', target: 'own' } },
    ] })
    expect(reply).not.toHaveProperty('correction')
    expect(store.need('sess-1').segments.at(-1)?.correction).toBeUndefined()
  })
  it('没登录一律拒绝；坏输入、未知路径、重复开课各有明确的错误', async () => {
    const { call } = await host()
    expect((await call('/start', start, null)).status).toBe(401)
    expect((await call('/start', { ...start, sessionId: '../../etc' })).status).toBe(400)
    expect((await call('/start', '{oops')).status).toBe(400)
    expect((await call('/start', { ...start, topic: 'x'.repeat(40_000) })).status).toBe(400)
    expect((await call('/nope', {})).status).toBe(404)
    expect((await call('/constructor', {})).status).toBe(404)
    expect((await call('/start')).status).toBe(405)
    expect((await call('/question', { sessionId: 'nobody', text: '喂' })).status).toBe(404)
    await call('/start', start)
    expect((await call('/start', start)).status).toBe(409)
  })
  it('物理也走原来的 /guess：检查有符号的位置，只记一次，直接听仍记 null', async () => {
    for (const guess of [[-6.5], null]) {
      const { call, teach, woken } = await host()
      await call('/start', start)
      const result = await teach({ kind: 'lesson', title: '水里的物块', steps: [
        { say: '从水下松手。', do: { type: 'write', id: 'data', text: '物块高 10 cm' } },
        { say: '露出水面后浮力会变小。', do: { type: 'physics', id: 'tank', model: 'buoyancy', guess: '停稳后中心在哪儿？' } },
        { say: '现在浮力和重力相等。', do: { type: 'tune', target: 'tank', focus: 'balance' } },
      ] })
      expect(result).toMatchObject({ ok: true })
      const at = { sessionId: 'sess-1', segmentId: String(result.part), target: 'tank' }
      const before = woken.length
      for (const invalid of [[-18.1], [5.1], [0, 1]]) expect((await call('/guess', { ...at, guess: invalid })).status).toBe(400)
      expect((await call('/guess', { ...at, guess })).body.view.segments[0]!.guesses).toEqual({ tank: guess })
      expect((await call('/guess', { ...at, guess: [0] })).body.view.segments[0]!.guesses).toEqual({ tank: guess })
      expect(woken).toHaveLength(before)
    }
  })
  it('先猜的那一笔：对得上图才记，记过一次不再改，不为这个叫导师', async () => {
    const { call, teach, woken } = await host()
    await call('/start', start)
    const { part } = await teach(LESSON[1])
    const at = { sessionId: 'sess-1', segmentId: String(part), target: 'loss' }
    const guess = Array.from({ length: 41 }, (_, i) => 10 - i / 5)
    const before = woken.length
    expect((await call('/guess', { ...at, guess: [1, 2, 3] })).status).toBe(400)
    expect((await call('/guess', { ...at, target: 'nope', guess })).status).toBe(400)
    expect((await call('/guess', { ...at, segmentId: 's99', guess })).status).toBe(404)
    expect((await call('/guess', { ...at, guess: 'x' })).status).toBe(400)
    expect((await call('/guess', { ...at, guess })).body.view.segments[0]!.guesses).toEqual({ loss: guess })
    expect((await call('/guess', { ...at, guess: null })).body.view.segments[0]!.guesses).toEqual({ loss: guess })
    expect(woken).toHaveLength(before)
  })
  it('圈着一处问：说清圈的是什么，记到那段回答上；圈的东西不在板上了，就当普通提问', async () => {
    const { call, teach, woken, store } = await host()
    await call('/start', start)
    await teach({ kind: 'lesson', title: '烧水', steps: [{ say: '水一百度烧开。', do: { type: 'write', id: 'rule', text: '水 100 度烧开' } }] })
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: 's1', step: 0 } })
    const circled = { at: 's1:0', spots: ['u2-4'], words: '「100」', within: '水 100 度烧开' }
    const ask = (body: object) => call('/question', { sessionId: 'sess-1', text: '这是什么意思？', ...body })
    expect((await ask({ circled })).body.view.lecture.asked).toEqual(circled)
    expect(woken.at(-1)).toBe('我打断一下（正讲到「烧水」）：我在白板上圈住了「100」。这是什么意思？')
    const reply = { kind: 'answer', title: '一百度', steps: [{ say: '你圈的是一百。' }] }
    await teach(reply)
    expect(store.need('sess-1').segments.at(-1)!.circled).toEqual(circled)
    expect(store.need('sess-1').lecture.asked).toBeUndefined()
    await teach(reply)
    expect(store.need('sess-1').segments.at(-1)!.circled).toBeUndefined()
    // 圈过、又改成打字问：不能把上一个圈算到这个问题头上
    await ask({ circled })
    expect((await ask({})).body.view.lecture.asked).toBeUndefined()
    expect(woken.at(-1)).toBe('我打断一下（正讲到「烧水」）：这是什么意思？')
    expect((await ask({ circled: { ...circled, at: 's9:0' } })).body.view.lecture.asked).toBeUndefined()
    expect(woken.at(-1)).not.toContain('圈')
    expect((await ask({ circled: { ...circled, spots: ['<b>'] } })).status).toBe(400)
  })
  it('完整一堂课：备课、讲到最后一段叫导师、插话、回答提问', async () => {
    const { call, teach, woken } = await host()
    await call('/start', start)
    expect(woken).toEqual(['我想学「总线」。请开始在白板上讲。'])
    await expect(teach(ANSWER)).rejects.toThrow(/has not started/)
    const [one, two] = LESSON
    const intro = await teach({ kind: 'lesson', title: '开场', steps: [{ say: '先看个大概。' }, { say: '马上开始。' }] })
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: String(intro.part), step: 0 } })
    expect(woken.at(-1)).toContain('请接着准备下一段')
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: String(intro.part), step: 1 } })
    expect(woken).toHaveLength(2)
    const first = await teach(one)
    expect(first).toMatchObject({ ok: true, steps: 7 })
    const id = String(first.part)
    // 这一段以提问结尾，也不等回答，下一段现在就备
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: id, step: 1 } })
    expect(woken).toHaveLength(3)
    expect(woken.at(-1)).toContain('请接着准备下一段')
    await call('/question', { sessionId: 'sess-1', text: '为什么先发地址？' })
    expect(woken.at(-1)).toContain('为什么先发地址？')
    const answer = await teach(ANSWER)
    const anchored = await call('/anchor', { sessionId: 'sess-1', segmentId: String(answer.part), anchor: `${id}:1` })
    expect(anchored.body.view.segments.at(-1)).toMatchObject({ kind: 'answer', anchor: `${id}:1` })
    const replied = await call('/reply', { sessionId: 'sess-1', segmentId: id, text: '要来回一趟' })
    expect(replied.body.view.segments[1]!.reply).toBe('要来回一趟')
    expect(woken.at(-1)).toContain('要来回一趟')
    expect(await teach(two)).toMatchObject({ ok: true })
  })
  it('选了选项：备好的话马上接上，不叫导师；跳过也有一句', async () => {
    for (const [text, said] of [['CPU 算得太慢', 0], [null, 3]] as const) {
      const { call, teach, woken } = await host()
      await call('/start', start)
      const id = String((await teach(LESSON[0])).part)
      await teach(LESSON[1])
      const before = woken.length
      const { view } = (await call('/reply', { sessionId: 'sess-1', segmentId: id, text })).body
      const ask = LESSON[0]!.steps.at(-1)!.do as { replies: string[] }
      expect(view.segments.at(-1)).toMatchObject({ kind: 'answer', instant: true, anchor: `${id}:6`, steps: [{ say: ask.replies[said] }] })
      expect(woken).toHaveLength(before)
      expect(nextHint(view)).toMatch(/^Stop now/)
    }
  })
  it('自己写的回答只回应一次，另写一份，不接在下一段开头', async () => {
    // 真模型试讲时，最后一段已经回应过，又多发了一段内容重复的回答
    const { call, teach } = await host()
    await call('/start', start)
    const [one, two] = LESSON
    const first = String((await teach(one)).part)
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: first, step: 6 } })
    await call('/question', { sessionId: 'sess-1', text: '为什么？' })
    await teach(ANSWER)
    // 作答之前的插话回答不算回应
    const owed = await call('/reply', { sessionId: 'sess-1', segmentId: first, text: '答错了' })
    expect(nextHint(owed.body.view)).toMatch(new RegExp(`answer to ${first} now: one kind "answer"`))
    // 先交了下一段也不算回应过
    expect((await teach({ ...two, last: true })).next).toMatch(/one kind "answer"/)
    expect((await teach({ kind: 'answer', title: '往返', steps: [{ say: '你说得对。' }] })).next).toMatch(/^Stop now\..*responded to/)
  })
  it('讲完以后才作答，叫导师单独回应一次', async () => {
    const { call, teach } = await host()
    await call('/start', start)
    const only = String((await teach({ ...LESSON[0], last: true })).part)
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: only, step: 6 } })
    const replied = await call('/reply', { sessionId: 'sess-1', segmentId: only, text: '答案' })
    expect(nextHint(replied.body.view)).toMatch(/one kind "answer"/)
    expect((await teach(ANSWER)).next).toMatch(/^Stop now\./)
    expect((await call(`/state?sessionId=sess-1`)).body.view.segments).toHaveLength(2)
  })
  it('记得用几倍速在听；调回 1 倍就不记了，旧页面不报也行', async () => {
    const { call, teach, store } = await host()
    await call('/start', start)
    const cursor = { segmentId: String((await teach(LESSON[0])).part), step: 0 }
    await call('/cursor', { sessionId: 'sess-1', cursor, rate: 1.5 })
    expect(store.view('sess-1')!.lecture.rate).toBe(1.5)
    await call('/cursor', { sessionId: 'sess-1', cursor, rate: 1 })
    expect(store.view('sess-1')!.lecture.rate).toBeUndefined()
    expect((await call('/cursor', { sessionId: 'sess-1', cursor })).status).toBe(200)
    expect((await call('/cursor', { sessionId: 'sess-1', cursor, rate: 0 })).status).toBe(400)
  })
  it('导师正在忙时不重复叫它', async () => {
    const { call, teach, woken, setRunning } = await host()
    await call('/start', start)
    const { part } = await teach(LESSON[0])
    setRunning(true)
    await call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: String(part), step: 0 } })
    expect(woken).toHaveLength(1)
  })
  it('表和图的数对不上就退回，说清差在哪；改对了收下。连着改不对，课照讲，表和图都留着', async () => {
    const { call, teach, store } = await host()
    await call('/start', start)
    const part = (fn: string, xMax: number, id = '') => ({ kind: 'lesson', title: '小麦和机器', steps: [
      { say: '同一个小时，种麦子收 10 斤，造机器出 2 台。', do: { type: 'table', id: `hour${id}`, rows: [['这一小时', '得到', '放弃'], ['种小麦', '10 斤小麦', '2 台机器'], ['造机器', '2 台机器', '10 斤小麦']] } },
      { say: '把每一种分法都连起来。', do: { type: 'plot', id: `ppc${id}`, fn, xMin: 0, xMax, xLabel: '小麦（斤）', yLabel: '机器（台）' } },
    ] })
    await expect(teach(part('20 - 0.8*x', 25))).rejects.toThrow(/nothing was shown.*[^]*step 2: the table "hour" and the graph "ppc" disagree/)
    expect(store.need('sess-1').segments).toHaveLength(0)
    await expect(teach(part('20 - 0.2*x', 100))).resolves.toMatchObject({ ok: true, steps: 2 })
    for (let i = 0; i < 2; i += 1) await expect(teach(part('20 - 0.8*x', 25, 'b'))).rejects.toThrow(/disagree/)
    const kept = await teach(part('20 - 0.8*x', 25, 'b'))
    expect(kept).toMatchObject({ ok: true, steps: 2 })
    expect(kept['droppedActions']).toBeUndefined()
  })
  it('写错两次退回并说明，第三次去掉画不出来的动作', async () => {
    const { call, teach, store } = await host()
    await call('/start', start)
    const bad = { kind: 'lesson', title: '坏的', steps: [{ say: '写', do: { type: 'write', id: 'a', text: '地址' } }, { say: '圈', do: { type: 'mark', target: 'a', snippet: '数据', style: 'circle' } }] }
    await expect(teach(bad)).rejects.toThrow(/step 2: snippet "数据" is not in "a"/)
    await expect(teach(bad)).rejects.toThrow(/nothing was shown/)
    expect(store.view('sess-1')!.segments).toEqual([])
    expect(await teach(bad)).toMatchObject({ ok: true, droppedActions: [2] })
    expect(store.view('sess-1')!.segments[0]).toMatchObject({ steps: [{ say: '写' }, { say: '圈' }], lost: [1] })
  })
  it('弱模型把嵌套内容写成 JSON 字符串，也能读懂', async () => {
    const { call, teach } = await host()
    await call('/start', start)
    expect(await teach({ kind: 'lesson', title: '甲', steps: JSON.stringify([{ say: '写', do: JSON.stringify({ type: 'write', id: 'a', text: '好' }) }, { say: '完', do: null }]) })).toMatchObject({ ok: true, steps: 2 })
  })
  it('备课卡写成字符串也读得懂；一直写不对，第三次不要它，课照讲', async () => {
    const { call, teach } = await host()
    await call('/start', start)
    const { card, ...part } = LESSON[0]!
    expect(await teach({ ...part, card: JSON.stringify({ ...card, words: JSON.stringify(card!.words) }), wonder: JSON.stringify(part.wonder) })).toMatchObject({ ok: true })
    expect((await call('/state?sessionId=sess-1')).body.view.segments[0]!.card).toEqual(card)
    const bad = { kind: 'lesson', title: '再一段', card: { want: '' }, steps: [{ say: '写一行字。', do: { type: 'write', id: 'z', text: '好' } }, { say: '就这样。' }] }
    for (let i = 0; i < 2; i += 1) await expect(teach(bad)).rejects.toThrow('card')
    expect(await teach(bad)).toMatchObject({ ok: true, steps: 2 })
  })
  it('重启后课和进度都在', async () => {
    const a = await host()
    await a.call('/start', start)
    const { part } = await a.teach(LESSON[0])
    await a.call('/cursor', { sessionId: 'sess-1', cursor: { segmentId: String(part), step: 3 } })
    await contexts.pop()!.fiber.dispose()
    const b = await host(a.root)
    const { view } = (await b.call('/state?sessionId=sess-1')).body
    expect(view.lecture.cursor).toEqual({ segmentId: part, step: 3 })
    expect(view.segments[0]!.steps).toHaveLength(7)
  })
})
