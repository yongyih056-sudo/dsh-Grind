/** 搬到一半出事：哪一步断了都不丢课，也不多出一份。 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import * as storageDomain from '@deepseek-ai/dsh-storage-domain'
import * as storageJson from '@deepseek-ai/dsh-storage-json'
import { afterEach, expect, it, vi } from 'vitest'

import { openCourseStore } from '../src/host/course/store.js'
import { openLectureStore } from '../src/host/lecture/store.js'
import { openDtutorStore } from '../src/host/store.js'
import { openStudy } from '../src/host/study.js'
import type { StudySides } from '../src/host/study.js'

const cleanup: (() => Promise<unknown>)[] = []
afterEach(async () => { while (cleanup.length) await cleanup.pop()!() })

async function open(forget?: (id: string) => Promise<void>, dir?: string, extra: Partial<StudySides> = {}) {
  const root = dir ?? await mkdtemp(join(tmpdir(), 'dtcarry-'))
  if (!dir) cleanup.push(() => rm(root, { recursive: true, force: true }))
  const ctx = new Context()
  let live = true
  const stop = async () => { if (live) { live = false; await ctx.fiber.dispose() } }
  cleanup.push(stop)
  await ctx.plugin(Storage)
  await ctx.plugin(storageJson, { root })
  await ctx.plugin(storageDomain, { backend: 'json' })
  const course = await openCourseStore(ctx.storageDomain, undefined)
  const lecture = await openLectureStore(ctx.storageDomain)
  const study = await openStudy(ctx.storageDomain, { tutor: await openDtutorStore(ctx.storageDomain), lecture, course, running: () => false, ...(forget ? { forget } : {}), ...extra })
  return { root, course, lecture, study, stop }
}
const ids = (study: Awaited<ReturnType<typeof open>>['study']) => study.topics().map(({ sessionId }) => sessionId)
const course = { kind: 'short', topic: '导数', locale: 'zh' } as const

it('备份没存下：抄的作废，原来的照用', async () => {
  const { course: store, study } = await open()
  await store.start({ sessionId: 'a', ...course })
  await expect(study.carry('a', 'b', async () => { throw new Error('no space') })).rejects.toThrow('no space')
  expect(ids(study)).toEqual(['a'])
  expect(store.has('b')).toBe(false)
})

it('抄齐以后才断的：重启接着收拾，只剩新的一份', async () => {
  const first = await open(async (id) => { if (id === 'a') throw new Error('power cut') })
  await first.course.start({ sessionId: 'a', ...course })
  await expect(first.study.carry('a', 'b', async () => {})).rejects.toThrow('power cut')
  await first.stop()
  const second = await open(undefined, first.root)
  expect(second.course.has('a') && second.course.has('b')).toBe(true)
  await second.study.settleCarried()
  expect(ids(second.study)).toEqual(['b'])
  expect(second.course.has('a')).toBe(false)
})

it('还没抄齐就断了：抄的那半份不列出来，重启后清掉', async () => {
  const first = await open()
  await first.course.start({ sessionId: 'a', ...course })
  void first.study.carry('a', 'b', () => new Promise(() => {}))
  await vi.waitFor(() => { expect(first.course.has('b')).toBe(true) })
  expect(ids(first.study)).toEqual(['a'])
  await first.stop()
  const second = await open(undefined, first.root)
  await second.study.settleCarried()
  expect(ids(second.study)).toEqual(['a'])
  expect(second.course.has('b')).toBe(false)
})

it('同时搬两次：只搬成一次，另一个报没有可搬的', async () => {
  const { course: store, study } = await open()
  await store.start({ sessionId: 'a', ...course })
  const results = await Promise.allSettled([
    study.carry('a', 'b', async () => {}),
    study.carry('a', 'c', async () => {}),
  ])
  expect(results.filter((one) => one.status === 'fulfilled')).toHaveLength(1)
  expect(results.filter((one) => one.status === 'rejected')).toHaveLength(1)
  expect(ids(study)).toHaveLength(1)
  expect(['b', 'c']).toContain(ids(study)[0])
})

it('搬移进行中删掉源：删除等搬完，不会把源又放回来', async () => {
  let release: (() => void) | undefined
  let began: (() => void) | undefined
  const gate = new Promise<void>((resolve) => { release = resolve })
  const started = new Promise<void>((resolve) => { began = resolve })
  const { course: store, study } = await open(undefined, undefined, { carry: async () => { began?.(); await gate; return undefined } })
  await store.start({ sessionId: 'a', ...course })
  const moving = study.carry('a', 'b', async () => {})
  await started
  const removing = study.remove('a')
  release?.()
  await Promise.all([moving, removing])
  expect(ids(study)).toEqual(['b'])
  expect(store.has('a')).toBe(false)
})

it('复制期间源被改写：搬移作废，源保留，目标清掉', async () => {
  let mutate: (() => Promise<void>) | undefined
  const { course: store, study } = await open(undefined, undefined, { carry: async () => { await mutate?.(); return undefined } })
  await store.start({ sessionId: 'a', ...course })
  mutate = async () => { await store.setWay('a', { way: 'direct' }) }
  await expect(study.carry('a', 'b', async () => {})).rejects.toThrow('the source changed while copying')
  expect(ids(study)).toEqual(['a'])
  expect(store.has('b')).toBe(false)
})

it('删掉后彻底清理和回答同时发生：不会留下半份', async () => {
  const { lecture, study } = await open()
  await lecture.start({ sessionId: 'a', topic: 't', locale: 'en' })
  await lecture.addSegment('a', {
    kind: 'lesson', title: 'q', last: false, replan: undefined,
    steps: [{ say: 'q' }, { say: 'pick', do: { type: 'ask', question: 'pick', options: ['A', 'B'], answer: 'A', replies: ['yes', 'no'] } }],
  })
  await study.remove('a')
  const results = await Promise.allSettled([study.erase('a'), lecture.setReply('a', 's1', 'A')])
  expect(results.some((one) => one.status === 'fulfilled')).toBe(true)
  expect(lecture.has('a')).toBe(false)
  expect(study.topics()).toEqual([])
})
