/**
 * 界面插画（学科封面、关系图小图、导师头像）由宿主按需给：`lib/art/<name>.webp`。
 *
 * - 浏览器 `<img>` 直接取 `GET /diagnostic-tutor/art/<name>.webp`，一次一张，带长期缓存；
 *   存成文件的课要封面时，宿主把同一张读成 data URL 放进文件里（`uiArtDataUrl`）。
 * - 名字只认 `[a-z0-9-]+\.webp`，请求里的东西永远不拼成路径。
 * - 文件是构建时从 `src/client/ui/art/` 拷到 `lib/art/` 的（见 `tsdown.config.ts`）。
 *   源码里（测试直接跑 `src/host/art.ts`）找不到 `../art/`，再看构建产物 `../../lib/art/`。
 * - 目录用 `fileURLToPath` 拼：`new URL(相对, import.meta.url)` 会被打包器/测试环境改写成 http 地址。
 */
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { WebServerLike } from './http.js'
import { guarded } from './trust-fence.js'

export const ART_PREFIX = '/diagnostic-tutor/art'
/** 编译以后在 `lib/host/`，插画在 `lib/art/`；从源码跑时退到构建产物。 */
const HERE = dirname(fileURLToPath(import.meta.url))
const DIRS: readonly string[] = [join(HERE, '..', 'art'), join(HERE, '..', '..', 'lib', 'art')]
const NAME = /^[a-z0-9-]+\.webp$/

async function readArt(name: string, dirs: readonly string[] = DIRS): Promise<Buffer | undefined> {
  if (!NAME.test(name)) return undefined
  for (const dir of dirs) {
    try {
      return await readFile(join(dir, name))
    } catch {
      // 换下一个目录
    }
  }
  return undefined
}

/** 读一张插画，给存成文件的课当封面。名字不合规或文件不在就返回 undefined。 */
export async function uiArtDataUrl(name: string, dirs: readonly string[] = DIRS): Promise<string | undefined> {
  const data = await readArt(name, dirs)
  return data && `data:image/webp;base64,${data.toString('base64')}`
}

export function createArtHandler(dirs: readonly string[] = DIRS): ReturnType<typeof guarded> {
  return guarded(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const name = url.pathname.slice(ART_PREFIX.length).replace(/^\//, '')
    if ((req.method ?? 'GET') !== 'GET') {
      res.statusCode = 404
      res.end()
      return
    }
    if (name === '') {
      // 退路：`<img>` 带不上登录态时（桌面版转发），界面用接口拿 data URL 再换回去。
      const data = await uiArtDataUrl(url.searchParams.get('name') ?? '', dirs)
      res.statusCode = data ? 200 : 404
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'private, max-age=31536000, immutable')
      res.end(JSON.stringify(data ? { ok: true, data } : { ok: false, error: { code: 'not-found' } }))
      return
    }
    const data = await readArt(name, dirs)
    if (!data) {
      res.statusCode = 404
      res.end()
      return
    }
    res.statusCode = 200
    res.setHeader('content-type', 'image/webp')
    res.setHeader('cache-control', 'private, max-age=31536000, immutable')
    res.end(data)
  })
}

export const registerArtHttp = (server: WebServerLike): (() => void) =>
  server.register({ kind: 'prefix', path: ART_PREFIX, auth: 'required', handler: createArtHandler() })
