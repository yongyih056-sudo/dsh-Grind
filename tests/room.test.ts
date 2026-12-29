import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'

import { NoRoomError, openRoom } from '../src/host/room.js'

const services = (extra: Record<string, unknown> = {}) => {
  const select = vi.fn()
  const create = vi.fn(async (options: { sessionId: string }) => ({ agent: { id: options.sessionId, model: { select } } }))
  const all: Record<string, unknown> = {
    agents: { create },
    workspaceRegistry: { get: (id: string) => (id === 'w1' ? { path: '/work' } : undefined) },
    agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm', reasoningEffort: 'high' }) },
    agentPresets: { resolve: async () => ({ id: 'standard' }), mount: vi.fn() },
    ...extra,
  }
  return { create, select, ctx: { get: (name: string) => all[name] } as unknown as Context }
}

describe('a course has its own conversation', () => {
  it('is marked so the host leaves it out of the sidebar, and carries no parent', async () => {
    const { create, select, ctx } = services()
    const id = await openRoom(ctx, 'w1')
    expect(id).toMatch(/^session-/)
    expect(create.mock.calls[0]?.[0]).toMatchObject({ sessionId: id, meta: { cwd: '/work', origin: 'side', agentPreset: 'standard' }, agentOptions: { provider: 'p', model: 'm', reasoningEffort: 'high' } })
    // 跟着 DSH 的不另外记，还没开讲时 DSH 换了默认，它也跟着换
    expect(select).not.toHaveBeenCalled()
    expect(create.mock.calls[0]?.[0]).not.toHaveProperty('meta.parentSession')
  })
  it('belongs to the host, so stopping the plugin for an update does not take it away', async () => {
    const own = services()
    const root = services()
    const id = await openRoom(Object.assign(own.ctx, { [Symbol.for('cordis.root')]: root.ctx }), 'w1')
    expect(root.create.mock.calls[0]?.[0]).toMatchObject({ sessionId: id })
    expect(own.create).not.toHaveBeenCalled()
  })
  it('uses the model chosen for DSH-Grind, and writes it into the conversation', async () => {
    const { create, select, ctx } = services()
    const own = { provider: 'q', model: 'n', reasoningEffort: 'max' }
    await openRoom(ctx, 'w1', own)
    expect(create.mock.calls[0]?.[0]).toMatchObject({ agentOptions: own })
    expect(select).toHaveBeenCalledWith(own)
    await openRoom(ctx, 'w1', { provider: 'q', model: 'n' })
    // 没选档位就让模型用自己的默认，不把 DSH 那一档带过来
    expect(create.mock.calls[1]?.[0]).not.toHaveProperty('agentOptions.reasoningEffort')
  })
  it('asks a 0.4 host for the main folder of the workspace environment', async () => {
    const mainDirectory = vi.fn((id: string) => `/env/${id}`)
    const { create, ctx } = services({ workspaceRegistry: { get: (id: string) => (id === 'w1' ? { defaultEnvironmentId: 'e1' } : undefined), environments: { mainDirectory } } })
    await openRoom(ctx, 'w1')
    expect(create.mock.calls[0]?.[0]).toMatchObject({ meta: { cwd: '/env/e1', origin: 'side' } })
    await expect(openRoom(ctx, 'gone')).rejects.toThrow(NoRoomError)
    expect(mainDirectory).toHaveBeenCalledOnce()
  })
  it('works without presets, and says so when the host cannot do it', async () => {
    const { create, ctx } = services({ agentPresets: undefined })
    await openRoom(ctx, 'w1')
    expect(create.mock.calls[0]?.[0]).not.toHaveProperty('meta.agentPreset')
    await expect(openRoom(ctx, 'gone')).rejects.toThrow(NoRoomError)
    await expect(openRoom(services({ agentDefaultModel: undefined }).ctx, 'w1')).rejects.toThrow(NoRoomError)
  })
})
