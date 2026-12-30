/**
 * dsh-diagnostic-tutor v2 — 宿主端入口。
 *
 * 新主题都是一门课（`course/`：摸底、排课、一节节上、小测），讲课用 `lecture/` 的白板。
 * 更早的主题是教学（一堂白板课）或复习考试（`tutor/`，诊断），照样能接着用。
 * `study.ts` 记着每个对话处在哪种模式，各边的规则、工具和回答捕获都先问它。
 *
 * 宿主纪律：
 *   1. 只用具名导出（不用默认导出，防止 Cordis 静默丢弃 inject）。
 *   2. inject 只声明标准配置一定有的服务（tools、storageDomain）；webServer 与 systemPrompt 用 ctx.inject 挂接。
 *   3. 存储打不开时报错并保持静默，绝不拖垮整个配置。讲课记录单独打不开时，诊断照常能用。
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-storage-domain'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-tools'

import { ACTIVITY_DOMAIN, openActivity } from './activity.js'
import { registerArtHttp } from './art.js'
import { mountBoardSignal } from './board-signal.js'
import { bookSide } from './book/mount.js'
import { attachAnswerCapture } from './capture.js'
import { courseRoute, courseTools, mountCoursePrompt, registerCourseHttp, type CourseSide } from './course/mount.js'
import { COURSE_DOMAIN, openCourseStore } from './course/store.js'
import { registerStudyHttp } from './http-study.js'
import { API_PREFIX, registerHttp, type WebServerLike } from './http.js'
import { Desk } from './lecture/desk.js'
import { AskEfforts } from './lecture/effort.js'
import { registerLectureHttp, registerSoundHttp } from './lecture/mount.js'
import { forgetBackup, MoveIn } from './move-in.js'
import { Pictures } from './lecture/pictures.js'
import { registerPrompt as registerLecturePrompt, wake as wakeLecturer } from './lecture/prompt.js'
import { mountSignal as mountLectureSignal } from './lecture/signal.js'
import { DOMAIN_NAME as LECTURE_DOMAIN, openLectureStore, type LectureStore } from './lecture/store.js'
import { createRegistry as createLectureRegistry } from './lecture/tools.js'
import { openRecall, RECALL_DOMAIN, type Recall } from './recall.js'
import { OwnModels } from './own-model.js'
import { openRoom } from './room.js'
import { DTUTOR_DOMAIN_NAME, openDtutorStore, type DtutorStore } from './store.js'
import { ASK_INSTEAD, openStudy, STUDY_DOMAIN_NAME, type Study } from './study.js'
import { isTutorRunning, promptSession, registerTutorPrompt, type SystemPromptLike } from './tutor/prompt.js'
import { watchStalls, watchTurns } from './turns.js'
import { createTutorRegistry } from './tutor/tools.js'
import { hostUpdates } from './update.js'

export const name = 'diagnostic-tutor'
export const inject = ['tools', 'storageDomain']

function withService(ctx: Context, service: 'webServer' | 'systemPrompt', mount: (target: Context, value: unknown) => void): void {
  const ready: unknown = ctx.get(service)
  if (ready) mount(ctx, ready)
  else ctx.inject([service], (scope) => { mount(scope, scope.get(service)) })
}

export async function apply(ctx: Context): Promise<void> {
  const tools = ctx.get('tools')
  const facility = ctx.get('storageDomain')
  if (!tools || !facility) {
    ctx.logger.error(`[diagnostic-tutor] missing required service(s):${tools ? '' : ' tools'}${facility ? '' : ' storageDomain'}`)
    return
  }

  const open = async <T extends { close(): Promise<void> }>(domain: string, effect: string, task: () => Promise<T>): Promise<T | undefined> => {
    try {
      const store = await task()
      ctx.effect(() => () => store.close())
      return store
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      ctx.logger.error(`[diagnostic-tutor] could not open storage domain "${domain}": ${reason}. ${effect}`)
      return undefined
    }
  }
  const running = (sessionId: string): boolean => isTutorRunning(ctx, sessionId)
  const [pictures, models] = await Promise.all([new Pictures().open(), new OwnModels(ctx).open()])

  const store = await open<DtutorStore>(DTUTOR_DOMAIN_NAME, 'Plugin loaded inert.', () => openDtutorStore(facility))
  if (!store) return
  const lecture = await open<LectureStore>(LECTURE_DOMAIN, 'Teaching mode is off.', () => openLectureStore(facility))
  const course = await open(COURSE_DOMAIN, 'New topics cannot be started.', () => openCourseStore(facility, lecture))
  const activity = await open(ACTIVITY_DOMAIN, 'Daily activity is not recorded.', () => openActivity(facility, (error) => ctx.logger.warn(`[diagnostic-tutor] could not save the daily activity: ${String(error)}`)))
  const study = await open<Study>(STUDY_DOMAIN_NAME, 'Plugin loaded inert.', () => openStudy(facility, {
    tutor: store, lecture, course, activity, running,
    stop: (sessionId) => ctx.get('agents')?.get(sessionId as never)?.cancel({ kind: 'user' }), forget: async (sessionId) => { await recall?.forget(sessionId); await forgetBackup(sessionId) }, carry: async (from, to) => recall?.carry(from, to), recallView: (sessionId) => recall?.snapshot(sessionId),
    onSaveError: (error) => ctx.logger.warn(`[diagnostic-tutor] could not save the learning mode: ${String(error)}`),
  }))
  if (!study) return
  const recall: Recall | undefined = await open(RECALL_DOMAIN, 'Daily recall is off.', () => openRecall(facility, { course, topic: (id) => study.topic(id), onAnswer: () => activity?.add('answers') }))
  const reviewing = (sessionId: string): boolean => study.active(sessionId) === 'review'
  const teaching = (sessionId: string): boolean => study.active(sessionId) === 'teach'
  const coursing = (sessionId: string): boolean => study.active(sessionId) === 'course'
  const desk = new Desk()
  const efforts: AskEfforts | undefined = lecture && await new AskEfforts(ctx, lecture, models, (id) => side?.store.view(id)?.course.open).load()
  const side: CourseSide | undefined = course && {
    store: course, lectures: lecture, running, active: coursing, shelf: bookSide(ctx, course, undefined, () => models.own),
    wake: (sessionId, text, waits) => study.during(sessionId, 'course', () => wakeLecturer(ctx, sessionId, text, { midTurn: coursing(sessionId), waits, desk, efforts })),
    onAnswer: (count) => activity?.add('answers', count), title: (id) => study.topic(id)?.title, settled: (...at) => recall?.settled(...at) ?? false,
  }

  for (const watch of [() => watchTurns(ctx, study, desk), () => watchStalls(ctx, (sessionId) => study.active(sessionId) !== undefined)]) ctx.effect(watch)
  const moving = new MoveIn(ctx, study, running)
  moving.start()
  withService(ctx, 'webServer', (target, value) => {
    const server = value as WebServerLike
    target.effect(() => registerStudyHttp(server, study, recall, async (workspaceId) => openRoom(ctx, workspaceId, await models.forCourse()), () => moving.settled(), hostUpdates(ctx), models))
    target.effect(() => { const offs = [registerSoundHttp(ctx, server), registerArtHttp(server)]; return () => { for (const off of offs) off() } })
    target.effect(() => registerHttp(server, {
      store,
      tutorRunning: running,
      prompt: (sessionId, text) => {
        const go = (): ReturnType<typeof promptSession> => promptSession(ctx, sessionId, text)
        return sessionId ? study.during(sessionId, 'review', go) : go()
      },
    }))
    if (lecture) target.effect(() => registerLectureHttp(ctx, server, { store: lecture, pictures, running, study, desk, efforts, course: side, onStudied: (what) => activity?.add(what) }))
    if (side) target.effect(() => registerCourseHttp(ctx, server, side))
    ctx.logger.debug(`[diagnostic-tutor] HTTP API mounted at ${API_PREFIX}`)
  })

  withService(ctx, 'systemPrompt', (target, value) => {
    const systemPrompt = value as SystemPromptLike
    target.effect(() => registerTutorPrompt(systemPrompt, store, reviewing))
    if (lecture) target.effect(() => registerLecturePrompt(systemPrompt, lecture, teaching))
    if (side) target.effect(() => mountCoursePrompt(value, side))
    ctx.logger.debug('[diagnostic-tutor] systemPrompt section/context registered')
  })

  mountBoardSignal(ctx)
  mountLectureSignal(ctx)

  // 入队时绑定题目，pre-step 中等待作答写入
  ctx.effect(() => attachAnswerCapture(ctx, store, reviewing))

  const registry = createTutorRegistry(ctx, store, reviewing)
  if (lecture) ctx.effect(() => tools.include(createLectureRegistry(ctx, lecture, (id) => teaching(id) || coursing(id), side && courseRoute(side), pictures, efforts)))
  if (side) ctx.effect(() => tools.include(courseTools(ctx, side)))
  ctx.effect(() => {
    const disposeRegistry = tools.include(registry)
    const disposeAskGuard = tools.guard?.(({ name, agent }) => (name === 'ask_user_question' && agent !== undefined ? ASK_INSTEAD[study.active(String(agent.id)) ?? 'teach'] : undefined))
    return () => {
      disposeAskGuard?.()
      disposeRegistry()
    }
  })

  ctx.logger.debug(`[diagnostic-tutor] v2 ready — domain "${store.name}", ${registry.getAll().length} tools registered`)
}
