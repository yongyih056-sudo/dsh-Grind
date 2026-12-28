/** 一个对话的白板区：一门课，或者更早主题的白板讲课、诊断白板。主面板和右侧栏共用。 */
import type { ReactNode } from 'react'
import { useEffect, useMemo } from 'react'

import { CourseBoard } from '../course/index.js'
import { httpApi } from '../lecture/api.js'
import { STYLES as LECTURE_STYLES } from '../lecture/styles.js'
import { Stage } from '../lecture/views/stage.js'
import { BoardView } from '../views/board.js'
import type { BoardViewProps } from '../views/board.js'
import { GoneBoard, RemoveHere } from './remove.js'
import { continueAs, goHome, loadTopic, openSample, showChat, shownMode, topicStarted, useStudy } from './state.js'
import { Style } from '../ui/style.js'

export interface StudyBoardProps extends BoardViewProps {
  /** 宿主推来的讲课进度信号，变了就重新读白板。 */
  readonly lectureSignal?: number | undefined
}

export function StudyBoard({ lectureSignal, ...props }: StudyBoardProps): ReactNode {
  const { sessionId } = props
  const study = useStudy()
  const topic = sessionId ? study.topics[sessionId] : null
  const api = useMemo(() => (sessionId ? httpApi(sessionId) : undefined), [sessionId])
  useEffect(() => { if (sessionId && topic === undefined) void loadTopic(sessionId) }, [sessionId, topic])

  if (topic?.deletedAt) return <GoneBoard topic={topic} />
  const mode = sessionId ? shownMode(study, sessionId) : undefined
  // 右侧栏的旁边就是对话，也没有地方放试听课
  const beside = props.variant === 'embedded' ? { onChat: showChat, onSample: openSample } : {}
  if (sessionId && mode === 'course') return <CourseBoard key={sessionId} sessionId={sessionId} signal={lectureSignal} onHome={goHome} foot={topic && props.variant === 'embedded' && <RemoveHere topic={topic} />} {...beside} />
  if (!sessionId || !api || mode !== 'teach') return <BoardView {...props} />
  return (
    <div className="dt2-wb-root" data-dt2-wb-root="" data-dt2-wb-session={sessionId}>
      <Style css={LECTURE_STYLES} />
      <Stage
        key={sessionId} api={api} signal={lectureSignal}
        prefill={topic ? { topic: topic.title, background: topic.background ?? '' } : undefined}
        onStarted={() => { void topicStarted(sessionId) }}
        onReview={() => { void continueAs(sessionId, 'review') }} onHome={goHome}
        shareKey={sessionId} starting={study.starting} startFailed={study.startError !== null}
        {...beside}
      />
    </div>
  )
}
