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
import { openDtutorStore } from '../src/host/store.js'
import { openStudy } from '../src/host/study.js'

const cleanup: (() => Promise<unknown>)[] = []
afterEach(async () => { while (cleanup.length) await cleanup.pop()!() })

async function open(forget?: (id: string) => Promise<void>, dir?: string) {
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
  const study = await openStudy(ctx.storageDomain, { tutor: await openDtutorStore(ctx.storageDomain), lecture: undefined, course, running: () => false, ...(forget ? { forget } : {}) })
  return { root, course, study, stop }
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

it('删掉的同时那边还在记：删掉的不会被后写的旧样子带回来，重启后还是删掉的', async () => {
  const first = await open()
  await first.course.start({ sessionId: 'a', ...course })
  await first.study.enter('a', 'course')
  await Promise.all([first.study.remove('a'), first.study.enter('a', 'course'), first.study.arrange('a', { pinned: true })])
  expect(first.study.gone('a')).toBe(true)
  await first.stop()
  const again = await open(undefined, first.root)
  expect(again.study.gone('a')).toBe(true)
})
