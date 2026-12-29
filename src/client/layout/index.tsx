/**
 * 工作区布局外壳：全仓只有这里知道方案 A（嵌入对话）和方案 B（镜像右侧栏）。
 *
 * - 方案 A（首选）：插件 `main` 面板。先到主页；进入主题后顶栏带模式开关，左边白板，右边是这门课自己的对话
 *   （`embedded-chat.tsx`）。对话可以收起。窗口窄时一次只显示一边，顶栏右边的按钮在白板和对话之间来回。
 * - 方案 B（退路）：右侧栏 tab 渲染同一块白板，对话留在宿主中栏。
 */
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import type { StudyMode, StudyTopic } from '../../model/study.js'
import { useBoardSignal } from '../goal-store.js'
import type { HostUiSessionService } from '../host-types.js'
import { StudyBar } from '../study/bar.js'
import { Home } from '../study/home.js'
import type { openableSessions, StudyWindow } from '../study/host.js'
import { RecallPage } from '../study/recall.js'
import { SampleLesson } from '../study/sample-lesson.js'
import { chatOpenIn, loadTopic, showSide, shownMode, useStudy } from '../study/state.js'
import { StudyBoard } from '../study/study-board.js'
import { STUDY_STYLES } from '../study/styles.js'
import { useStudyText } from '../study/text.js'
import { STYLES } from '../styles.js'
import { useText } from '../text.js'
import { Backdrop } from '../ui/glass.js'
import { Steady } from '../ui/steady.js'
import { TutorFace } from '../ui/tutor.js'
import { Style } from '../ui/style.js'

export { EmbeddedConversation } from './embedded-chat.js'
export const PANEL_ID = 'diagnostic-tutor-board'
export const TAB_ID = 'diagnostic-tutor-mirror'
export const BOARD_SLOT = 'dtutor.board'
export const CHAT_SLOT = 'dtutor.chat'

/** 低于这个宽度就一次只显示一边。白板讲课要画图，需要的地方大一些。 */
const NARROW_WIDTH_PX: Record<StudyMode, number> = { teach: 860, review: 820, course: 860 }

/** 订阅宿主中栏当前打开的会话 id。只给宿主对话页上的按钮用，「学习」里开着哪门课看 `StudyWindow`。 */
export function useCurrentSessionId(uiSession: unknown): string | undefined {
  const adapter = (uiSession as HostUiSessionService | undefined)?.adapter
  const subscribe = useCallback((onChange: () => void) => adapter?.current.subscribe(onChange) ?? (() => {}), [adapter])
  const key = useSyncExternalStore(
    subscribe,
    () => adapter?.current.getSnapshot().key,
    () => undefined,
  )
  return typeof key === 'string' && key.length > 0 ? key : undefined
}

function useContainerWidth(ref: { readonly current: HTMLElement | null }): number {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const update = (): void => { setWidth(el.getBoundingClientRect().width) }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return width
}

export interface MainPanelProps extends PropsRenderSlots<'dtutor.board' | 'dtutor.chat'> {
  readonly window: StudyWindow
  readonly subscribeBoardFocus?: ((listener: () => void) => () => void) | undefined
  readonly openable?: ReturnType<typeof openableSessions>
}

/** 方案 A 主面板：主页，或者正开着的主题。 */
export function TutorMainPanel(props: MainPanelProps): ReactNode {
  return <Steady><Panel {...props} /></Steady>
}

