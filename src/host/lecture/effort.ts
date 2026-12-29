/**
 * 举手问的这一句，让导师想多深。
 *
 * - 只管这一次回答。答完就换回这门课原来的等级：后面备课不跟着变慢，也不跟着变浅。
 * - 宿主只让整个对话换（`agent.model.select`，从下一步起），所以要自己换回来。原来是哪一档也写进文件：没答完就关了 DSH，下次照样换得回来。
 * - 学习者中途在 DSH 里自己换了模型或等级，以他换的为准，不再去动。
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { Context } from '@deepseek-ai/cordis'
import { z } from 'zod'

import { lessonKey, splitKey } from '../../model/course/types.js'
import { promised } from '../../model/lecture/guide.js'
import type { AskEffortReply } from '../../model/own-model.js'
import { PickSchema } from '../../model/own-model.js'
import type { ModelPick } from '../../model/own-model.js'
import type { OwnModels } from '../own-model.js'
import type { LectureStore } from './store.js'

/** `board`：在哪块白板上问的。`was`：这门课原来的。`now`：为这一问换上的。 */
const TurnedSchema = z.object({ board: z.string(), was: PickSchema, now: PickSchema })
type Turned = z.infer<typeof TurnedSchema>
/** 宿主给每个对话留的模型开关。旧版没有。 */
interface Switch { current(): ModelPick | undefined; select(next: ModelPick): void }

const pickOf = ({ provider, model, reasoningEffort }: ModelPick): ModelPick => ({ provider, model, ...(reasoningEffort === undefined ? {} : { reasoningEffort }) })
const same = (a: ModelPick, b: ModelPick): boolean => a.provider === b.provider && a.model === b.model && a.reasoningEffort === b.reasoningEffort

export class AskEfforts {
  readonly #turned = new Map<string, Turned>()
  #saving: Promise<void> = Promise.resolve()

  /** `open`：这门课现在开着哪一节。 */
  constructor(private readonly ctx: Context, private readonly store: Pick<LectureStore, 'view'>, private readonly models: Pick<OwnModels, 'dir' | 'effortsOf'>, private readonly open: (sessionId: string) => string | undefined = () => undefined) {}

  async load(): Promise<this> {
    // 收起插件时，等正在写的写完
    this.ctx.effect(() => () => this.#saving)
    try {
      for (const [id, one] of Object.entries(z.record(z.string(), TurnedSchema).parse(JSON.parse(await readFile(this.#file, 'utf8'))))) this.#turned.set(id, one)
    } catch { /* 没有正换着的 */ }
    return this
  }
  get #file(): string { return join(this.models.dir, 'ask-effort.json') }

  #switch(sessionId: string): Switch | undefined {
    return (this.ctx.get('agents')?.get(sessionId as never) as { readonly model?: Switch } | undefined)?.model
  }

  /** 这门课的模型有哪几档，平常用的是哪一档。模型不分档、一时问不到，就是空的。 */
  async list(board: string): Promise<AskEffortReply> {
    const { sessionId } = splitKey(board)
    const was = this.#turned.get(sessionId)?.was ?? this.#switch(sessionId)?.current()
    if (!was) return { efforts: [] }
    const { efforts, usual } = await this.models.effortsOf(was)
    const name = efforts.find(({ id }) => id === (was.reasoningEffort ?? usual))?.name
    return { efforts, ...(name === undefined ? {} : { now: name }) }
  }

  /** 要问了，换上他选的。没选、选的这个模型没有，就用这门课原来的。 */
  async turn(board: string, effort: string | undefined): Promise<void> {
    const { sessionId } = splitKey(board)
    const known = effort !== undefined && (await this.list(board)).efforts.some(({ id }) => id === effort)
    const model = this.#switch(sessionId)
    const current = model?.current()
    if (!model || !current) return
    const had = this.#turned.get(sessionId)
    const was = had && same(had.now, current) ? had.was : pickOf(current)
    const now = known ? { ...was, reasoningEffort: effort } : was
    if (same(now, was)) this.#turned.delete(sessionId)
    else this.#turned.set(sessionId, { board, was, now })
    if (!same(now, current)) model.select(now)
    if (had || !same(now, was)) await this.#save()
  }

  /** 答完了就换回来。手还举着、答应的下半截还没讲，先不换；可他要是没等答完就去上别的一节了，也换回来，不能让那一节跟着用。 */
  settle(sessionId: string): void {
    const had = this.#turned.get(sessionId)
    const model = this.#switch(sessionId)
    if (!had || !model) return
    const view = this.store.view(had.board)
    const open = this.open(sessionId)
    const here = open === undefined || lessonKey(sessionId, open) === had.board
    if (here && view && (view.lecture.raised || promised(view))) return
    this.#turned.delete(sessionId)
    const current = model.current()
    if (current && same(had.now, current)) model.select(had.was)
    void this.#save()
  }

  /** 存不下来不耽误回答，只是中途关了 DSH 就换不回来。 */
  #save(): Promise<void> {
    this.#saving = this.#saving.then(async () => {
      await mkdir(this.models.dir, { recursive: true, mode: 0o700 })
      await writeFile(`${this.#file}.part`, JSON.stringify(Object.fromEntries(this.#turned)), { mode: 0o600 })
      await rename(`${this.#file}.part`, this.#file)
    }).catch(() => undefined)
    return this.#saving
  }
}
