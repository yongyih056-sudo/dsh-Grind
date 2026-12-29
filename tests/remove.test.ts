/** 删掉一个主题：先留 30 天，能原样放回来；到了日子才真的没有，而且只没有它自己的。 */
import { readdir, rm, writeFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { COURSE_PREFIX } from '../src/host/course/http.js'
import { STUDY_PREFIX } from '../src/host/http-study.js'
import { API_PREFIX } from '../src/host/http.js'
import { API_PREFIX as LECTURE_PREFIX } from '../src/host/lecture/http.js'
import { lessonKey } from '../src/model/course/types.js'
import { daysKept } from '../src/model/kept.js'
import { boot } from './boot.js'
import { heard, planned, quiz } from './course-flow.js'
import type { Started } from './course-flow.js'

const goTo = (day: string): void => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${day}T10:00`)) }
afterEach(() => { vi.useRealTimers() })

/** 上完一节、考完小测的一门课，旁边还有别的对话里的一堂旧课和一份旧诊断。 */
async function learned(): Promise<Started> {
  goTo('2026-12-01')
  const it = await planned()
  await heard(it, 'l1')
  await it.use(it.a, 'course_quiz', quiz('l1'))
  await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index: 0, choice: 0 })
  await it.post('/quiz/answer', { lessonId: 'l1', no: 1, index: 1, choice: null })
  goTo('2026-12-02')
  for (const id of ['b', 'c']) await it.agent(id)
  await it.call(`${LECTURE_PREFIX}/start`, { sessionId: 'b', topic: '总线', locale: 'zh' })
  await it.call(`${API_PREFIX}/start`, { sessionId: 'c', goal: '总线' })
  return it
}
const go = (it: Started, how: string, sessionId = 'a') => it.call(`${STUDY_PREFIX}/${how}`, { sessionId })
const all = async (it: Started) => (await it.call(`${STUDY_PREFIX}/topics`)).body.topics
const course = async (it: Started) => (await it.call(`${COURSE_PREFIX}/state?sessionId=a`)).body.view
const board = async (it: Started) => (await it.call(`${LECTURE_PREFIX}/state?sessionId=${lessonKey('a', 'l1')}`)).body.view
const recall = async (it: Started) => (await it.call(`${STUDY_PREFIX}/recall`)).body.cards as unknown[]
/** 磁盘上还留着哪个对话的东西。路径统一用 `/`，Windows 的反斜杠不影响下面的断言。 */
const files = async (root: string): Promise<string[]> => (await readdir(root, { recursive: true })).map((path) => path.replaceAll('\\', '/')).filter((path) => path.endsWith('.json'))

describe('删掉和放回来', () => {
  it('这个对话正忙着学习者自己的别的事，删课不打断它', async () => {
    const it = await learned()
    it.a.status = 'running'
    it.event('a', 'user/message', { source: { kind: 'user' } })
    it.event('a', 'tool/call', { name: 'bash' })
    await go(it, 'remove')
    expect(it.a.cancel).not.toHaveBeenCalled()
  })

  it('删掉以后导师不再管它，正忙的也停下；放回来，一样都不少', async () => {
    const it = await learned()
    const before = { view: await course(it), board: await board(it), recall: await recall(it), topic: (await all(it)).find(({ sessionId }) => sessionId === 'a') }
    expect(before.recall.length).toBeGreaterThan(0)
    expect((await it.sees(it.a)).tools).not.toEqual([])
    it.a.status = 'running'
    it.event('a', 'user/message', { source: { kind: 'whiteboard-lecture' } })
    expect((await go(it, 'remove')).body.topic).toMatchObject({ sessionId: 'a', deletedAt: new Date().toISOString() })
    expect(it.a.cancel).toHaveBeenCalledOnce()
    it.a.status = 'idle'
    expect(await it.sees(it.a)).toMatchObject({ tools: [], protocols: [], states: [] })
    expect(await recall(it)).toEqual([])
    // 别的窗口里还开着旧页面，点了也不叫导师；也打不开
    const said = it.asked().length
    expect((await it.post('/ask', { request: '再讲讲' })).reply).toMatchObject({ prompted: false, reason: 'deleted' })
    expect(it.asked()).toHaveLength(said)
    expect((await it.call(`${STUDY_PREFIX}/open`, { sessionId: 'a', mode: 'course' })).status).toBe(404)
    // 重启以后还记得是删掉的
    await it.stop()
    const again = { ...it, ...await boot({ dir: it.root }) } as Started
    expect((await all(again)).filter(({ deletedAt }) => deletedAt).map(({ sessionId }) => sessionId)).toEqual(['a'])
    expect((await go(again, 'restore')).body.topic).toEqual(before.topic)
    expect({ view: await course(again), board: await board(again), recall: await recall(again) }).toEqual({ view: before.view, board: before.board, recall: before.recall })
  })

  it('满 30 天才真的没有；别的主题和学过的日子都不动', async () => {
    const it = await learned()
    const others = async () => (await all(it)).filter(({ sessionId }) => sessionId !== 'a')
    const [kept, days] = [await others(), (await it.call(`${STUDY_PREFIX}/activity`)).body]
    await go(it, 'remove')
    goTo('2026-12-31')
    expect((await all(it)).map(({ sessionId }) => sessionId).sort()).toEqual(['a', 'b', 'c'])
    expect(await course(it)).not.toBeNull()
    goTo('2027-01-01')
    expect((await all(it)).map(({ sessionId }) => sessionId).sort()).toEqual(['b', 'c'])
    expect(await others()).toEqual(kept)
    expect([await course(it), await board(it), (await it.call(`${STUDY_PREFIX}/topic?sessionId=a`)).body.topic]).toEqual([null, null, null])
    expect((await files(it.root)).filter((path) => /(^|\/)a(--|\.json)/.test(path))).toEqual([])
    expect((await files(it.root)).filter((path) => /(^|\/)[bc]\.json/.test(path)).length).toBeGreaterThan(2)
    const after = (await it.call(`${STUDY_PREFIX}/activity`)).body as unknown as { days: unknown; firstAt: string }
    expect(after.days).toEqual(days.days)
    expect(new Date(after.firstAt).toDateString()).toBe(new Date('2026-12-01T10:00').toDateString())
  })

  it('旧的白板课和诊断也能彻底删掉；没先删的不能直接彻底删', async () => {
    const it = await learned()
    expect((await go(it, 'erase', 'b')).status).toBe(409)
    expect((await go(it, 'restore', 'b')).status).toBe(409)
    expect((await go(it, 'remove', 'nobody')).status).toBe(404)
    for (const id of ['b', 'c']) {
      expect((await go(it, 'remove', id)).status).toBe(200)
      expect((await go(it, 'erase', id)).body).toMatchObject({ ok: true, topic: null })
    }
    expect((await all(it)).map(({ sessionId }) => sessionId)).toEqual(['a'])
    expect((await files(it.root)).filter((path) => /dtutor\//.test(path))).toEqual([])
    expect(await course(it)).not.toBeNull()
  })

  it('没存成就不算删掉', async () => {
    const it = await learned()
    const dir = `${it.root}/${(await readdir(it.root, { recursive: true })).find((path) => /dtstudy.*sessions$/.test(path))}`
    // chmod 不能把 Windows 的目录变成不可写。把目录换成同名普通文件，各平台写记录都会失败。
    await rm(dir, { recursive: true, force: true })
    await writeFile(dir, 'not a directory')
    try {
      expect((await go(it, 'remove')).status).toBe(500)
      expect((await it.sees(it.a)).tools).not.toEqual([])
    } finally { await rm(dir, { recursive: true, force: true }) }
  })
})

describe('还留几天', () => {
  it('刚删是 30 天，到点是 0；日子读不懂的不删', () => {
    const now = Date.parse('2026-12-26T00:00:00Z')
    expect(daysKept('2026-12-26T00:00:00Z', now)).toBe(30)
    expect(daysKept('2026-11-26T00:00:01Z', now)).toBe(1)
    expect(daysKept('2026-11-26T00:00:00Z', now)).toBe(0)
    expect(daysKept('昨天', now)).toBe(30)
  })
})
