/**
 * 液态玻璃的边：靠边一圈把后面的画往里折，像一块厚玻璃。
 *
 * 做法是给每片玻璃按它自己的大小画一张「往哪偏、偏多少」的图，交给浏览器的滤镜。只有 Chromium（DSH 桌面版就是）认这种滤镜，
 * 别的浏览器照样是磨砂的，只是边上不折。大小没变不重画；一样大的共用一张。
 */
const NS = 'http://www.w3.org/2000/svg'
/** 折弯的那一圈有多宽、最多偏多少（像素）。 */
const EDGE = 36
const BEND = 110
/** 图缩小着画，放大以后看不出来，算得快。 */
const COARSE = 2

const able = (): boolean => /Chrome\//.test(navigator.userAgent) && typeof ResizeObserver === 'function' && CSS.supports('backdrop-filter', 'url(#a) blur(1px)')

/** 圆角方块里一个点：离边多远，最近的边朝哪。 */
export function edgeAt(x: number, y: number, w: number, h: number, r: number): { readonly deep: number; readonly nx: number; readonly ny: number } {
  const [px, py] = [x - w / 2, y - h / 2]
  const [qx, qy] = [Math.abs(px) - (w / 2 - r), Math.abs(py) - (h / 2 - r)]
  if (qx > 0 && qy > 0) {
    const far = Math.hypot(qx, qy) || 1
    return { deep: r - far, nx: (Math.sign(px) * qx) / far, ny: (Math.sign(py) * qy) / far }
  }
  return qx > qy ? { deep: r - qx, nx: Math.sign(px), ny: 0 } : { deep: r - qy, nx: 0, ny: Math.sign(py) }
}

function drawMap(w: number, h: number, r: number): string | null {
  const canvas = document.createElement('canvas')
  const [cw, ch] = [canvas.width, canvas.height] = [Math.ceil(w / COARSE), Math.ceil(h / COARSE)]
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const image = pen.createImageData(cw, ch)
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const { deep, nx, ny } = edgeAt((x + 0.5) * COARSE, (y + 0.5) * COARSE, w, h, r)
    // 越靠边折得越狠，往里很快就平了
    const bend = Math.max(0, Math.min(1, 1 - deep / EDGE)) ** 2.4
    image.data.set([128 - nx * bend * 127, 128 - ny * bend * 127, 128, 255], (y * cw + x) * 4)
  }
  pen.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

/** 看着一页里的玻璃，大小一变就换一张图。返回收拾用的函数。 */
export function bendEdges(page: HTMLElement, sheets: string): () => void {
  if (!able()) return () => undefined
  const store = document.createElementNS(NS, 'svg')
  store.setAttribute('aria-hidden', 'true')
  Object.assign(store.style, { position: 'absolute', width: '0', height: '0' })
  page.append(store)
  const made = new Map<string, string>()
  const seen = new Set<Element>()
  const fit = (sheet: HTMLElement): void => {
    const [w, h] = [sheet.offsetWidth, sheet.offsetHeight]
    if (w < EDGE || h < EDGE) return
    const r = Math.min(Number.parseFloat(getComputedStyle(sheet).borderTopLeftRadius) || 0, w / 2, h / 2)
    const key = [w, h, Math.round(r)].join('-')
    if (!made.has(key)) {
      const map = drawMap(w, h, r)
      if (!map) return
      // 拖窗口会留下一串用过的大小
      if (made.size > 40) { made.clear(); store.replaceChildren() }
      const id = `dt2-lens-${key}`
      store.insertAdjacentHTML('beforeend', `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="${BEND}" xChannelSelector="R" yChannelSelector="G"/></filter>`)
      made.set(key, `url(#${id})`)
    }
    sheet.style.setProperty('--dt2-lens', made.get(key)!)
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const waiting = new Set<HTMLElement>()
  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) waiting.add(target as HTMLElement)
    clearTimeout(timer)
    timer = setTimeout(() => { for (const sheet of waiting) if (sheet.isConnected) fit(sheet); waiting.clear() }, 80)
  })
  const find = (): void => {
    for (const sheet of seen) if (!sheet.isConnected) { sizes.unobserve(sheet); seen.delete(sheet) }
    for (const sheet of page.querySelectorAll(sheets)) if (!seen.has(sheet)) { seen.add(sheet); sizes.observe(sheet) }
  }
  find()
  const added = new MutationObserver(find)
  added.observe(page, { childList: true, subtree: true })
  return () => {
    added.disconnect(); sizes.disconnect(); clearTimeout(timer)
    for (const sheet of seen) (sheet as HTMLElement).style.removeProperty('--dt2-lens')
    store.remove()
  }
}
