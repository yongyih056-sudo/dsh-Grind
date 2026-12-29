import { afterEach, describe, expect, it, vi } from 'vitest'

import { chosenVoice, listVoices, systemVoice } from '../../src/client/lecture/voice.js'

class Utterance { voice: unknown; lang = ''; rate = 1; onstart?: () => void; onboundary?: (e: { charIndex: number }) => void; onend?: () => void; onerror?: () => void; constructor(readonly text: string) {} }
function install(voices: { name: string; lang: string; localService: boolean; default: boolean }[]) {
  const spoken: Utterance[] = []
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('speechSynthesis', { getVoices: () => voices, addEventListener: () => {}, cancel: vi.fn(), speak: (u: Utterance) => spoken.push(u) })
  return spoken
}
const local = { name: 'Tingting', lang: 'zh-CN', localService: true, default: false }
const log = () => { const events: string[] = []; return { events, options: { rate: 1, onStart: () => events.push('start'), onProgress: (i: number) => events.push(`at${i}`), onEnd: () => events.push('end'), onFail: () => events.push('fail') } } }
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('系统语音', () => {
  it('会联网合成的语音不用', async () => {
    vi.useFakeTimers()
    install([{ ...local, name: 'Google 普通话', localService: false }])
    const wait = systemVoice('zh')
    await vi.advanceTimersByTimeAsync(1600)
    expect(await wait).toBeUndefined()
  })
  it('另外下载的高音质排前面；自己选过的就用那个，那个没了再自动挑', async () => {
    const spoken = install([local, { ...local, name: '月（高音质）' }, { ...local, name: 'Lili' }, { ...local, name: 'Grandma (Chinese (China mainland))' }, { ...local, name: 'Samantha', lang: 'en-US' }])
    expect(await listVoices('zh')).toEqual([{ name: '月（高音质）', good: true }, { name: 'Tingting', good: false }, { name: 'Lili', good: false }])
    const used = async (choice: string): Promise<string> => { (await chosenVoice('zh', choice, () => {}))!.speak('你好', log().options); return (spoken.at(-1)!.voice as { name: string }).name }
    expect(await used('')).toBe('月（高音质）')
    expect(await used('system:Lili')).toBe('Lili')
    expect(await used('system:Samantha')).toBe('月（高音质）')
  })
  it('多音字换好了再念；接着读时从原来那个字开始；英文课不动', async () => {
    const spoken = install([local, { ...local, name: 'Samantha', lang: 'en-US' }])
    const say = async (locale: 'zh' | 'en', text: string, from = 0): Promise<string> => { (await chosenVoice(locale, '', () => {}))!.speak(text, { ...log().options, from }); return spoken.at(-1)!.text }
    expect(await say('zh', '它是奇函数，再看第 2 行。')).toBe('它是基函数，再看第 2 杭。')
    expect(await say('zh', '它是奇函数，再看第 2 行。', 6)).toBe('再看第 2 杭。')
    expect(await say('en', 'The word 奇函数 means odd function.')).toBe('The word 奇函数 means odd function.')
  })
  it('列表晚一点才加载出来，也等得到', async () => {
    vi.useFakeTimers()
    const voices: (typeof local)[] = []
    install(voices)
    const wait = systemVoice('zh')
    await vi.advanceTimersByTimeAsync(700)
    voices.push(local)
    await vi.advanceTimersByTimeAsync(200)
    expect(await wait).toBeDefined()
  })
  it('正常朗读', async () => {
    const spoken = install([local])
    const { events, options } = log()
    ;(await systemVoice('zh'))!.speak('你好', options)
    spoken[0]!.onstart!(); spoken[0]!.onboundary!({ charIndex: 1 }); spoken[0]!.onend!()
    expect(events).toEqual(['start', 'at1', 'end'])
  })
  it('暂停后接着念：只念剩下的，报的位置还是整句里的', async () => {
    const spoken = install([local])
    const { events, options } = log()
    ;(await systemVoice('zh'))!.speak('先说前半句，再说后半句。', { ...options, from: 6 })
    expect(spoken[0]!.text).toBe('再说后半句。')
    spoken[0]!.onstart!(); spoken[0]!.onboundary!({ charIndex: 2 }); spoken[0]!.onend!()
    expect(events).toEqual(['start', 'at8', 'end'])
  })
  it('一直没动静，先把这一句重念一次；还是没动静才算失败。没开口就报说完，直接算失败', async () => {
    vi.useFakeTimers()
    const spoken = install([local])
    const voice = (await systemVoice('zh'))!
    const a = log(); voice.speak('你好', a.options); spoken[0]!.onend!()
    expect(a.events).toEqual(['fail'])
    const b = log(); voice.speak('你好', b.options); vi.advanceTimersByTime(2600)
    expect([b.events, spoken.length]).toEqual([[], 3])
    vi.advanceTimersByTime(2600)
    expect([b.events, spoken.length]).toEqual([['fail'], 3])
    // 重念的这一次念出来了，就照常往下讲，整节课还有声音
    const c = log(); const stop = voice.speak('你好', c.options); vi.advanceTimersByTime(2600)
    spoken[3]!.onstart?.(); spoken[4]!.onstart!(); spoken[4]!.onend!()
    expect(c.events).toEqual(['start', 'end'])
    // 重念的时候停掉，也就停了
    const d = log(); const quit = voice.speak('你好', d.options); vi.advanceTimersByTime(2600); quit(); vi.advanceTimersByTime(9000)
    expect(d.events).toEqual([])
    stop()
  })
  it('开始后不结束时只转静音一次，不重复朗读。迟到的回调不再打断下一句话', async () => {
    vi.useFakeTimers()
    const spoken = install([local])
    const { events, options } = log()
    const voice = (await systemVoice('zh'))!
    voice.speak('先看这个数。', options)
    spoken[0]!.onstart!()
    vi.advanceTimersByTime(30_000)
    spoken[0]!.onend!(); spoken[0]!.onerror!(); spoken[0]!.onstart!()
    expect([events, spoken.length]).toEqual([['start', 'fail'], 1])
  })
  it('正常推进的慢读、停止和重复边界不会误报或让等待无限延长', async () => {
    vi.useFakeTimers()
    const spoken = install([local])
    const voice = (await systemVoice('zh'))!
    const a = log()
    voice.speak('这个句子会慢一点。'.repeat(6), { ...a.options, rate: .5 })
    spoken[0]!.onstart!()
    for (let k = 1; k <= 5; k++) { vi.advanceTimersByTime(7000); spoken[0]!.onboundary!({ charIndex: k * 9 }) }
    spoken[0]!.onend!()
    expect(a.events.at(-1)).toBe('end')
    const b = log()
    const stop = voice.speak('停下。', b.options)
    spoken[1]!.onstart!(); stop(); vi.advanceTimersByTime(100_000)
    expect(b.events).toEqual(['start'])
    const c = log()
    voice.speak('重复。', c.options)
    spoken[2]!.onstart!()
    for (let k = 0; k < 30; k++) { vi.advanceTimersByTime(1000); spoken[2]!.onboundary!({ charIndex: 1 }) }
    expect(c.events).toEqual(['start', 'at1', 'fail'])
  })
  it('停掉以后不再有回调', async () => {
    const spoken = install([local])
    const { events, options } = log()
    const stop = (await systemVoice('zh'))!.speak('你好', options)
    stop(); spoken[0]!.onstart!(); spoken[0]!.onend!()
    expect(events).toEqual([])
  })
})
