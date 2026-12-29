/** 请模型看图认字：选谁、怎么问、回的话怎么拆、出了岔子算哪一种。DSH 的模型服务是假的，不花钱。 */
import type { Context } from '@deepseek-ai/cordis'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { hostSeer, seenIn } from '../../src/host/book/seer.js'

const FLASH = { provider: 'deepseek', model: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }
type Reply = string | { readonly code: string }
/** 假的宿主。`replies` 是模型一次次怎么回，对象是出了岔子。 */
function host(replies: Reply[], models: Record<string, readonly string[] | undefined> = { 'deepseek-flash': ['text', 'image'], 'deepseek-v4-pro': ['text'] }, now = 'deepseek-flash', own?: { provider: string; model: string }) {
  const asked: Record<string, unknown>[] = []
  const services: Record<string, unknown> = {
    agentDefaultModel: { currentSelection: () => ({ provider: 'deepseek', model: now, reasoningEffort: 'high' }) },
    attachments: { saveImages: async (list: { data: Uint8Array }[]) => list.map(({ data }) => ({ id: `img-${data.length}` })) },
    llm: {
      listProviders: () => [{ id: 'other' }, { id: 'deepseek' }],
      listModels: async (provider: string) => (provider === 'other' ? [{ id: 'eye-1', name: 'Eye 1', inputModalities: ['text', 'image'] }, { id: 'maybe', name: '没写明' }] : Object.entries(models).map(([id, inputModalities]) => ({ id, name: id === 'deepseek-flash' ? FLASH.name : 'DeepSeek-V4-Pro', inputModalities }))),
      resolveModelInfo: async (_: string, id: string) => ({ name: id === 'deepseek-flash' ? FLASH.name : 'DeepSeek-V4-Pro', inputModalities: models[id] }),
      prepareCall: async (config: Record<string, unknown>, _: AbortSignal, configure: (controls: Record<string, unknown>, model: unknown) => Record<string, unknown>) => ({
        config: { ...config, ...configure({}, { defaultMaxTokens: 8000, reasoning: { efforts: [{ id: 'off' }, { id: 'high' }] } }) },
        async* stream(options: Record<string, unknown>) {
          asked.push(options)
          const reply = replies.shift() ?? ''
          if (typeof reply === 'string') { for (const text of reply.match(/[^]{1,7}/g) ?? []) yield { type: 'text-delta', index: 0, text }; yield { type: 'usage', usage: { inputTokens: 900, outputTokens: 40 } }; yield { type: 'finish', reason: { kind: 'stop' } } } else yield { type: 'finish', reason: { kind: 'error', failure: { message: 'x', ...reply } } }
        },
      }),
    },
  }
  return { asked, services, seer: hostSeer({ get: (name: string) => services[name], logger: { debug: () => {} } } as unknown as Context, () => own ?? null) }
}
const PNG = Buffer.from('a page')
const page = { no: 3, of: 12, name: '期末.pdf' }
const never = new AbortController().signal

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
afterEach(() => { vi.useRealTimers() })

describe('请谁认', () => {
  it('他选的那个看得了图，就是它；看不了，摆出看得了的，同一家的在前，没写明的不推荐', async () => {
    expect(await host([]).seer.choices()).toEqual({ chosen: { ...FLASH, sees: true }, others: [] })
    const { chosen, others } = await host([], undefined, 'deepseek-v4-pro').seer.choices()
    expect(chosen).toMatchObject({ model: 'deepseek-v4-pro', sees: false })
    expect(others.map(({ model }) => model)).toEqual(['deepseek-flash', 'eye-1'])
  })

  it('单独给 DSH-Grind 选过的，先用那一个', async () => {
    const { chosen } = await host([], undefined, 'deepseek-v4-pro', { provider: 'deepseek', model: 'deepseek-flash' }).seer.choices()
    expect(chosen).toEqual({ ...FLASH, sees: true })
  })

  it('他自己接的模型没写明看不看得了图：让他试；没有模型服务就是没有', async () => {
    expect((await host([], { 'deepseek-flash': undefined }).seer.choices()).chosen!.sees).toBe(true)
    const { services, seer } = host([])
    delete services.llm
    expect(await seer.choices()).toEqual({ others: [] })
    await expect(seer.read(FLASH, PNG, page, never)).rejects.toMatchObject({ code: 'no-key' })
  })
})