function Panel(props: MainPanelProps): ReactNode {
  const copy = useStudyText()
  const study = useStudy()
  const { openable, window } = props
  const currentId = useSyncExternalStore(window.subscribe, window.getSnapshot, window.getSnapshot).key
  const subscribeOpenable = useCallback((listener: () => void) => openable?.subscribe(listener) ?? (() => {}), [openable])
  useSyncExternalStore(subscribeOpenable, () => openable?.getSnapshot() ?? '', () => '')
  useEffect(() => { if (currentId) void loadTopic(currentId) }, [currentId])

  const topic = currentId ? study.topics[currentId] : null
  if (study.place === 'sample') return <SampleLesson />
  if (study.place === 'recall') return <RecallPage openable={openable?.has ?? (() => true)} />
  if (study.place === 'study' && currentId && topic === undefined && !study.failed) {
    return <div className="dt2-home" data-dt2-root="loading"><Backdrop /><Style css={STYLES + STUDY_STYLES} /><div className="dt2-loading" role="status"><TutorFace mood="think" size={40} /><span>{copy.loading}</span></div></div>
  }
  if (study.place === 'home' || !currentId || !topic || topic.deletedAt) return <Home {...(openable ? { openable: openable.has } : {})} />
  return <Workspace {...props} key={currentId} topic={topic} mode={shownMode(study, currentId) ?? topic.mode} />
}

function Workspace(props: MainPanelProps & { readonly topic: StudyTopic; readonly mode: StudyMode }): ReactNode {
  const { renderSlot, SessionProvider, topic, mode, subscribeBoardFocus, window } = props
  const copy = useText()
  const study = useStudy()
  const { side } = study
  const rootRef = useRef<HTMLDivElement | null>(null)
  const width = useContainerWidth(rootRef)
  const narrow = width > 0 && width < NARROW_WIDTH_PX[mode]
  useEffect(() => subscribeBoardFocus?.(() => showSide('board')), [subscribeBoardFocus])

  // 收起只是藏起来：对话一直在，写了一半的话也还在
  const chatShown = narrow ? side === 'chat' : chatOpenIn(study, mode)
  const column = (id: 'board' | 'chat'): string => ((id === 'chat' ? !chatShown : narrow && chatShown) ? `dt2-${id}-col dt2-hidden` : `dt2-${id}-col`)

  return (
    <div
      ref={rootRef}
      className={narrow ? 'dt2-shell dt2-shell-narrow' : 'dt2-shell'}
      data-dt2-root="embedded"
      data-dt2-shown={mode}
      data-dt2-chat={chatShown ? 'shown' : 'hidden'}
      data-dt2-session={topic.sessionId}
    >
      <Backdrop /><Style css={STYLES + STUDY_STYLES} />
      <StudyBar topic={topic} mode={mode} narrow={narrow} />
      {/* 白板和对话都认这门课自己的对话，不认宿主主区里的那个 */}
      <SessionProvider session={window.hold() as never} empty={() => <p className="dt2-empty" data-dt2-empty="">{copy.noSession}</p>}>
        <div className="dt2-cols">
          <section className={column('board')} data-dt2-board-col="">{renderSlot(BOARD_SLOT, { variant: 'embedded' })}</section>
          <aside className={column('chat')} data-dt2-chat-col="">
            <div className="dt2-chat-head">{copy.chatHeading}</div>
            {renderSlot(CHAT_SLOT, {})}
          </aside>
        </div>
      </SessionProvider>
    </div>
  )
}

export interface MirrorTabProps extends PropsRuntime<'sidebar.right.pane.tab'> {
  readonly onOpenEmbedded: () => void
}

/** 方案 B 镜像布局退路：右侧栏 tab 内渲染同一白板，对话留在宿主中栏。 */
export function MirrorTab(props: MirrorTabProps): ReactNode {
  const rev = useBoardSignal(props.sessionId, props.useProjection)
  useEffect(() => { if (rev !== undefined) void loadTopic(props.sessionId) }, [props.sessionId, rev])
  return (
    <div className="dt2-mirror" data-dt2-root="mirror" data-dt2-board-rev={rev} data-dt2-session={props.sessionId}>
      <Backdrop /><Style css={STYLES} />
      <StudyBoard
        sessionId={props.sessionId}
        variant="mirror"
        lectureSignal={props.useProjection?.('wblecture')}
        onOpenEmbedded={props.onOpenEmbedded}
      />
    </div>
  )
}

export function MirrorTabTitle(): ReactNode {
  const copy = useText()
  return <span>{copy.mirrorTabTitle}</span>
}
