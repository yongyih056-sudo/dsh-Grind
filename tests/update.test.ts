import { expect, it, vi } from 'vitest'

import { createUpdates, newer, type PluginManager } from '../src/host/update.js'

const ok = { application: 'applied' }
const bad = { application: 'failed' }
function setup(bundle: object, manager: Partial<PluginManager>, version = '0.3.4') {
  const host = { listBundles: async () => [{ name: '@yongyih056/dsh-grind', installed: true, enabled: true, removable: true, ...bundle }], updateBundle: vi.fn(), removeBundle: vi.fn(async () => ok), installBundle: vi.fn(async () => ok), ...manager }
  const state = { phase: 'idle' as const }
  const ask = vi.fn(async () => ({ version, registry: 'https://r/' }))
  return { host, ask, updates: createUpdates(() => host as never, () => {}, { current: '0.3.3', ask, state: state as never }) }
}

it('0.3.10 比 0.3.9 新，一样的不算新', () => {
  expect([newer('0.3.10', '0.3.9'), newer('0.3.3', '0.3.3'), newer('0.3.2', '0.4.0')]).toEqual([true, false, false])
})

it('没点更新就只问版本，不动安装', async () => {
  const { host, updates, ask } = setup({ source: '@yongyih056/dsh-grind@0.3.3', update: 'registry' }, {})
  expect(await updates.view()).toEqual({ current: '0.3.3', latest: '0.3.4', phase: 'idle', able: true })
  await updates.view()
  expect(ask).toHaveBeenCalledTimes(1)
  expect(host.updateBundle).not.toHaveBeenCalled()
})

it('用包名装的走 DSH 自带的升级', async () => {
  const { host, updates } = setup({ source: '@yongyih056/dsh-grind@0.3.3', update: 'registry' }, { updateBundle: vi.fn(async () => ({ result: bad, restore: ok })) })
  expect((await updates.start()).phase).toBe('running')
  await vi.waitFor(async () => expect((await updates.view()).phase).toBe('failed'))
  expect(host.updateBundle).toHaveBeenCalledWith('@yongyih056/dsh-grind', '0.3.4', { registry: 'https://r/' })
  expect(host.removeBundle).not.toHaveBeenCalled()
})

it('用网址装的先移除再装，装不上就照原来的装回去', async () => {
  const source = 'github:SenmuuuuW/dsh-Grind'
  const installBundle = vi.fn(async (spec: string) => (spec === source ? ok : bad))
  const { updates } = setup({ source }, { installBundle })
  await updates.start()
  await vi.waitFor(async () => expect((await updates.view()).phase).toBe('failed'))
  expect(installBundle.mock.calls.map(([spec]) => spec)).toEqual(['@yongyih056/dsh-grind@0.3.4', source])
})

it('已经是最新、或者是开发时接进来的，都不动', async () => {
  const same = setup({ source: '@yongyih056/dsh-grind@0.3.3', update: 'registry' }, {}, '0.3.3')
  expect((await same.updates.start()).phase).toBe('idle')
  const link = setup({ source: 'link:/somewhere' }, {})
  expect((await link.updates.start()).able).toBe(false)
  for (const fn of [same.host.updateBundle, link.host.removeBundle]) expect(fn).not.toHaveBeenCalled()
})

it('即使宿主同时标为可升级，开发链接也绝不升级或移除', async () => {
  const { updates, host } = setup({ source: 'link:/example', update: 'registry' }, {})
  expect((await updates.view()).able).toBe(false)
  await updates.start()
  expect(host.updateBundle).not.toHaveBeenCalled()
  expect(host.removeBundle).not.toHaveBeenCalled()
})

it('缺安装接口的旧宿主不能先移除安装包', async () => {
  const { host, updates } = setup({ source: 'file:grind.tgz' }, {})
  Reflect.deleteProperty(host, 'installBundle')
  expect((await updates.start()).able).toBe(false)
  expect(host.removeBundle).not.toHaveBeenCalled()
})

it('移除以后安装同步报错也要尝试还原，旧来源失效后按旧版号重装', async () => {
  const source = 'file:grind.tgz'
  const specs: string[] = []
  const { updates } = setup({ source }, { installBundle: (spec) => {
    specs.push(spec)
    if (spec !== '@yongyih056/dsh-grind@0.3.3') throw new Error('not available')
    return Promise.resolve(ok)
  } })
  await updates.start()
  await vi.waitFor(async () => expect((await updates.view()).phase).toBe('failed'))
  expect(specs).toEqual(['@yongyih056/dsh-grind@0.3.4', source, '@yongyih056/dsh-grind@0.3.3'])
})

it('更新和还原均失败要明确说需重装，要求重启与立即生效分开', async () => {
  for (const [result, expected] of [[bad, 'gone'], [{ application: 'restart-required' }, 'restart']] as const) {
    const { updates } = setup({ source: 'file:grind.tgz' }, { installBundle: async () => result })
    await updates.start()
    await vi.waitFor(async () => expect((await updates.view()).phase).toBe(expected))
  }
})

