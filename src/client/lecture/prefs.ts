/**
 * 白板的字体、字号和谁来讲：学习者自己选，记在这台机器上，所有白板一起变。
 *
 * - 默认是 Computer Modern（CMU Serif 那一款，随插件带着）配宋体，像讲义。
 * - 别的字体只列这台机器上真装着的；也能自己填一个名字。没装的字体列出来，选了也没有变化，只会让人糊涂。
 */
import { useSyncExternalStore } from 'react'

import bold from './fonts/cmu-bold.woff2'
import italic from './fonts/cmu-italic.woff2'
import regular from './fonts/cmu-regular.woff2'

export type BoardSize = 'small' | 'medium' | 'large'
export const SIZES: readonly BoardSize[] = ['small', 'medium', 'large']
/** 正文字号，板书里别的字都按它的倍数走；`figure` 是图的缩放。 */
export const SIZE_PX: Record<BoardSize, { readonly text: number; readonly figure: number }> = {
  small: { text: 14, figure: 0.84 }, medium: { text: 16, figure: 0.94 }, large: { text: 19, figure: 1.08 },
}

// `dt2-small` 只管 H₂O、x⁶ 这样的小数字，见最下面
const SONG = 'dt2-small, "Songti SC", STSong, SimSun, "Noto Serif CJK SC", serif'
const HEI = 'var(--dsw-font-family, "PingFang SC", "Microsoft YaHei", sans-serif)'
export const CMU = 'cmu'
export const SYSTEM = 'system'
/** 常见的中西文字体。西文字体后面跟着宋体或黑体，中文才不会乱。 */
const LOCAL: readonly { readonly name: string; readonly zh?: string; readonly fallback: string }[] = [
  { name: 'Kaiti SC', zh: '楷体', fallback: SONG }, { name: 'KaiTi', zh: '楷体', fallback: SONG }, { name: 'LXGW WenKai', zh: '霞鹜文楷', fallback: SONG },
  { name: 'Yuanti SC', zh: '圆体', fallback: HEI }, { name: 'Hannotate SC', zh: '手札体', fallback: HEI }, { name: 'HanziPen SC', zh: '翩翩体', fallback: HEI }, { name: 'Xingkai SC', zh: '行楷', fallback: SONG },
  { name: 'CMU Serif', fallback: SONG }, { name: 'Latin Modern Roman', fallback: SONG }, { name: 'Times New Roman', fallback: SONG }, { name: 'Georgia', fallback: SONG }, { name: 'Palatino', fallback: SONG }, { name: 'STIX Two Text', fallback: SONG },
  { name: 'Avenir Next', fallback: HEI }, { name: 'Helvetica Neue', fallback: HEI }, { name: 'Bradley Hand', fallback: HEI },
]

/** 用这款字体量出来的宽度和两种兜底字体都一样，就是没装。 */
function installed(name: string): boolean {
  if (typeof document === 'undefined') return false
  const pen = document.createElement('canvas').getContext('2d')
  if (!pen) return false
  const width = (family: string): number => { pen.font = `40px ${family}`; return pen.measureText('mmiillWWgg 0123').width }
  return ['monospace', 'serif'].some((base) => width(`"${name}", ${base}`) !== width(base))
}
let found: readonly { readonly value: string; readonly label: string }[] | undefined
/** 这台机器上能选的。查一次就够，不用每次打开都量。 */
export const localFonts = (): NonNullable<typeof found> =>
  (found ??= LOCAL.filter(({ name }) => installed(name)).map(({ name, zh }) => ({ value: name, label: zh ? `${zh} ${name}` : name })))

/** 字体名会写进样式里，只留名字里该有的字符。 */
const cleanName = (name: string): string => name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60)
export function familyOf(font: string): string {
  if (font === CMU) return `dt2-cmu, ${SONG}`
  if (font === SYSTEM) return HEI
  return `"${cleanName(font)}", ${LOCAL.find(({ name }) => name === font)?.fallback ?? SONG}`
}

/** 遇到能先猜的图：每次问、总是先试、总是直接听。 */
export type Trying = 'ask' | 'try' | 'listen'
export const TRYING: readonly Trying[] = ['ask', 'try', 'listen']
/** `voice`：空着是自动挑电脑自带的；`system:名字` 或 `deepseek:音色` 是自己选的。 */
/** `sound`：关了声音，下一节、下次打开都还是关着的。`read`：不听，自己读文字；换回来听时，出不出声还是原来的。 */
/** `effort`：举手提问用哪一档推理等级。空着是用主页「模型」里给平时回答选的，那里没选就和这门课一样。 */
export interface BoardPrefs { readonly font: string; readonly size: BoardSize; readonly voice: string; readonly trying: Trying; readonly sound: boolean; readonly read: boolean; readonly effort: string }
const KEY = 'dsh-diagnostic-tutor:board'
const DEFAULTS: BoardPrefs = { font: CMU, size: 'medium', voice: 'edge:xiaoxiao', trying: 'ask', sound: true, read: false, effort: '' }

function stored(): BoardPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<BoardPrefs>
    return {
      font: typeof saved.font === 'string' && cleanName(saved.font) ? cleanName(saved.font) : DEFAULTS.font,
      size: SIZES.find((size) => size === saved.size) ?? DEFAULTS.size,
      voice: typeof saved.voice === 'string' && /^(system|deepseek|edge|neutts|moss|qwen3):./.test(saved.voice) ? saved.voice.slice(0, 120) : DEFAULTS.voice,
      trying: TRYING.find((one) => one === saved.trying) ?? DEFAULTS.trying,
      sound: saved.sound !== false,
      read: saved.read === true,
      effort: typeof saved.effort === 'string' ? saved.effort.slice(0, 100) : DEFAULTS.effort,
    }
  } catch { return DEFAULTS }
}
let prefs: BoardPrefs | undefined
const listeners = new Set<() => void>()
const get = (): BoardPrefs => (prefs ??= stored())
export const boardPrefs = get

export function setBoardPrefs(next: Partial<BoardPrefs>): void {
  prefs = { ...get(), ...next }
  // 存不下来（比如无痕窗口）也没关系，这一次照样生效
  try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* 忽略 */ }
  for (const listener of [...listeners]) listener()
}
export const useBoardPrefs = (): BoardPrefs =>
  useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener) } }, get, () => DEFAULTS)

const face = (url: string, style: string, weight: string): string => `@font-face { font-family: dt2-cmu; src: url(${url}) format("woff2"); font-style: ${style}; font-weight: ${weight}; font-display: block; }`
/**
 * 自带的字体里没有 H₂O、x⁶ 这样的小数字；让宋体来补，每个会占满一个汉字宽，中间空一截。
 * ¹²³ 在另一段（U+B2、B3、B9），也要写上：有的 Windows 上，华文宋体的 ¹ 带着「½」里的那道斜杠，g⁻¹=N 会画成 g⁻¹⁄=N。
 */
export const SMALL = '@font-face { font-family: dt2-small; src: local("STIX Two Text Regular"), local("STIXTwoText"), local("Cambria"), local("Palatino"), local("Liberation Serif"), local("DejaVu Serif"); unicode-range: U+B2-B3, U+B9, U+2070-209C; }'
export const FONT_FACES = [face(regular, 'normal', '100 500'), face(bold, 'normal', '600 900'), face(italic, 'italic', '100 900'), SMALL].join('\n')
