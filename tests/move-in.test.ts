/** 旧课从普通对话搬进课自己的对话：装上整个插件，宿主那三个服务是假的。 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { COURSE_PREFIX } from '../src/host/course/http.js'
import { STUDY_PREFIX } from '../src/host/http-study.js'
import { API_PREFIX } from '../src/host/http.js'
import { API_PREFIX as LECTURE_PREFIX } from '../src/host/lecture/http.js'
import { boot } from './boot.js'

type Booted = Awaited<ReturnType<typeof boot>>
const topics = async (it: Booted) => (await it.call(`${STUDY_PREFIX}/topics`)).body.topics
/** 宿主的服务晚于插件起来，跟真的一样。 */
const host = (it: Booted, options: { origins?: Record<string, string>; archived?: string[]; fork?: () => Promise<never>; forkSession?: unknown } = {}) => {
  const archived = [...(options.archived ?? [])]
  let count = 0
  const fork = vi.fn(options.fork ?? (async ({ sessionId }: { sessionId: string }) => ({ sessionId: `new${++count}-${sessionId}` })))
  it.ctx.provide('sessionPersistence' as never, { stat: async (id: string) => (id === 'lost' ? undefined : { header: { cwd: '/w', ...(options.origins?.[id] ? { origin: options.origins[id] } : {}) } }) } as never)
  it.ctx.provide('workspaceRegistry' as never, { archivedSessionIds: archived, get: () => undefined, archiveSession: async (id: string) => { archived.push(id) } } as never)
  it.ctx.provide('sessionController' as never, { fork, ...(options.forkSession ? { forkSession: options.forkSession } : {}) } as never)
  return { archived, fork }
}
const backups = async (it: Booted) => readdir(join(it.root, 'diagnostic-tutor', 'moved')).catch(() => [])
const startCourse = (it: Booted, sessionId: string, topic: string) => it.call(`${COURSE_PREFIX}/start`, { sessionId, kind: 'short', topic, locale: 'zh' })

describe('旧课搬进自己的对话', () => {
  it('课、白板课、诊断都换到新编号下，名字和置顶还在；原来的对话归档，备份里是原样的记录', async () => {
    const it = await boot()
    for (const id of ['a', 'b', 'c']) await it.agent(id)
    expect((await startCourse(it, 'a', '导数')).status).toBe(200)
    await it.call(`${LECTURE_PREFIX}/start`, { sessionId: 'b', topic: '总线', locale: 'zh' })
    await it.call(`${API_PREFIX}/start`, { sessionId: 'c', goal: '内存', background: '会一点' })
    await it.call(`${STUDY_PREFIX}/arrange`, { sessionId: 'a', title: '我的导数', pinned: true })
    const before = await topics(it)
    const { archived, fork } = host(it)
    await vi.waitFor(async () => { expect(archived).toHaveLength(3) }, 5000)
    expect(fork).toHaveBeenCalledWith({ sessionId: 'a', origin: 'side' })
    const after = await topics(it)
    const plain = (list: typeof before) => list.map((topic) => ({ ...topic, sessionId: topic.sessionId.replace(/^new\d-/, '') })).sort((x, y) => x.sessionId.localeCompare(y.sessionId))
    expect(plain(after)).toEqual(plain(before))
    expect(after.every(({ sessionId }) => sessionId.startsWith('new'))).toBe(true)
    expect(after.find(({ title }) => title === '我的导数')?.pinned).toBe(true)
    const moved = after.find(({ mode }) => mode === 'course')!.sessionId
    expect(JSON.parse(await readFile(join(it.root, 'diagnostic-tutor', 'moved', `${moved}.json`), 'utf8'))).toMatchObject({ from: 'a', to: moved, rows: { courses: [{ sessionId: 'a', topic: '导数' }], study: [{ title: '我的导数' }] } })
    // 重启以后还是这样；彻底删掉，备份也没了
    await it.stop()
    const again = await boot({ dir: it.root })
    expect(plain(await topics(again))).toEqual(plain(before))
    await again.call(`${STUDY_PREFIX}/remove`, { sessionId: moved })
    await again.call(`${STUDY_PREFIX}/erase`, { sessionId: moved })
    expect(await backups(again)).not.toContain(`${moved}.json`)
    expect(await topics(again)).toHaveLength(2)
  })

  it('DSH 0.4 的 fork 只抄成普通对话：有 forkSession 就用它，抄出来的左栏不列', async () => {
    const it = await boot()
    await it.agent('a')
    await startCourse(it, 'a', '导数')
    const forkSession = vi.fn(async (sessionId: string, plan: () => unknown) => ({ sessionId: `side-${sessionId}`, plan: plan() }))
    const { archived, fork } = host(it, { forkSession })
    await vi.waitFor(async () => { expect(archived).toEqual(['a']) }, 5000)
    expect(fork).not.toHaveBeenCalled()
    expect((await forkSession.mock.results[0]!.value).plan).toEqual({ cut: { kind: 'latest-completed-turn' }, meta: { origin: 'side' } })
    expect((await topics(it)).map(({ sessionId }) => sessionId)).toEqual(['side-a'])
  })

  it('不搬：已经搬过的、收起来的、自己归档过的、正忙着的、对话已经没了的', async () => {
    const it = await boot()
    for (const id of ['side', 'away', 'kept', 'busy', 'lost']) { const agent = await it.agent(id); await startCourse(it, id, id); if (id === 'busy') agent.status = 'running' }
    await it.call(`${STUDY_PREFIX}/arrange`, { sessionId: 'away', away: true })
    const { archived, fork } = host(it, { origins: { side: 'side' }, archived: ['kept'] })
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(fork).not.toHaveBeenCalled()
    expect(archived).toEqual(['kept'])
    expect(await topics(it)).toHaveLength(5)
  })

  it('宿主抄不成，或者备份存不下：原来的课照用，什么都不归档，也不留半份', async () => {
    const it = await boot()
    await it.agent('a')
    await startCourse(it, 'a', '导数')
    const { archived } = host(it, { fork: async () => { throw new Error('disk full') } })
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect((await topics(it)).map(({ sessionId }) => sessionId)).toEqual(['a'])
    expect(archived).toEqual([])
  })
})
