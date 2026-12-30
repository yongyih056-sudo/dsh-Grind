/**
 * 把小抄存进这个对话的工作区，放在「学习笔记」文件夹里。
 *
 * 用宿主自己的文件服务写，按这个对话现在的权限来：对话是「仅可查看」就不写，请学习者自己改，插件不替他放开。
 * 只新建，从不覆盖：同名的已经有了，就在名字后面加数字。
 */
import type { Context } from '@deepseek-ai/cordis'

export type SaveProblem = 'no-workspace' | 'read-only' | 'failed'
export class SaveError extends Error {
  constructor(readonly code: SaveProblem) { super(code) }
}
const FOLDER = { zh: '学习笔记', en: 'Study notes' } as const
const TRIES = 50
/** 只新建，已经有了就别写。 */
const ONLY_NEW = { kind: 'createIfAbsent' } as const

/** 宿主文件服务里，这里用得到的那一小块。 */
interface Files {
  resolve(path: string, opts: { cwd: string }): Promise<object>
  stat(target: object): Promise<object | undefined>
  writeText(target: object, content: string, how: object, signal: undefined, policy: Policy | undefined): Promise<unknown>
}
/** 宿主按对话算出来的权限：能不能写、只能写在哪个文件夹里。 */
interface Policy { readonly mode: string; readonly workspaceRoot: string }
interface Policies { resolve(request: { session: object }): Policy }

const codeOf = (error: unknown): unknown => (error as { code?: unknown } | undefined)?.code
/**
 * 0.4.1 起要连新文件的权限一起交，照以前那样写，它没动文件就先报 `FS_INVALID_ARGUMENT`，这时换新写法。
 * 不能反过来先试新写法：以前的 DSH 看不懂，会当成「随便写」，把同名的盖掉。
 */
const writeNew = (files: Files, target: object, text: string, policy: Policy | undefined): Promise<unknown> =>
  files.writeText(target, text, ONLY_NEW, undefined, policy).catch((error: unknown) => {
    if (codeOf(error) !== 'FS_INVALID_ARGUMENT') throw error
    return files.writeText(target, text, { createMode: 0o644, expected: ONLY_NEW }, undefined, policy)
  })

/** 主题是学习者随便写的，去掉文件名里不能用的字。 */
export function fileName(topic: string): string {
  const name = topic.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^[.\s]+/, '').slice(0, 60).trim()
  return name || 'notes'
}

export async function saveNotes(ctx: Context, sessionId: string, topic: string, locale: 'zh' | 'en', text: string): Promise<string> {
  const session = (ctx.get('agents')?.get(sessionId as never) as { session?: { header?: { cwd?: string } } } | undefined)?.session
  const cwd = session?.header?.cwd
  const find = (name: string): unknown => (ctx.get as (name: string) => unknown)(name)
  const files = find('fs') as Files | undefined
  if (!session || !cwd || !files) throw new SaveError('no-workspace')
  const policy = (find('sandboxPolicy') as Policies | undefined)?.resolve({ session })
  if (policy?.mode === 'read-only') throw new SaveError('read-only')
  try {
    for (let no = 1; no <= TRIES; no += 1) {
      const path = `${FOLDER[locale]}/${fileName(topic)}${no === 1 ? '' : ` ${no}`}.md`
      const target = await files.resolve(path, { cwd })
      if (await files.stat(target)) continue
      try { await writeNew(files, target, text, policy); return path } catch (error) {
        // 刚好被别人抢先建了同名的：换下一个编号，不让整次保存失败
        if (codeOf(error) === 'FS_ALREADY_EXISTS') continue
        throw error
      }
    }
  } catch (error) {
    if (codeOf(error) === 'FS_SANDBOX_DENIED') throw new SaveError('read-only')
    ctx.logger.warn(`[diagnostic-tutor] could not save the notes: ${String(error)}`)
  }
  throw new SaveError('failed')
}
