/** 还留在 DSH 左栏里的旧主题（收起来的），点开以后宿主对话页左上角的「回到白板」。只在学习对话里出现，别的对话不受影响。 */
import type { ReactNode } from 'react'
import { useEffect } from 'react'

import { loadTopic, useStudy } from '../study/state.js'
import { useStudyText } from '../study/text.js'
import { Icon } from '../ui/icons.js'
import { UI_STYLES } from '../ui/styles.js'
import { useCurrentSessionId } from './index.js'
import { Style } from '../ui/style.js'

export function ReturnButton({ uiSession, onReturn }: { readonly uiSession: unknown; readonly onReturn: (sessionId: string) => void }): ReactNode {
  const copy = useStudyText()
  const sessionId = useCurrentSessionId(uiSession)
  const topic = useStudy().topics[sessionId ?? '']
  useEffect(() => { if (sessionId && topic === undefined) void loadTopic(sessionId) }, [sessionId, topic])
  if (!sessionId || !topic || topic.deletedAt) return null
  return (
    <div className="dt2-return" data-dt2-root="return">
      <Style css={UI_STYLES} />
      <button type="button" className="dt2-btn" data-dt2-action="return-board" title={copy.returnToBoardHint} onClick={() => onReturn(sessionId)}><Icon name="back" size={16} />{copy.returnToBoard}</button>
    </div>
  )
}