it('官方源可用时不让先应答的旧镜像决定升级版本', async () => {
  try {
    vi.stubGlobal('fetch', async (url: string) => {
      const official = url.startsWith('https://registry.npmjs.org/')
      if (official) await new Promise(resolve => setTimeout(resolve, 10))
      return Response.json({ version: official ? '0.3.5' : '0.3.4' })
    })
    const updates = createUpdates(() => undefined, () => {}, { state: { phase: 'idle' }, current: '0.3.3' })
    expect((await updates.view()).latest).toBe('0.3.5')
  } finally { vi.unstubAllGlobals() }
})

it('重新确认时更换了版本，不安装没有显示给用户的版本', async () => {
  const { updates, ask, host } = setup({ source: 'file:grind.tgz' }, {})
  expect((await updates.view()).latest).toBe('0.3.4')
  ask.mockResolvedValueOnce({ version: '0.3.5', registry: 'https://r/' })
  expect((await updates.start()).latest).toBe('0.3.5')
  expect(host.removeBundle).not.toHaveBeenCalled()
})

it('从自己的仓库装的：去自己的仓库问新版，按新提交升级，不换成 npm 官方版', async () => {
  const sha = 'a'.repeat(40)
  const source = 'github:yongyih056-sudo/dsh-Grind#0fa1e24a2c35c19e0dfc59c6faf7cbf357abbda1'
  const host = { listBundles: async () => [{ name: '@yongyih056/dsh-grind', installed: true, enabled: true, removable: true, source, update: 'git' }], updateBundle: vi.fn(async () => ({ result: ok })), removeBundle: vi.fn(async () => ok), installBundle: vi.fn(async () => ok) }
  const ask = vi.fn(async () => ({ version: '0.9.9', registry: 'https://r/' }))
  const askFork = vi.fn(async () => ({ version: '0.4.3', spec: `github:yongyih056-sudo/dsh-Grind#${sha}` }))
  const updates = createUpdates(() => host as never, () => {}, { current: '0.4.2', ask, askFork, state: { phase: 'idle' } as never })
  expect(await updates.view()).toEqual({ current: '0.4.2', latest: '0.4.3', phase: 'idle', able: true })
  expect(ask).not.toHaveBeenCalled()
  await updates.start()
  await vi.waitFor(async () => expect((await updates.view()).phase).toBe('idle'))
  expect(host.updateBundle).toHaveBeenCalledWith('@yongyih056/dsh-grind', '0.4.3', { spec: `github:yongyih056-sudo/dsh-Grind#${sha}` })
  expect(host.removeBundle).not.toHaveBeenCalled()
  expect(host.installBundle).not.toHaveBeenCalled()
})

it('从自己的仓库装的、仓库没新提交：npm 官方再新也不提示、不动', async () => {
  const source = 'github:yongyih056-sudo/dsh-Grind#0fa1e24a2c35c19e0dfc59c6faf7cbf357abbda1'
  const host = { listBundles: async () => [{ name: '@yongyih056/dsh-grind', installed: true, enabled: true, removable: true, source, update: 'git' }], updateBundle: vi.fn(), removeBundle: vi.fn(), installBundle: vi.fn() }
  const ask = vi.fn(async () => ({ version: '0.9.9', registry: 'https://r/' }))
  const askFork = vi.fn(async () => ({ version: '0.4.2', spec: `github:yongyih056-sudo/dsh-Grind#${'b'.repeat(40)}` }))
  const updates = createUpdates(() => host as never, () => {}, { current: '0.4.2', ask, askFork, state: { phase: 'idle' } as never })
  expect((await updates.view()).latest).toBe(null)
  expect((await updates.start()).phase).toBe('idle')
  expect(ask).not.toHaveBeenCalled()
  expect(host.updateBundle).not.toHaveBeenCalled()
})

it('从自己的仓库装的、宿主没有按提交升级的接口：不给更新按钮，也不退回官方版', async () => {
  const source = 'github:yongyih056-sudo/dsh-Grind#0fa1e24a2c35c19e0dfc59c6faf7cbf357abbda1'
  const host = { listBundles: async () => [{ name: '@yongyih056/dsh-grind', installed: true, enabled: true, removable: true, source, update: 'git' }], removeBundle: vi.fn(async () => ok), installBundle: vi.fn(async () => ok) }
  const updates = createUpdates(() => host as never, () => {}, { current: '0.4.2', askFork: async () => ({ version: '0.4.3', spec: `github:yongyih056-sudo/dsh-Grind#${'c'.repeat(40)}` }), state: { phase: 'idle' } as never })
  expect((await updates.start()).able).toBe(false)
  expect(host.removeBundle).not.toHaveBeenCalled()
  expect(host.installBundle).not.toHaveBeenCalled()
})
