/**
 * 朗读。默认只用电脑自带的语音（`localService`）：有些浏览器语音会把文字发到外面合成，这里一律不用。
 * 学习者自己选了 DeepSeek 的声音时，才交给 `cloud-voice.ts`。
 * 没有可用语音时换成「无声」：按估算时间走字幕，板书照常写。
 */
import { asRead } from '../../model/lecture/readings.js'
import { speechMs } from '../../model/lecture/timing.js'
import { CLOUD_VOICES } from '../../model/lecture/timing.js'
import type { Locale } from '../../model/lecture/types.js'
import { cloudVoice } from './cloud-voice.js'
import type { CloudProblem, HostVoice } from './cloud-voice.js'

export interface SpeakOptions {
  readonly rate: number
  /** 从第几个字符接着读。暂停以后再播、讲到一半换语速，都不从句首重来。 */
  readonly from?: number
  readonly onStart: () => void
  /** 读到这一句的第几个字符。不是每种语音都会报。 */
  readonly onProgress: (index: number) => void
  readonly onEnd: () => void
  readonly onFail: () => void
}
export interface Voice {
  readonly silent: boolean
  /** 开始读一句，返回停止函数。停止之后不再回调。 */
  speak(text: string, options: SpeakOptions): () => void
  /** 马上要读的几句，先备着。 */
  prepare?(texts: readonly string[]): void
}

export const silentVoice: Voice = {
  silent: true,
  speak(text, { rate, from = 0, onStart, onEnd }) {
    const start = setTimeout(onStart, 0)
    const end = setTimeout(onEnd, speechMs(text.slice(from), rate))
    return () => { clearTimeout(start); clearTimeout(end) }
  },
}

/** 语音列表是异步加载的，第一次用可能要好几秒，所以打开白板时就先要一次。列表有变化时调用 `onChange`。 */
export function warmVoices(onChange: () => void): () => void {
  const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined
  if (!synth) return () => {}
  synth.getVoices()
  synth.addEventListener('voiceschanged', onChange)
  return () => synth.removeEventListener('voiceschanged', onChange)
}

/** 最多再等 1.5 秒。有的浏览器不发 voiceschanged，所以隔一会儿自己看一眼。 */
async function localVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const read = (): SpeechSynthesisVoice[] => synth.getVoices().filter((voice) => voice.localService)
  for (let waited = 0; waited < 1500 && read().length === 0; waited += 100) await new Promise((done) => { setTimeout(done, 100) })
  return read()
}

/** macOS 会列出一批搞怪音色，排在后面，别选中它们。 */
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|fred|junior|kathy|ralph/i

/** 苹果另外下载的「优化音质」「高音质」版本，比自带的自然得多。 */
const GOOD = /premium|enhanced|优化|高音质|增强|高品質|增強/i
const langOf = ({ lang }: Pick<SpeechSynthesisVoice, 'lang'>): string => lang.replace('_', '-').toLowerCase()

export function pickVoice<T extends Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'default'>>(voices: readonly T[], locale: Locale): T | undefined {
  const score = (voice: T): number => {
    const code = langOf(voice)
    if (!code.startsWith(locale)) return -1
    const region = locale === 'zh' ? /^zh-(cn|hans)/.test(code) : code === 'en-us'
    return (region ? 8 : 0) + (GOOD.test(voice.name) ? 4 : 0) + (NOVELTY.test(voice.name) ? 0 : 2) + (voice.default ? 1 : 0)
  }
  return [...voices].sort((a, b) => score(b) - score(a)).find((voice) => score(voice) >= 0)
}

/** 能挑的声音：说这种语言的，搞怪的不列。音质好的在前。 */
export async function listVoices(locale: Locale): Promise<{ name: string; good: boolean }[]> {
  const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined
  if (!synth) return []
  const names = (await localVoices(synth)).filter((voice) => langOf(voice).startsWith(locale) && !NOVELTY.test(voice.name)).map(({ name }) => ({ name, good: GOOD.test(name) }))
  return [...new Map(names.map((voice) => [voice.name, voice])).values()].sort((a, b) => Number(b.good) - Number(a.good))
}

/** 学习者选的声音。选的是另一种语言的、或者已经不在了，就自动挑一个。 */
export async function chosenVoice(locale: Locale, choice: string, onTrouble: (problem: CloudProblem) => void): Promise<Voice | undefined> {
  const own = await systemVoice(locale, choice.startsWith('system:') ? choice.slice(7) : undefined)
  const cloud = CLOUD_VOICES.find((id) => choice === `deepseek:${id}`)
  const bridged = /^edge:./.test(choice)
  const voice = cloud ? cloudVoice(cloud, own, onTrouble) : bridged ? cloudVoice(choice as HostVoice, own, onTrouble) : own
  return voice && locale === 'zh' ? wellRead(voice) : voice
}

/** 多音字先换好再念，哪种声音都一样。长短不变，从第几个字接着读、读到哪了都不受影响。 */
const wellRead = (voice: Voice): Voice => ({
  silent: voice.silent,
  speak: (text, options) => voice.speak(asRead(text), options),
  ...(voice.prepare ? { prepare: (texts) => voice.prepare!(texts.map(asRead)) } : {}),
})

export async function systemVoice(locale: Locale, name?: string): Promise<Voice | undefined> {
  const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return undefined
  const voices = await localVoices(synth)
  const chosen = voices.find((voice) => voice.name === name && langOf(voice).startsWith(locale)) ?? pickVoice(voices, locale)
  if (!chosen) return undefined
  return {
    silent: false,
    speak(whole, { rate, from = 0, onStart, onProgress, onEnd, onFail }) {
      const text = whole.slice(from)
      let stop = (): void => {}
      const attempt = (again: boolean): void => {
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.voice = chosen
        utterance.lang = chosen.lang
        utterance.rate = rate
        let live = true
        let started = false
        let heard = -1
        let stuck: ReturnType<typeof setTimeout>
        const settle = (run: () => void) => () => { if (live) { live = false; clearTimeout(stuck); run() } }
        // 未开口只重试一次。已经开口的句子不重播，卡住就让播放器换到无声。
        stuck = setTimeout(settle(() => { if (again) attempt(false); else onFail() }), 2500)
        const watchEnd = (): void => {
          clearTimeout(stuck)
          const remaining = text.slice(Math.max(0, heard))
          const limit = Math.max(8_000, 3000 + 3 * speechMs(remaining, rate))
          stuck = setTimeout(settle(() => { synth.cancel(); onFail() }), limit)
        }
        utterance.onstart = () => {
          if (!live || started) return
          started = true
          watchEnd()
          onStart()
        }
        utterance.onboundary = ({ charIndex }) => {
          if (!live || !started || !Number.isInteger(charIndex) || charIndex <= heard || charIndex > text.length) return
          heard = charIndex
          watchEnd()
          onProgress(from + heard)
        }
        // 有的环境不让出声，却照样马上报「说完了」；没开过口就不算说完
        utterance.onend = settle(() => { if (started) onEnd(); else onFail() })
        utterance.onerror = settle(onFail)
        stop = settle(() => synth.cancel())
        synth.cancel()
        synth.speak(utterance)
      }
      attempt(true)
      return () => { stop() }
    },
  }
}
