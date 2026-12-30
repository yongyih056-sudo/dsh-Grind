import { expect, it, vi } from 'vitest'

import { createUpdates, newer, type PluginManager } from '../src/host/update.js'

const NAME = '@yongyih056/dsh-grind'
const ok = { application: 'applied' }
const bad = { application: 'failed' }
function setup(bundle: object, manager: Partial<PluginManager>, version = '0.4.3') {
  const host = { listBundles: async () => [{ name: NAME, installed: true, enabled: true, removable: true, ...bundle }], updateBundle: vi.fn(), removeBundle: vi.fn(async () => ok), installBundle: vi.fn(async () => ok), ...manager }
  const state = { phase: 'idle' as const }
  const ask = vi.fn(async () => ({ version, spec: `github:yongyih056-sudo/dsh-Grind#${'a'.repeat(40)}` }))
  return { host, ask, updates: createUpdates(() => host as never, () => {}, { current: '0.4.2', ask, state: state as never }) }
}

it('0.4.10 比 0.4.9 新，一样的不算新', () => {
  expect([newer('0.4.10', '0.4.9'), newer('0.4.2', '0.4.2'), newer('0.4.1', '0.4.2')]).toEqual([true, false, false])
})

it('没点更新就只问版本，不动安装', async () => {
  const { host, updates, ask } = setup({ source: `github:yongyih056-sudo/dsh-Grind#${'0'.repeat(40)}`, update: 'git' }, {})
  expect(await updates.view()).toEqual({ current: '0.4.2', latest: '0.4.3', phase: 'idle', able: true })
  await updates.view()
  expect(ask).toHaveBeenCalledTimes(1)
  expect(host.updateBundle).not.toHaveBeenCalled()
})

it('从仓库装的：按新提交升级，不换成别的来源', async () => {
  const spec = `github:yongyih056-sudo/dsh-Grind#${'a'.repeat(40)}`
  const { host, updates } = setup({ source: `github:yongyih056-sudo/dsh-Grind#${'0'.repeat(40)}`, update: 'git' }, { updateBundle: vi.fn(async () => ({ result: ok })) })
  expect((await updates.start()).phase).toBe('running')
  await vi.waitFor(async () => expect((await updates.view()).phase).toBe('idle'))
  expect(host.updateBundle).toHaveBeenCalledWith(NAME, '0.4.3', { spec })
  expect(host.removeBundle).not.toHaveBeenCalled()
})

it('从仓库装的、升级失败有旧版兜底：报 failed，不报 gone', async () => {
  const { host, updates } = setup({ source: `github:yongyih056-sudo/dsh-Grind#${'0'.repeat(40)}`, update: 'git' }, { updateBundle: vi.fn(async () => ({ result: bad, restore: ok })) })
  await updates.start()
  await vi.waitFor(async () => expect((await updates.view()).phase).toBe('failed'))
  expect(host.removeBundle).not.toHaveBeenCalled()
})

it('用安装包装的：先移除再按新提交的仓库地址装，装不上照原来的来源装回去', async () => {
  const source = 'file:D:/dist/x.tgz'
  const spec = `github:yongyih056-sudo/dsh-Grind#${'a'.repeat(40)}`
  const installBundle = vi.fn(async (one: string) => (one === source ? ok : bad))
  const { updates } = setup({ source }, { installBundle })
  await updates.start()
  await vi.waitFor(async () => expect((await updates.view()).phase).toBe('failed'))
  expect(installBundle.mock.calls.map(([one]) => one)).toEqual([spec, source])
})

it('已经是最新、或者是开发时接进来的，都不动', async () => {
  const same = setup({ source: `github:yongyih056-sudo/dsh-Grind#${'0'.repeat(40)}`, update: 'git' }, {}, '0.4.2')
  expect((await same.updates.start()).phase).toBe('idle')
  const link = setup({ source: 'link:/somewhere' }, {})
  expect((await link.updates.start()).able).toBe(false)
  for (const fn of [same.host.updateBundle, link.host.removeBundle]) expect(fn).not.toHaveBeenCalled()
})

it('缺安装接口的旧宿主不能先移除安装包', async () => {
  const { host, updates } = setup({ source: 'file:grind.tgz' }, {})
  Reflect.deleteProperty(host, 'installBundle')
  expect((await updates.start()).able).toBe(false)
  expect(host.removeBundle).not.toHaveBeenCalled()
})

it('更新和还原均失败要明确说需重装，要求重启与立即生效分开', async () => {
  for (const [result, expected] of [[bad, 'gone'], [{ application: 'restart-required' }, 'restart']] as const) {
    const { updates } = setup({ source: 'file:grind.tgz' }, { installBundle: async () => result })
    await updates.start()
    await vi.waitFor(async () => expect((await updates.view()).phase).toBe(expected))
  }
})

it('重新确认时更换了版本，不安装没有显示给用户的版本', async () => {
  const { updates, ask, host } = setup({ source: 'file:grind.tgz' }, {})
  expect((await updates.view()).latest).toBe('0.4.3')
  ask.mockResolvedValueOnce({ version: '0.4.4', spec: `github:yongyih056-sudo/dsh-Grind#${'b'.repeat(40)}` })
  expect((await updates.start()).latest).toBe('0.4.4')
  expect(host.removeBundle).not.toHaveBeenCalled()
})
