/**
 * DSH-Grind 自己用哪个模型。没选就跟着 DSH 的默认模型。
 *
 * - 管新开的课和看图认字。正在上的课用哪个，记在它自己的对话里，这里不去改。
 * - 选过的后来用不了，就说用不了，不悄悄换成别的：单独选一个的人，多半就是不想中途换。
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'

import { OwnModelSchema } from '../model/own-model.js'
import type { Effort, ModelChoices, ModelGroup, OwnModel, ModelPick } from '../model/own-model.js'

const PATIENCE_MS = 4000
/** DSH 自己的选择框里，这两家不列「不思考」（0.4 `client-ui-model-selection`）。这里跟它一致。 */
const NO_OFF = new Set(['deepseek-account', 'deepseek-official'])

interface Reasoning { readonly efforts?: readonly { readonly id: string; readonly name?: string }[]; readonly defaultEffort?: string }
interface Llm {
  listProviders(): readonly { readonly id: string; readonly name?: string }[]
  listModels(provider: string): Promise<readonly { readonly id: string; readonly name?: string }[]>
  resolveModelInfo(provider: string, model: string): Promise<{ readonly name?: string; readonly reasoning?: Reasoning }>
}
interface Defaults { currentSelection(): ModelPick }

const listed = (provider: string, reasoning: Reasoning | undefined): Effort[] => (reasoning?.efforts ?? [])
  .filter((one) => one.id !== 'off' || !NO_OFF.has(provider) || reasoning?.defaultEffort === 'off').map((one) => ({ id: one.id, name: one.name ?? one.id }))

export class ModelGoneError extends Error {
  constructor() { super('the model chosen for DSH-Grind is not available') }
}

/** 等一会儿。没等到、出了错，就用 `instead`。 */
export const soon = <T>(work: Promise<T>, instead: T): Promise<T> => Promise.race([work.catch(() => instead), new Promise<T>((resolve) => { setTimeout(() => resolve(instead), PATIENCE_MS).unref() })])

export class OwnModels {
  #own: OwnModel | null = null

  constructor(private readonly ctx: Context, readonly dir = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'diagnostic-tutor')) {}

  async open(): Promise<this> {
    try { this.#own = OwnModelSchema.parse(JSON.parse(await readFile(join(this.dir, 'model.json'), 'utf8'))) } catch { /* 还没选过 */ }
    return this
  }

  get own(): OwnModel | null { return this.#own }

  #service<T>(name: string): T | undefined { return (this.ctx.get as (name: string) => unknown).call(this.ctx, name) as T | undefined }

  /** 新开一门课用哪个。没选过就没有，跟着 DSH。 */
  async forCourse(): Promise<ModelPick | undefined> {
    if (!this.#own) return undefined
    const { provider, model, reasoningEffort } = this.#own
    if (!await this.#look(this.#own)) throw new ModelGoneError()
    return { provider, model, ...(reasoningEffort === undefined ? {} : { reasoningEffort }) }
  }

  /** `null` 是改回跟着 DSH。 */
  async pick(next: ModelPick | null): Promise<void> {
    const found = next && await this.#look(next)
    if (next && !found) throw new ModelGoneError()
    const own = next && found ? { ...next, ...found } : null
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    const file = join(this.dir, 'model.json')
    await writeFile(`${file}.part`, JSON.stringify(own), { mode: 0o600 })
    await rename(`${file}.part`, file)
    this.#own = own
  }

  async choices(): Promise<ModelChoices> {
    const llm = this.#service<Llm>('llm')
    const now = this.#service<Defaults>('agentDefaultModel')?.currentSelection()
    const own = this.#own
    const [groups, dsh, found] = await Promise.all([
      Promise.all((llm?.listProviders() ?? []).map(async ({ id, name }): Promise<ModelGroup> => ({ id, name: name ?? id, models: await this.#models(llm!, id) }))),
      now && llm ? soon(llm.resolveModelInfo(now.provider, now.model), {}) : undefined,
      own ? this.#look(own) : undefined,
    ])
    return { own, gone: own !== null && !found, dsh: now ? { name: dsh?.name ?? now.model } : null, groups: groups.filter(({ models }) => models.length > 0) }
  }

  async #models(llm: Llm, provider: string): Promise<ModelGroup['models']> {
    const models = await soon(llm.listModels(provider), [])
    return Promise.all(models.map(async ({ id, name }) => {
      const { reasoning } = await soon(llm.resolveModelInfo(provider, id), {})
      return { id, name: name ?? id, efforts: listed(provider, reasoning) }
    }))
  }

  /** 这个模型有哪几档推理等级，没选时用哪一档。 */
  async effortsOf({ provider, model }: ModelPick): Promise<{ readonly efforts: readonly Effort[]; readonly usual?: string | undefined }> {
    const llm = this.#service<Llm>('llm')
    const reasoning = llm && (await soon(llm.resolveModelInfo(provider, model), {})).reasoning
    return { efforts: listed(provider, reasoning), usual: reasoning?.defaultEffort }
  }

  /** 现在用得了就给出名字。清单一时问不到的不算用不了，真不行时模型那边会说。 */
  async #look({ provider, model, reasoningEffort }: ModelPick): Promise<{ readonly name: string; readonly effortName?: string } | undefined> {
    const llm = this.#service<Llm>('llm')
    if (!llm?.listProviders().some(({ id }) => id === provider)) return undefined
    const [list, info] = await Promise.all([soon(llm.listModels(provider), []), soon(llm.resolveModelInfo(provider, model), undefined)])
    const listed = list.find(({ id }) => id === model)
    if (list.length > 0 && !listed) return undefined
    const effort = info?.reasoning?.efforts?.find(({ id }) => id === reasoningEffort)
    if (reasoningEffort !== undefined && info && !effort) return undefined
    return { name: listed?.name ?? info?.name ?? model, ...(reasoningEffort === undefined ? {} : { effortName: effort?.name ?? reasoningEffort }) }
  }
}
