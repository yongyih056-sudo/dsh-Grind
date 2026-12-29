/** 举手提问时选推理等级：这一句让导师想多深。选过的记着，下次举手还是它；上课和备课不受影响。 */
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'

import type { AskEffortReply } from '../../../model/own-model.js'
import type { LectureApi } from '../api.js'
import { setBoardPrefs, useBoardPrefs } from '../prefs.js'
import { useText } from '../text.js'

/** 举起手时问一次有哪几档：学习者可能刚在 DSH 里给这门课换了模型。问不到就不摆出来，照常提问。 */
export function useEfforts(api: LectureApi, open: boolean): AskEffortReply | undefined {
  const [found, setFound] = useState<AskEffortReply>()
  useEffect(() => {
    if (!open || !api.efforts) return undefined
    let here = true
    api.efforts().then((next) => { if (here) setFound(next) }, () => { /* 不耽误提问 */ })
    return () => { here = false }
  }, [api, open])
  return found
}

export function EffortPick({ choices, disabled }: { readonly choices: AskEffortReply | undefined; readonly disabled: boolean }): ReactNode {
  const copy = useText()
  const { effort } = useBoardPrefs()
  if (!choices || choices.efforts.length < 2) return null
  // 以前选的那一档，这个模型没有：照这门课的来，也照实显示
  const value = choices.efforts.some(({ id }) => id === effort) ? effort : ''
  return (
    <label className="dt2-wb-effort" title={copy.effortTip}>
      <span>{copy.effort}</span>
      <select className="dt2-input" data-dt2-wb-effort="" value={value} disabled={disabled} onChange={({ target }) => setBoardPrefs({ effort: target.value })}>
        <option value="">{copy.effortSame(choices.now)}</option>
        {choices.efforts.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      <small>{copy.effortTip}</small>
    </label>
  )
}
