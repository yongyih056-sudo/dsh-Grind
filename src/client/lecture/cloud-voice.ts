/**
 * DeepSeek 的声音：宿主端合成，这里只管播放。学习者自己选了才会用。
 * 下一句提前要好，中间不停顿；哪一句没拿到，就换电脑自带的声音接着讲，不让课停下来。
 * 只换那一句，后面的接着试。没有账号、余额不够的，再试也没用，才一直换下去。
 */
import type { CloudVoice } from '../../model/lecture/timing.js'
import type { SpeakOptions, Voice } from './voice.js'

const BASE = '/diagnostic-tutor/voice'
/** 一句话等这么久还没合成好，就先用别的声音。 */
const WAIT_MS = 12_000
/** 上一句刚断过，这一句就不等那么久。 */
const WAIT_AGAIN_MS = 4_000
/** 连着断了两句、三句……，先歇这么久再试，免得每一句前面都停一下。 */
const RESTS_MS = [15_000, 60_000]
const KEEP = 24
export type CloudProblem = 'no-account' | 'no-balance' | 'busy' | 'offline' | 'failed'
/** 这几种过一会儿可能就好了，说一声就够。 */
export const PASSING = ['busy', 'offline', 'failed'] as const satisfies readonly CloudProblem[]

export async function cloudReady(): Promise<boolean> {
  try { return ((await (await fetch(`${BASE}/state`)).json()) as { ready?: boolean }).ready === true } catch { return false }
}

async function clip(text: string, voice: CloudVoice): Promise<string> {
  const reply = await fetch(`${BASE}/speak`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, voice }) })
  if (!reply.ok) throw new Error(((await reply.json().catch(() => ({}))) as { error?: { code?: string } }).error?.code ?? 'failed')
  return URL.createObjectURL(await reply.blob())
}

export function cloudVoice(id: CloudVoice, backup: Voice | undefined, onTrouble: (problem: CloudProblem) => void): Voice {
  const clips = new Map<string, Promise<string>>()
  let broken = false
  let missed = 0
  let restUntil = 0
  let activeStop: (() => void) | undefined
  const off = (): boolean => broken || Date.now() < restUntil
  const load = (text: string): Promise<string> => {
    const known = clips.get(text)
    if (known) return known
    const next = clip(text, id)
    clips.set(text, next)
    // 没拿到的不留着，下次再要
    next.catch(() => clips.delete(text))
    for (const [old, url] of clips) {
      if (clips.size <= KEEP) break
      clips.delete(old)
      void url.then((href) => URL.revokeObjectURL(href), () => undefined)
    }
    return next
  }
  return {
    silent: false,
    prepare: (texts) => { if (!off()) for (const text of texts) load(text).catch(() => undefined) },
    dispose() {
      broken = true
      activeStop?.()
      activeStop = undefined
      for (const url of clips.values()) void url.then((href) => URL.revokeObjectURL(href), () => undefined)
      clips.clear()
    },
    speak(text, options) {
      const instead = (): (() => void) => { if (backup) return backup.speak(text, options); options.onFail(); return () => {} }
      if (off()) return instead()
      let stop = (): void => {}
      let live = true
      /** 这一句已经换了别的声音，迟到的就不放了，免得两个声音叠在一起。 */
      let given = false
      const giveUp = (problem: string): void => {
        if (!live || given) return
        given = true
        clearTimeout(late)
        stop()
        activeStop = undefined
        const known = (['no-account', 'no-balance', 'busy', 'offline'] as const).find((one) => one === problem) ?? 'failed'
        broken = known === 'no-account' || known === 'no-balance'
        missed += 1
        if (missed > 1) restUntil = Date.now() + RESTS_MS[Math.min(missed - 2, RESTS_MS.length - 1)]!
        // 连着断的只说一次
        if (broken || missed === 1) onTrouble(known)
        stop = instead()
      }
      const late = setTimeout(() => giveUp('busy'), missed > 0 ? WAIT_AGAIN_MS : WAIT_MS)
      load(text).then((url) => { if (live && !given) { stop = play(url, text, options, () => { clearTimeout(late); missed = 0 }, () => giveUp('failed')); activeStop = stop } }, (error: Error) => giveUp(error.message))
      return () => { live = false; clearTimeout(late); stop(); if (activeStop === stop) activeStop = undefined }
    },
  }
}

function play(url: string, text: string, { rate, from = 0, onStart, onProgress, onEnd }: SpeakOptions, heard: () => void, fail: () => void): () => void {
  const audio = new Audio(url)
  let live = true
  let frame = 0
  audio.playbackRate = rate
  if (from > 0) audio.onloadedmetadata = () => { if (Number.isFinite(audio.duration)) audio.currentTime = (from / text.length) * audio.duration }
  // 没有逐字的位置，就按放到几成来估
  const follow = (): void => {
    if (!live) return
    if (audio.duration > 0 && Number.isFinite(audio.duration)) onProgress(Math.floor((audio.currentTime / audio.duration) * text.length))
    frame = requestAnimationFrame(follow)
  }
  const over = (then: () => void) => () => { if (live) { live = false; cancelAnimationFrame(frame); then() } }
  audio.onplaying = () => { if (live) { heard(); onStart(); follow() } }
  audio.onended = over(onEnd)
  audio.onerror = over(fail)
  audio.play().catch(over(fail))
  return () => { live = false; cancelAnimationFrame(frame); audio.pause() }
}
