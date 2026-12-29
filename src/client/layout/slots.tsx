/**
 * 工作区插槽注册（从 `client/index.tsx` 拆出，使入口保持简短清晰）：
 * 左栏图标 `sidebar.panellist`、方案 A 主面板 `main`（主页，或左白板 + 右嵌入对话）、
 * 对话单独打开时左上角的返回按钮 `conversation.header.leading`，
 * 回答下面的「拿去学」`conversation.chat.assistant-actions`、看文件时的「学这份」`sidebar.right.tab.document.actions`，
 * 以及方案 B 右侧栏镜像 tab（`sidebarRightTabs` + `sidebar.right.pane.tab*`）。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { ReactNode } from 'react'
import { useEffect } from 'react'

import type {} from '../host-types.js'
import { getText } from '../text.js'
import { visibleInterval } from '../visibility.js'
import type { openableSessions, StudyWindow } from '../study/host.js'
import { loadRecall, roundOf, useRecall } from '../study/recall-state.js'
import { StudyBoard } from '../study/study-board.js'
import {
  BOARD_SLOT,
  CHAT_SLOT,
  EmbeddedConversation,
  MirrorTab,
  MirrorTabTitle,
  PANEL_ID,
  TAB_ID,
  TutorMainPanel,
} from './index.js'
import { LearnFromFile, LearnFromReply } from './learn-from.js'
import { ReturnButton } from './return-button.js'

export interface WorkspaceActions {
  readonly openEmbeddedPanel: (sessionId: string) => void
  /** 「学习」自己开着的那段对话。 */
  readonly window: StudyWindow
  readonly openable: ReturnType<typeof openableSessions>
  readonly subscribeBoardFocus?: ((listener: () => void) => () => void) | undefined
}

/** 开着不关的时候，隔一小时看一次有没有到日子的题。 */
const RECALL_EVERY_MS = 3_600_000
function PanelIcon({ size, active, openable }: { readonly size: number; readonly active: boolean; readonly openable: (sessionId: string) => boolean }): ReactNode {
  const { view } = useRecall()
  useEffect(() => {
    void loadRecall()
    return visibleInterval(() => { void loadRecall() }, RECALL_EVERY_MS)
  }, [])
  const due = view !== null && roundOf(view, openable).cards.length > 0
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 1.6 : 1.3}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="1.5" y="2.5" width="13" height="9" rx="1.5" />
      <path d="M5.5 14 7 11.5M10.5 14 9 11.5M4.5 8.5C6 5 7 9.5 8.5 7" />
      {/* 今天有题要回顾 */}
      {due && <circle data-dt2-due="" cx="13.4" cy="2.9" r="2.4" fill="var(--dsw-static-deepseek-500, #4176e6)" stroke="none" />}
    </svg>
  )
}

export function registerWorkspaceSlots(ctx: Context, actions: WorkspaceActions): void {
  const uiSession = ctx.get('uiSession')
  const { openEmbeddedPanel, window, openable, subscribeBoardFocus } = actions

  // 方案 B：右侧栏镜像 tab 类型（先注册类型，再注册 body 和 title）
  ctx.effect(() =>
    ctx.sidebarRightTabs.register({
      id: TAB_ID,
      kind: TAB_ID,
      title: () => getText().mirrorTabTitle,
      priority: 'extension',
    }),
  )

  // 左栏入口图标（点击打开方案 A 主面板）
  ctx.effect(() =>
    ctx.slots.inject('sidebar.panellist', () =>
      ctx.slots.register(
        {
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 42,
          label: () => getText().panelLabel,
        },
        function BoundPanelIcon(props: { readonly size: number; readonly active: boolean }): ReactNode {
          return <PanelIcon {...props} openable={openable.has} />
        },
      ),
    ),
  )

  // 对话单独打开以后，从这里回到白板
  ctx.effect(() =>
    ctx.slots.inject('conversation.header.leading', () =>
      ctx.slots.register({ name: 'conversation.header.leading' }, function BoundReturnButton(): ReactNode {
        return <ReturnButton uiSession={uiSession} onReturn={openEmbeddedPanel} />
      }),
    ),
  )

  // 从 DSH 别的地方过来学：一段回答，或者一个文件
  ctx.effect(() =>
    ctx.slots.inject('conversation.chat.assistant-actions', () =>
      ctx.slots.register({ name: 'conversation.chat.assistant-actions', id: 'diagnostic-tutor-learn', order: 60 }, LearnFromReply),
    ),
  )
  ctx.effect(() =>
    ctx.slots.inject('sidebar.right.tab.document.actions', () =>
      ctx.slots.register({ name: 'sidebar.right.tab.document.actions', id: 'diagnostic-tutor-learn', order: 60 }, LearnFromFile),
    ),
  )

  // 方案 A：main 主面板（主页；进入主题后左白板 + 右边是这门课自己的对话）
  ctx.effect(() =>
    ctx.slots.inject('main', () =>
      ctx.slots.register(
        {
          name: 'main',
          key: PANEL_ID,
          children: {
            [BOARD_SLOT]: { kind: 'single', scope: 'session-maybe' },
            [CHAT_SLOT]: { kind: 'single', scope: 'session' },
          },
        },
        function BoundMainPanel(props: PropsRenderSlots<'dtutor.board' | 'dtutor.chat'>): ReactNode {
          return (
            <TutorMainPanel
              {...props}
              window={window}
              openable={openable}
              subscribeBoardFocus={subscribeBoardFocus}
            />
          )
        },
      ),
    ),
  )

  ctx.effect(() =>
    ctx.slots.inject(BOARD_SLOT, () =>
      ctx.slots.register(
        { name: BOARD_SLOT },
        function BoundBoardSlot(props: PropsRuntime<'dtutor.board'>): ReactNode {
          return (
            <StudyBoard
              sessionId={props.sessionId}
              variant={props.variant ?? 'embedded'}
              lectureSignal={props.useProjection?.('wblecture')}
            />
          )
        },
      ),
    ),
  )

  ctx.effect(() =>
    ctx.slots.inject(CHAT_SLOT, () =>
      ctx.slots.register({ name: CHAT_SLOT }, EmbeddedConversation),
    ),
  )

  // 方案 B：右侧栏镜像 tab body / title
  ctx.effect(() =>
    ctx.slots.inject('sidebar.right.pane.tab', () =>
      ctx.slots.register(
        { name: 'sidebar.right.pane.tab', key: TAB_ID },
        function BoundMirrorTab(props: PropsRuntime<'sidebar.right.pane.tab'>): ReactNode {
          return <MirrorTab {...props} onOpenEmbedded={() => openEmbeddedPanel(props.sessionId)} />
        },
      ),
    ),
  )

  ctx.effect(() =>
    ctx.slots.inject('sidebar.right.pane.tab.title', () =>
      ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: TAB_ID }, MirrorTabTitle),
    ),
  )
}
