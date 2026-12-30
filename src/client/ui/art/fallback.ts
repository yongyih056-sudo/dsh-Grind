/**
 * 界面插画平时直接走宿主路由的地址（`/diagnostic-tutor/art/<name>.webp`，见 `src/host/art.ts`）。
 * 万一 `<img>` 带不上登录态（比如桌面版经特权协议转发请求），这里接住加载失败，
 * 改走接口拿 data URL 再换回去，画一样能出来。
 */
const cache = new Map<string, string>()
const pending = new Map<string, Promise<string | undefined>>()

function fetchDataUrl(name: string): Promise<string | undefined> {
  const known = cache.get(name)
  if (known) return Promise.resolve(known)
  let job = pending.get(name)
  if (!job) {
    job = fetch(`/diagnostic-tutor/art?name=${encodeURIComponent(name)}`, { headers: { accept: 'application/json' } })
      .then(async (reply) => (reply.ok ? ((await reply.json()) as { data?: string }) : undefined))
      .then((body) => {
        if (typeof body?.data !== 'string' || !body.data.startsWith('data:image/webp;base64,')) return undefined
        cache.set(name, body.data)
        return body.data
      })
      .catch(() => undefined)
      .finally(() => pending.delete(name))
    pending.set(name, job)
  }
  return job
}

function recover(target: EventTarget | null): void {
  if (target === null || typeof target !== 'object') return
  const el = target as { getAttribute?: (name: string) => string | null; setAttribute?: (name: string, value: string) => void }
  const attr = el instanceof HTMLImageElement ? 'src' : el instanceof SVGImageElement ? 'href' : undefined
  if (!attr || !el.getAttribute || !el.setAttribute) return
  const match = /\/diagnostic-tutor\/art\/([\w-]+\.webp)$/.exec(el.getAttribute(attr) ?? '')
  if (!match) return
  void fetchDataUrl(match[1]!).then((data) => {
    if (data) el.setAttribute!(attr, data)
  })
}

if (typeof window !== 'undefined') {
  // 图片加载失败不冒泡，得在捕获阶段接
  window.addEventListener('error', (event) => recover(event.target), true)
}
