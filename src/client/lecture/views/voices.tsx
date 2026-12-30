/** 选谁来讲：电脑自带的声音免费，DeepSeek 的更自然、按字数收费。选之前先试听一句。 */
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import type { Locale } from '../../../model/lecture/types.js'
import { CLOUD_VOICES } from '../../../model/lecture/timing.js'
import { Icon } from '../../ui/icons.js'
import { cloudReady } from '../cloud-voice.js'
import { setBoardPrefs, useBoardPrefs } from '../prefs.js'
import { useText } from '../text.js'
import { chosenVoice, listVoices } from '../voice.js'

const EDGE_IDS = ['xiaoxiao', 'xiaoyi', 'yunyang', 'yunxi'] as const
const NEUTTS_IDS = ['mei', 'wei', 'hao'] as const
const MOSS_IDS = ['xiaoyu', 'yuewen', 'lingyu'] as const
const QWEN3_IDS = ['vivian', 'serena', 'unclefu', 'ryan', 'aiden', 'onoanna', 'sohee', 'eric', 'dylan'] as const

/** `ownOnly`：只列电脑自带的，存成文件的课用。 */
export function VoicePick({ locale, ownOnly = false }: { readonly locale: Locale; readonly ownOnly?: boolean }): ReactNode {
  const copy = useText()
  const { voice } = useBoardPrefs()
  const [own, setOwn] = useState<readonly { readonly name: string; readonly good: boolean }[]>([])
  const [ready, setReady] = useState<boolean | null>(null)
  const [trying, setTrying] = useState(false)
  const [trouble, setTrouble] = useState<string | null>(null)
  const stop = useRef<() => void>(() => {})
  useEffect(() => {
    let live = true
    void listVoices(locale).then((list) => { if (live) setOwn(list) })
    if (!ownOnly) void cloudReady().then((is) => { if (live) setReady(is) })
    return () => { live = false; stop.current() }
  }, [locale, ownOnly])
  const cloud = voice.startsWith('deepseek:')
  const quiet = (): void => { stop.current(); stop.current = () => {}; setTrying(false) }
  const hear = async (): Promise<void> => {
    if (trying) return quiet()
    setTrouble(null)
    setTrying(true)
    const speaker = await chosenVoice(locale, voice, (problem) => setTrouble(copy.cloudTrouble[problem]))
    if (!speaker) { setTrying(false); setTrouble(copy.noVoice); return }
    stop.current = speaker.speak(copy.tryLine, { rate: 1, onStart: () => {}, onProgress: () => {}, onEnd: () => setTrying(false), onFail: () => { setTrying(false); setTrouble(copy.noVoice) } })
  }
  return (
    <div className="dt2-wb-pop-row" data-dt2-voices="">
      <span>{copy.speaker}</span>
      <div className="dt2-wb-voice">
        <select className="dt2-input" aria-label={copy.speaker} value={voice} onChange={({ target: { value } }) => { quiet(); setTrouble(null); setBoardPrefs({ voice: value }) }}>
          <optgroup label={copy.ownVoices}>
            <option value="">{copy.autoVoice}</option>
            {own.map(({ name, good }) => <option key={name} value={`system:${name}`}>{name}{good ? ` · ${copy.goodVoice}` : ''}</option>)}
          </optgroup>
          {!ownOnly && <>
            <optgroup label={copy.edgeVoices}>
              {EDGE_IDS.map((id) => <option key={id} value={`edge:${id}`}>{copy.edgeNames[id]}</option>)}
            </optgroup>
            <optgroup label={copy.neuttsVoices}>
              {NEUTTS_IDS.map((id) => <option key={id} value={`neutts:${id}`}>{copy.neuttsNames[id]}</option>)}
            </optgroup>
            <optgroup label={copy.mossVoices}>
              {MOSS_IDS.map((id) => <option key={id} value={`moss:${id}`}>{copy.mossNames[id]}</option>)}
            </optgroup>
            <optgroup label={copy.qwen3Voices}>
              {QWEN3_IDS.map((id) => <option key={id} value={`qwen3:${id}`}>{copy.qwen3Names[id]}</option>)}
            </optgroup>
            <optgroup label={ready === false ? copy.cloudLocked : copy.cloudVoices}>
              {CLOUD_VOICES.map((id) => <option key={id} value={`deepseek:${id}`} disabled={ready === false}>{copy.cloudNames[id]}</option>)}
            </optgroup>
          </>}
        </select>
        <button type="button" className="dt2-btn dt2-btn-icon" data-dt2-wb-act="try-voice" aria-pressed={trying} aria-label={trying ? copy.stopTrying : copy.tryVoice} title={trying ? copy.stopTrying : copy.tryVoice} onClick={() => { void hear() }}><Icon name={trying ? 'pause' : 'play'} size={16} /></button>
      </div>
      {trouble ? <small role="alert">{trouble}</small> : <small>{ready === false && cloud ? copy.cloudTrouble['no-account'] : cloud ? copy.cloudHint : copy.ownHint}</small>}
    </div>
  )
}
