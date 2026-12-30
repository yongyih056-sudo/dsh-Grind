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
import { steady } from './steady.js'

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
  const bridged = /^(?:edge|neutts|moss|qwen3):./.test(choice)
  const found = cloud ? cloudVoice(cloud, own, onTrouble) : bridged ? cloudVoice(choice as HostVoice, own, onTrouble) : own
  const voice = found && steady(found, () => { onTrouble('lost') })
  return voice && locale === 'zh' ? wellRead(voice) : voice
}

/** 多音字先换好再念，哪种声音都一样。长短不变，从第几个字接着读、读到哪了都不受影响。 */
const wellRead = (voice: Voice): Voice => ({
  silent: voice.silent,
  speak: (text, options) => voice.speak(asRead(text), options),
  ...(voice.prepare ? { prepare: (texts) => voice.prepare!(texts.map(asRead)) } : {}),
})

/** 等这么久还没动静，就重念一次。 */
const START_MS = 2500
/**
 * 开口了，却还没听到第一个字，最多等多久。
 * 刚打开 DSH 的头一句，Mac 自带的声音要「醒」十来秒，可它一上来就说自己开口了；等得太短，会以为它坏了。后面的句子用不着这么久。
 */
const WAKE_MS = 20_000
const AWAKE_MS = 8_000
/** 正在念的留在这里：不留着，浏览器会把它当垃圾清掉，念完了也不告诉我们，后面就一直没声音。 */
const inMouth = new Set<SpeechSynthesisUtterance>()

const pickLocal = async (synth: SpeechSynthesis, locale: Locale, name?: string): Promise<SpeechSynthesisVoice | undefined> => {
  const voices = await localVoices(synth)
  return voices.find((voice) => voice.name === name && langOf(voice).startsWith(locale)) ?? pickVoice(voices, locale)
}

let waking: SpeechSynthesisUtterance | undefined
/** 进教室时，让电脑自带的声音不出声地念一个字，先把它叫醒。等点了播放再醒，头一句要干等十来秒。 */
export async function wakeVoice(locale: Locale, choice: string): Promise<void> {
  const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined
  // 还没点过页面的，浏览器不让出声
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined' || navigator.userActivation?.hasBeenActive === false) return
  const voice = await pickLocal(synth, locale, choice.startsWith('system:') ? choice.slice(7) : undefined)
  if (!voice || waking || synth.speaking || synth.pending) return
  const word = waking = new SpeechSynthesisUtterance(locale === 'zh' ? '好' : 'OK')
  word.voice = voice
  word.lang = voice.lang
  word.volume = 0
  word.onend = word.onerror = () => { waking = undefined }
  synth.speak(word)
}

export async function systemVoice(locale: Locale, name?: string): Promise<Voice | undefined> {
  const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return undefined
  const chosen = await pickLocal(synth, locale, name)
  if (!chosen) return undefined
  /** 这个声音会不会报念到哪个字。念过一句才知道；会报的，报了第一个字才算真的出声了。 */
  let tells: boolean | undefined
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
        inMouth.add(utterance)
        let live = true
        let opened = false
        let loud = false
        let heard = -1
        /** 报过几次位置，两次之间最久隔了多久。 */
        let [beats, gap, last, since] = [0, 0, 0, 0]
        let stuck: ReturnType<typeof setTimeout>
        let idle: ReturnType<typeof setInterval> | undefined
        const settle = (run: () => void) => () => { if (live) { live = false; clearTimeout(stuck); clearInterval(idle); inMouth.delete(utterance); run() } }
        // 未开口只重试一次。已经开口的句子不重播，交给 `steady.ts` 从断的地方接着念。
        const silentSoFar = settle(() => { if (again) attempt(false); else onFail() })
        // 声音那边已经接下这一句、只是还没轮到的，多等几轮：急着重念，会听到两遍开头
        const waitTurn = (rounds: number): void => { stuck = setTimeout(() => { if (synth.speaking && rounds > 0) waitTurn(rounds - 1); else silentSoFar() }, START_MS) }
        waitTurn(tells === undefined ? WAKE_MS / START_MS : 1)
        const watchEnd = (): void => {
          clearTimeout(stuck)
          const remaining = text.slice(Math.max(0, heard))
          const longest = Math.max(8_000, 3000 + 3 * speechMs(remaining, rate))
          // 一路都在报念到哪的，忽然不报了就是断了，用不着等那么久
          const limit = beats < 3 ? longest : Math.min(longest, Math.max(5_000, 4 * gap))
          stuck = setTimeout(settle(() => { synth.cancel(); onFail() }), limit)
        }
        /** 真的听得到了。 */
        const begin = (): void => {
          if (loud) return
          loud = true
          last = Date.now()
          watchEnd()
          onStart()
        }
        const finish = (): void => { if (!loud) onStart(); onEnd() }
        const open = (): void => {
          if (!live || opened) return
          opened = true
          since = Date.now()
          clearTimeout(stuck)
          if (tells === false) begin()
          else stuck = setTimeout(settle(() => { synth.cancel(); onFail() }), tells ? AWAKE_MS : WAKE_MS)
          // 声音那边已经闲下来了，却没说念完。念得差不多了就算念完，不然就是断了
          let rests = 0
          idle = setInterval(() => {
            rests = synth.speaking === false && !synth.pending ? rests + 1 : 0
            if (rests < 2) return
            const most = heard >= 0 ? text.length - heard <= 4 : !tells && Date.now() - since >= 0.6 * speechMs(text, rate)
            settle(most ? finish : onFail)()
          }, 500)
        }
        utterance.onstart = open
        utterance.onboundary = ({ charIndex }) => {
          if (!live) return
          tells = true
          open()
          begin()
          if (!Number.isInteger(charIndex) || charIndex <= heard || charIndex > text.length) return
          heard = charIndex
          beats += 1
          gap = Math.max(gap, Date.now() - last)
          last = Date.now()
          watchEnd()
          onProgress(from + heard)
        }
        // 有的环境不让出声，却照样马上报「说完了」；没开过口就不算说完
        utterance.onend = settle(() => { if (opened) { tells ??= false; finish() } else onFail() })
        utterance.onerror = settle(onFail)
        stop = settle(() => synth.cancel())
        // 上一句自己念完的，不用再叫停：有的电脑上最后一两个字还没放完，一叫停就吞掉了
        // 正在悄悄叫醒声音的，排在它后面就行，一叫停又得从头醒
        if (!again || (!waking && (synth.speaking !== false || synth.pending))) synth.cancel()
        if (synth.paused) synth.resume()
        synth.speak(utterance)
      }
      attempt(true)
      return () => { stop() }
    },
  }
}
