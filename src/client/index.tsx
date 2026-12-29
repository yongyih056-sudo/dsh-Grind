/**
 * dsh-diagnostic-tutor v2 — 浏览器端入口。
 *
 * 宿主纪律：
 *   1. 只用具名导出（不用默认导出）。
 *   2. 所有 `@deepseek-ai/*` 仅用 `import type`，绝不拉入第二份宿主运行时。
 *   3. 注册：工作区插槽（左栏图标、`main` 方案 A、右侧栏镜像 tab 方案 B，见 `layout/slots.tsx`）、
 *      `tool.call.toolview`（`tutor_ask` / `tutor_judge` / `tutor_blueprint` / `whiteboard_teach` / 课程的三个工具），
 *      以及方案 D 对话行（`dtutor-question`、`dtutor-blueprint`）。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { ReactNode } from 'react'

import type { StudyMode } from '../model/study.js'
import type {} from './host-types.js'
import { COURSE_TOOLS, CourseToolCard } from './course/toolcard.js'
import { PANEL_ID } from './layout/index.js'
import { registerWorkspaceSlots } from './layout/slots.js'
import { ListenToolCard, PictureToolCard, ToolCard as LectureToolCard } from './lecture/views/toolcard.js'
import { createStudyHost, openableSessions, relistLost } from './study/host.js'
import { updatingFrom } from './study/update.js'
import { bindStudyHost, getStudy, showBoard, shownMode, watchStudy } from './study/state.js'
import { bindHostLocale } from './text.js'
import { mountBlueprintRow } from './views/blueprint-row.js'
import { mountQuestionRow } from './views/question-row.js'
import { TutorAskToolView, TutorBlueprintToolView, TutorJudgeToolView } from './views/toolviews.js'

export const name = 'diagnostic-tutor-client'
export const inject = ['slots', 'layout', 'sidebarRightTabs', 'uiSession']

export function apply(ctx: Context): void {
  const layout = ctx.get('layout')

  // 界面语言跟随宿主 ctx.locale
  ctx.effect(() =>
    bindHostLocale({
      get: (serviceName) => ctx.get(serviceName as never),
      on: (event, listener) =>
        (ctx.on as unknown as (e: string, fn: (p?: { readonly active?: string }) => void) => () => void)(
          event,
          listener,
        ),
    }),
  )

  type PanelRef = Parameters<NonNullable<typeof layout>['selectPanel']>[0]
  const panelRef = PANEL_ID as unknown as NonNullable<PanelRef>

  const boardFocusListeners = new Set<() => void>()
  const subscribeBoardFocus = (listener: () => void): (() => void) => {
    boardFocusListeners.add(listener)
    return () => {
      boardFocusListeners.delete(listener)
    }
  }

  const studyHost = createStudyHost(ctx, () => layout?.selectPanel(panelRef))
  ctx.effect(() => bindStudyHost(studyHost))
  ctx.effect(() => () => studyHost.close())
  ctx.effect(() => relistLost(ctx, { ids: () => getStudy().order ?? [], watch: watchStudy }))

  /** 打开这个对话的白板，停在指定的那一边。 */
  const openBoard = (mode: StudyMode, sessionId?: string): void => {
    showBoard(mode, sessionId)
    for (const listener of [...boardFocusListeners]) listener()
  }
  const openReviewBoard = (sessionId?: string): void => openBoard('review', sessionId)
  const modeOf = (sessionId: string): StudyMode | undefined => shownMode(getStudy(), sessionId)

  registerWorkspaceSlots(ctx, {
    openEmbeddedPanel: (sessionId) => openBoard(modeOf(sessionId) ?? 'review', sessionId),
    openable: openableSessions(ctx),
    window: studyHost.window,
    subscribeBoardFocus,
  })

  // 刚更新完、插件重新起来：带他回到「学习」看结果。面板登记好之前选不中，所以多试几次
  ctx.effect(() => {
    if (updatingFrom() === null) return () => {}
    let left = 10
    const timer = setInterval(() => {
      if (left === 0 || updatingFrom() === null) return clearInterval(timer)
      left -= 1
      layout?.selectPanel(panelRef)
    }, 300)
    return () => clearInterval(timer)
  })

  // 对话流内的导师工具卡片（嵌入对话与宿主原对话共用）；大纲卡片的「在白板查看」打开方案 A 主面板
  ctx.effect(() =>
    ctx.slots.inject('tool.call.toolview', () => [
      ctx.slots.register({ name: 'tool.call.toolview', key: 'tutor_ask' }, TutorAskToolView),
      ctx.slots.register({ name: 'tool.call.toolview', key: 'tutor_judge' }, TutorJudgeToolView),
      ctx.slots.register(
        { name: 'tool.call.toolview', key: 'tutor_blueprint' },
        function BoundBlueprintToolView(props: PropsRuntime<'tool.call.toolview'>): ReactNode {
          return <TutorBlueprintToolView {...props} onOpenBoard={() => openReviewBoard(props.sessionId)} />
        },
      ),
      ctx.slots.register(
        { name: 'tool.call.toolview', key: 'whiteboard_teach' },
        function BoundLectureToolCard(props: PropsRuntime<'tool.call.toolview'>): ReactNode {
          return <LectureToolCard {...props} onOpen={() => openBoard('teach', props.sessionId)} />
        },
      ),
      ctx.slots.register({ name: 'tool.call.toolview', key: 'whiteboard_pictures' }, PictureToolCard),
      ctx.slots.register(
        { name: 'tool.call.toolview', key: 'whiteboard_listen' },
        function BoundListenToolCard(props: PropsRuntime<'tool.call.toolview'>): ReactNode {
          return <ListenToolCard {...props} onOpen={() => openBoard(modeOf(props.sessionId) === 'course' ? 'course' : 'teach', props.sessionId)} />
        },
      ),
      ...COURSE_TOOLS.map((tool) => ctx.slots.register(
        { name: 'tool.call.toolview', key: tool },
        function BoundCourseToolCard(props: PropsRuntime<'tool.call.toolview'>): ReactNode {
          return <CourseToolCard {...props} tool={tool} onOpen={() => openBoard('course', props.sessionId)} />
        },
      )),
    ]),
  )

  // 方案 D：可选挂接 uiConversation，将问题卡片与大纲卡片提升为不被回合折叠的 turn 级对话行
  mountQuestionRow(ctx)
  mountBlueprintRow(ctx, openReviewBoard)
}
