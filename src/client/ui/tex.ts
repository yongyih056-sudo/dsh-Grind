/** 公式排版。 */
import katex from 'katex'

let dressed = false
/**
 * 宿主自己的对话也用 KaTeX，页面上本来就带着它的样式和 Computer Modern 字体，正好和白板的字是一家。
 * 借来用，不另外带一份；万一哪个版本没带，就退回浏览器自带的 MathML。
 */
function hostDressed(): boolean {
  if (dressed || typeof document === 'undefined' || !document.body) return dressed
  const probe = document.createElement('span')
  probe.className = 'katex'
  probe.style.display = 'none'
  probe.append(Object.assign(document.createElement('span'), { className: 'katex-mathml' }))
  document.body.append(probe)
  dressed = getComputedStyle(probe.firstElementChild!).position === 'absolute'
  probe.remove()
  return dressed
}

/** 浏览器自己排 (−2, 0) 时，把负号当成减号，两边都空一格。把「−2」圈成一组就贴紧了。 */
const tight = (source: string): string => source.replace(/(?<!\\)([(,]\s*)-(\d+(?:\.\d+)?|[a-zA-Z])/g, '$1{-$2}')

/**
 * DSH 0.3 带的 KaTeX 比我们新，把这些样式名都加了 `katex-` 开头。名字对不上，上标下标就不会缩小。
 * 两个名字都写上，新旧 DSH 都认。
 */
const RENAMED = new Set(['accent', 'base', 'fix', 'hbox', 'hdashline', 'hline', 'inner', 'newline', 'overlay', 'overline', 'root', 'rule', 'sizing', 'smash', 'sout', 'stretchy', 'strut', 'tag', 'thinbox', 'underline', 'vbox'])
export const bothNames = (html: string): string => html.replace(/ class="([^"]*)"/g, (_, names: string) =>
  ` class="${names.split(' ').flatMap((name) => {
    // KaTeX 0.19 起自己就带 `katex-` 前缀；旧版 DSH 的样式只认不带前缀的名字，两个都写上。
    const bare = name.startsWith('katex-') ? name.slice('katex-'.length) : name
    return RENAMED.has(bare) ? [bare, `katex-${bare}`] : [name]
  }).join(' ')}"`)

/** 写错的公式原样显示，不会让整页出错。 */
export function tex(source: string, display = false): string {
  const styled = hostDressed()
  const html = katex.renderToString(styled ? source : tight(source), { displayMode: display, output: styled ? 'htmlAndMathml' : 'mathml', throwOnError: false, strict: 'ignore', trust: false })
  return styled ? bothNames(html) : html
}
