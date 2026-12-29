/** 试听课的两个样子：整页的一堂课，和主页上自己会动的小窗。 */
import type { ReactNode } from 'react'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'

import { useClock } from '../lecture/clock.js'
import { LecturePlayer } from '../lecture/player.js'
import { BOARD_STYLES } from '../lecture/styles.js'
import { Board } from '../lecture/views/board.js'
import { Stage } from '../lecture/views/stage.js'
import { STYLES } from '../styles.js'
import { useLocale } from '../text.js'
import { Line } from '../ui/words.js'
import { Backdrop } from '../ui/glass.js'
import { Icon } from '../ui/icons.js'
import { TutorFace } from '../ui/tutor.js'
import { HAND_STEP, sampleApi, samplePreview } from './sample.js'
import { Trail } from './bar.js'
import { closeSample, openSample, useStudy } from './state.js'
import { STUDY_STYLES } from './styles.js'
import { useStudyText } from './text.js'
import { Style } from '../ui/style.js'

export function SampleLesson(): ReactNode {
  const copy = useStudyText()
  const locale = useLocale()
  const api = useMemo(() => sampleApi(locale), [locale])
  const from = useStudy().sampleFrom
  return (
    <div className="dt2-shell" data-dt2-root="sample">
      <Backdrop /><Style css={STYLES + BOARD_STYLES + STUDY_STYLES} />
      <header className="dt2-bar" data-window-drag="">
        <Trail levels={[{ at: 'leave-sample', label: from === 'home' ? copy.home : copy.sampleFrom, go: closeSample }]} title={copy.sampleName} />
      </header>
      <div className="dt2-cols">
        <section className="dt2-board-col"><div className="dt2-wb-root"><Stage key={locale} api={api} sample={{ handStep: HAND_STEP, from }} onHome={closeSample} /></div></section>
      </div>
    </div>
  )
}

/** 放三遍就停在画完的样子，不一直动。 */
const LOOPS = 3
const REST_MS = 2600

function Peek({ round, onEnd }: { readonly round: number; readonly onEnd: () => void }): ReactNode {
  const locale = useLocale()
  const player = useMemo(() => {
    const made = new LecturePlayer()
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const segments = samplePreview(locale)
    // 不想看动画的人，直接看到画完的样子
    made.load(segments, still ? { segmentId: segments[0]!.id, step: segments[0]!.steps.length - 1 } : undefined)
    if (!still) made.play()
    return made
  }, [locale])
  useEffect(() => () => player.dispose(), [player])
  const view = useSyncExternalStore(player.subscribe, player.getView, player.getView)
  useClock(player, view.phase === 'playing')
  const over = view.phase === 'done'
  useEffect(() => {
    if (!over || round >= LOOPS) return undefined
    const timer = setTimeout(onEnd, REST_MS)
    return () => clearTimeout(timer)
  }, [over, onEnd, round])
  return (
    <div className="dt2-peek" aria-hidden="true" onClick={openSample}>
      <div className="dt2-wb-root"><Board player={player} view={view} plain onReply={async () => {}} /></div>
      <p className="dt2-peek-say"><TutorFace mood={over ? 'calm' : 'talk'} size={24} /><span><Line text={view.caption} /></span></p>
    </div>
  )
}

/** 第一次来时摆在主页上：左边真的在讲，右边一个按钮。`quiet`：主题已经写好了，蓝色按钮让给「开始」。 */
export function SampleCard({ quiet }: { readonly quiet: boolean }): ReactNode {
  const copy = useStudyText()
  const [round, setRound] = useState(1)
  const next = useMemo(() => () => setRound((n) => n + 1), [])
  return (
    <section className="dt2-sample">
      <Peek key={round} round={round} onEnd={next} />
      <div className="dt2-sample-body">
        <h2 className="dt2-sample-title">{copy.sampleTitle}</h2>
        <p className="dt2-muted">{copy.sampleHint}</p>
        <button type="button" className={quiet ? 'dt2-btn dt2-btn-lg' : 'dt2-btn dt2-btn-accent dt2-btn-lg'} data-dt2-action="sample" onClick={openSample}><Icon name="play" />{copy.samplePlay}</button>
      </div>
    </section>
  )
}
