// @vitest-environment jsdom
/** 插画地址加载失败时退到接口拿 data URL，再换回 <img>/<image> 上。 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import '../src/client/ui/art/fallback.js'

const DATA = 'data:image/webp;base64,AAAA'

const settle = async (): Promise<void> => { await new Promise((resolve) => setTimeout(resolve, 0)) }

describe('插画退路', () => {
  afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })

  it('img 加载失败：按名字问接口，换成 data URL', async () => {
    const asked = vi.fn(async () => new Response(JSON.stringify({ ok: true, data: DATA }), { status: 200 }))
    vi.stubGlobal('fetch', asked)
    const img = document.createElement('img')
    img.setAttribute('src', '/diagnostic-tutor/art/math.webp')
    document.body.appendChild(img)
    img.dispatchEvent(new Event('error'))
    await settle()
    expect(asked).toHaveBeenCalledWith('/diagnostic-tutor/art?name=math.webp', expect.anything())
    expect(img.getAttribute('src')).toBe(DATA)
  })

  it('别的地址加载失败不碰；接口也没有就不改', async () => {
    const asked = vi.fn(async () => new Response(JSON.stringify({ ok: false }), { status: 404 }))
    vi.stubGlobal('fetch', asked)
    const other = document.createElement('img')
    other.setAttribute('src', '/diagnostic-tutor/lecture/other.png')
    const gone = document.createElement('img')
    gone.setAttribute('src', '/diagnostic-tutor/art/nope.webp')
    document.body.append(other, gone)
    other.dispatchEvent(new Event('error'))
    gone.dispatchEvent(new Event('error'))
    await settle()
    expect(asked).toHaveBeenCalledTimes(1)
    expect(other.getAttribute('src')).toBe('/diagnostic-tutor/lecture/other.png')
    expect(gone.getAttribute('src')).toBe('/diagnostic-tutor/art/nope.webp')
  })

  it('同一个名字同时失败两次只问一次接口', async () => {
    const asked = vi.fn(async () => new Response(JSON.stringify({ ok: true, data: DATA }), { status: 200 }))
    vi.stubGlobal('fetch', asked)
    const a = document.createElement('img')
    const b = document.createElement('img')
    for (const img of [a, b]) {
      img.setAttribute('src', '/diagnostic-tutor/art/tutor-calm.webp')
      document.body.appendChild(img)
      img.dispatchEvent(new Event('error'))
    }
    await settle()
    expect(asked).toHaveBeenCalledTimes(1)
    expect(a.getAttribute('src')).toBe(DATA)
    expect(b.getAttribute('src')).toBe(DATA)
  })
})
