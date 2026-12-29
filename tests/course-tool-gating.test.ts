/** 课程确认路线前，白板工具用不上；确认后才出现，省掉每轮的工具定义。 */
import { describe, expect, it } from 'vitest'

import { createRegistry, TOOL_NAME } from '../src/host/lecture/tools.js'
import type { TeachRoute } from '../src/host/lecture/tools.js'

function setup(ready: boolean | undefined) {
  const handlers = new Map<string, (payload: { agent: unknown }) => void>()
  const ctx = {
    on: (event: string, fn: (payload: { agent: unknown }) => void) => { handlers.set(event, fn); return () => {} },
    get: (name: string) => (name === 'agents' ? { list: () => [], get: () => undefined } : undefined),
  }
  const store = { has: () => false, view: () => undefined } as never
  const route: TeachRoute = {
    has: () => true,
    ...(ready === undefined ? {} : { ready: () => ready }),
    keyOf: () => 'sess-1--l1',
    hint: () => '',
  }
  const registry = createRegistry(ctx as never, store, () => true, route)
  const agent = { id: 'sess-1' } as never
  handlers.get('agent/created')!({ agent })
  return { registry, agent }
}

describe('课程白板工具的开放时机', () => {
  it('摸底/排课阶段不给白板工具，确认路线后才给', () => {
    const { registry, agent } = setup(false)
    expect(registry.getAll(agent)).toEqual([])
    expect(registry.get(TOOL_NAME, agent)).toBeUndefined()

    const later = setup(true)
    expect(later.registry.getAll(later.agent).map(({ name }) => name)).toEqual([TOOL_NAME])
    expect(later.registry.get(TOOL_NAME, later.agent)?.name).toBe(TOOL_NAME)
  })

  it('没有 ready 的旧注入实现仍按原样开放', () => {
    const { registry, agent } = setup(undefined)
    expect(registry.getAll(agent).map(({ name }) => name)).toEqual([TOOL_NAME])
  })
})