describe('认一页', () => {
  it('带上图、第几页和文件名；用想得最少的那一档；回的话一行一行拆开', async () => {
    const { asked, seer } = host(['turn: 0\n一、选择题\n1．一杯咖啡\n\nA．变多  B．变少\n'])
    expect(await seer.read(FLASH, PNG, page, never)).toEqual({ turn: 0, lines: ['一、选择题', '1．一杯咖啡', 'A．变多  B．变少'] })
    expect(asked[0]).toMatchObject({ provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'off', maxTokens: 8000, messages: [{ role: 'user', content: [{ type: 'text', text: 'Page 3 of 12 of "期末.pdf".' }, { type: 'image', attachment: { id: 'img-6' } }] }] })
    expect(asked[0]!.system).toContain('Do not correct, translate, solve')
  })

  it('说图是歪的，先不要字；没写那一行、包了代码框、加了粗的，也拆得开', () => {
    expect(seenIn('turn: 90')).toEqual({ turn: 90, lines: [] })
    expect(seenIn('**turn: 270**')).toEqual({ turn: 270, lines: [] })
    expect(seenIn('```\nturn: 0\n# 热学\n**1．** 变凉\n```')).toEqual({ turn: 0, lines: ['热学', '1． 变凉'] })
    expect(seenIn('热学\n变凉')).toEqual({ turn: 0, lines: ['热学', '变凉'] })
    expect(seenIn('turn: 45\n热学')).toEqual({ turn: 0, lines: ['热学'] })
    expect(seenIn('')).toEqual({ turn: 0, lines: [] })
  })

  it('没额度、没登录、看不了图：马上说，不重试', async () => {
    for (const [code, trouble] of [['QUOTA', 'no-balance'], ['ACCOUNT_QUOTA', 'no-balance'], ['MISSING_CREDENTIAL', 'no-key'], ['AUTH', 'no-key'], ['ACCOUNT_SIGN_IN_REQUIRED', 'no-key'], ['MODEL_UNSUPPORTED', 'cannot-see']] as const) {
      const { asked, seer } = host([{ code }])
      await expect(seer.read(FLASH, PNG, page, never), code).rejects.toMatchObject({ code: trouble })
      expect(asked).toHaveLength(1)
    }
  })

  it('忙不过来就等一等再试两次；一直忙才说；不肯抄的那一页当没有字', async () => {
    const wait = async <T>(work: Promise<T>): Promise<T> => { const done = work.catch(() => undefined); for (let i = 0; i < 6; i += 1) await vi.advanceTimersByTimeAsync(10_000); await done; return work }
    const once = host([{ code: 'RATE_LIMIT' }, 'turn: 0\n热学'])
    expect((await wait(once.seer.read(FLASH, PNG, page, never))).lines).toEqual(['热学'])
    const still = host([{ code: 'RATE_LIMIT' }, { code: 'RATE_LIMIT' }, { code: 'RATE_LIMIT' }])
    await expect(wait(still.seer.read(FLASH, PNG, page, never))).rejects.toMatchObject({ code: 'busy' })
    expect(still.asked).toHaveLength(3)
    expect(still.asked.map(({ reasoningEffort }) => reasoningEffort)).toEqual(['off', 'off', 'off'])
    // 有的服务不许关掉思考，关了就报错：再试时换成最低的那一档
    const strict = host([{ code: 'INVALID_REQUEST' }, 'turn: 0\n热学'])
    expect((await wait(strict.seer.read(FLASH, PNG, page, never))).lines).toEqual(['热学'])
    expect(strict.asked.map(({ reasoningEffort }) => reasoningEffort)).toEqual(['off', 'high'])
    expect(await host([{ code: 'CONTENT_REFUSED' }]).seer.read(FLASH, PNG, page, never)).toEqual({ turn: 0, lines: [] })
  })

  it('学习者停下了，不再试', async () => {
    const halt = new AbortController()
    halt.abort()
    const { asked, seer } = host([{ code: 'NETWORK' }])
    await expect(seer.read(FLASH, PNG, page, halt.signal)).rejects.toMatchObject({ code: 'failed' })
    expect(asked).toHaveLength(1)
  })
})
