/** 界面插画的宿主路由：按名字给原图，名字不合规一律 404；存成文件的课要封面时读成 data URL。 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { describe, expect, it } from 'vitest'

import { ART_PREFIX, createArtHandler, uiArtDataUrl } from '../src/host/art.js'

const ART = resolve(import.meta.dirname, '../src/client/ui/art')
const bytes = (name: string): Buffer => readFileSync(join(ART, name))

const call = async (path: string, peer: unknown = {}): Promise<{ statusCode: number; headers: Record<string, string>; body: Buffer }> => {
  const out = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: Buffer.alloc(0) as Buffer,
    setHeader(name: string, value: string) { this.headers[name] = value },
    end(data?: Buffer | string) { if (data !== undefined) this.body = Buffer.isBuffer(data) ? data : Buffer.from(data) },
  }
  const req = Object.assign(Readable.from([]), { method: 'GET', url: `${ART_PREFIX}${path}` })
  await createArtHandler([ART])(req as never, out as never, (peer === null ? undefined : peer) as never)
  return out
}

describe('宿主插画路由', () => {
  it('给原图和长期缓存头', async () => {
    const res = await call('/math.webp')
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('image/webp')
    expect(res.headers['cache-control']).toBe('private, max-age=31536000, immutable')
    expect(res.body.equals(bytes('math.webp'))).toBe(true)
  })

  it('没登录不给；名字不合规、文件不在都是 404', async () => {
    expect((await call('/math.webp', null)).statusCode).toBe(401)
    for (const bad of ['/../package.json', '/math.png', '/sub/math.webp', '/math.webp/', '/nope.webp', '/']) {
      expect((await call(bad)).statusCode, bad).toBe(404)
    }
  })

  it('接口退路：按名字给 data URL，找不到 404', async () => {
    const ok = await call('/?name=math.webp')
    expect(ok.statusCode).toBe(200)
    expect(ok.headers['content-type']).toContain('application/json')
    const body = JSON.parse(ok.body.toString()) as { ok: boolean; data: string }
    expect(body.ok).toBe(true)
    expect(body.data).toBe(`data:image/webp;base64,${bytes('math.webp').toString('base64')}`)
    expect((await call('/?name=nope.webp')).statusCode).toBe(404)
    expect((await call('/?name=../package.json')).statusCode).toBe(404)
  })

  it('存成文件的课要封面：读成 data URL，和原图一样', async () => {
    const url = await uiArtDataUrl('math.webp', [ART])
    expect(url).toBe(`data:image/webp;base64,${bytes('math.webp').toString('base64')}`)
    expect(await uiArtDataUrl('nope.webp', [ART])).toBeUndefined()
    expect(await uiArtDataUrl('../package.json', [ART])).toBeUndefined()
  })

  it('默认目录在源码里能找到构建产物里的插画（lib/art）', async () => {
    const url = await uiArtDataUrl('math.webp')
    expect(url).toBe(`data:image/webp;base64,${bytes('math.webp').toString('base64')}`)
  })
})
