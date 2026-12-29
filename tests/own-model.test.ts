/** 单独给 DSH-Grind 选模型：存下来、开课时用上、用不了时说清楚。DSH 的模型服务是假的。 */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'

import { boot } from './boot.js'

const EFFORTS = [{ id: 'off', name: 'Off' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }]
const PRO = { provider: 'kimi', model: 'k3', reasoningEffort: 'max' }

async function start(dir?: string) {
  const it = await boot(dir === undefined ? {} : { dir })
  const providers = [{ id: 'deepseek-official', name: 'DeepSeek' }, { id: 'kimi', name: 'Kimi' }, { id: 'down', name: 'Down' }]
  const catalog: Record<string, { id: string; name: string }[]> = { 'deepseek-official': [{ id: 'flash', name: 'Flash' }], kimi: [{ id: 'k3', name: 'Kimi K3' }, { id: 'plain', name: 'Plain' }] }
  const listModels = vi.fn(async (provider: string) => { const models = catalog[provider]; if (!models) throw new Error('no answer'); return models })
  it.ctx.provide('llm' as never, {
    listProviders: () => providers, listModels,
    resolveModelInfo: async (_: string, id: string) => ({ ...(id === 'plain' ? {} : { reasoning: { efforts: EFFORTS, defaultEffort: 'high' } }) }),
  } as never)
  it.ctx.provide('agentDefaultModel' as never, { currentSelection: () => ({ provider: 'deepseek-official', model: 'flash', reasoningEffort: 'high' }) } as never)
  it.ctx.provide('workspaceRegistry' as never, { get: () => ({ path: '/work' }), archivedSessionIds: [] } as never)
  const select = vi.fn()
  const create = vi.spyOn(it.ctx.get('agents')!, 'create').mockImplementation((async ({ sessionId }: { sessionId: string }) => ({ agent: { id: sessionId, model: { select } } })) as never)
  const room = () => it.call('/diagnostic-tutor/study/room', { workspaceId: 'w' })
  return { ...it, providers, catalog, listModels, select, create, room, model: (body?: unknown) => it.call('/diagnostic-tutor/study/model', body), choices: () => it.call('/diagnostic-tutor/study/model/choices') }
}

it('没选过就跟着 DSH；选过的，以后新开的课都用它，重开 DSH 也还在', async () => {
  const first = await start()
  expect((await first.model()).body.own).toBeNull()
  await first.room()
  expect(first.create.mock.lastCall![0]).toMatchObject({ agentOptions: { provider: 'deepseek-official', model: 'flash', reasoningEffort: 'high' } })
  expect(first.select).not.toHaveBeenCalled()

  expect((await first.model({ own: PRO })).body.own).toEqual({ ...PRO, name: 'Kimi K3', effortName: 'Max' })
  await first.room()
  expect(first.create.mock.lastCall![0]).toMatchObject({ agentOptions: PRO })
  expect(first.select).toHaveBeenCalledWith(PRO)
  expect(await readFile(join(first.root, 'diagnostic-tutor', 'model.json'), 'utf8')).toContain('k3')
  await first.stop()

  const again = await start(first.root)
  // 主页一打开就要名字，不为这个去问每一家
  expect((await again.model()).body.own).toMatchObject({ name: 'Kimi K3' })
  expect(again.listModels).not.toHaveBeenCalled()
  await again.model({ own: null })
  await again.room()
  expect(again.create.mock.lastCall![0]).toMatchObject({ agentOptions: { model: 'flash' } })
})

it('列出每家的模型和档位；有一家没回话，别家照常', async () => {
  const { choices } = await start()
  expect((await choices()).body).toMatchObject({
    own: null, gone: false, dsh: { name: 'flash' },
    groups: [
      // DSH 自己的选择框不给这一家列「不思考」，这里也不列
      { id: 'deepseek-official', name: 'DeepSeek', models: [{ id: 'flash', name: 'Flash', efforts: [{ id: 'high', name: 'High' }, { id: 'max', name: 'Max' }] }] },
      { id: 'kimi', name: 'Kimi', models: [{ id: 'k3', efforts: EFFORTS }, { id: 'plain', efforts: [] }] },
    ],
  })
})

it('选过的用不了了：不开课，也不悄悄换成 DSH 的；清单一时问不到不算用不了', async () => {
  const { model, choices, room, create, providers, catalog } = await start()
  await model({ own: PRO })
  const kimi = catalog.kimi!
  delete catalog.kimi
  expect((await room()).status).toBe(200)
  create.mockClear()

  catalog.kimi = kimi.slice(1)
  expect((await choices()).body.gone).toBe(true)
  expect(await room()).toMatchObject({ status: 503, body: { error: { code: 'model-gone' } } })
  catalog.kimi = kimi
  providers.splice(1, 1)
  expect(await room()).toMatchObject({ status: 503, body: { error: { code: 'model-gone' } } })
  expect(create).not.toHaveBeenCalled()
  await model({ own: null })
  expect((await room()).status).toBe(200)
})

it('没有的模型、没有的档位存不进去，原来选的还在；存坏了的当没选过', async () => {
  const { model, root, stop } = await start()
  await model({ own: PRO })
  expect((await model({ own: { provider: 'kimi', model: 'nope' } })).status).toBe(409)
  expect((await model({ own: { ...PRO, reasoningEffort: 'ultra' } })).status).toBe(409)
  expect((await model({ own: { provider: 'kimi' } })).status).toBe(400)
  expect((await model({})).status).toBe(400)
  expect((await model()).body.own).toMatchObject(PRO)
  await stop()
  await writeFile(join(root, 'diagnostic-tutor', 'model.json'), '{"provider":')
  expect((await (await start(root)).model()).body.own).toBeNull()
})
