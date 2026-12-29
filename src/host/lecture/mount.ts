/** 把白板讲课的接口接到宿主上。编号带着课号的，是一门课里的一节，导师还是那个对话里的导师。 */
import type { Context } from '@deepseek-ai/cordis'

import { splitKey } from '../../model/course/types.js'
import { mendsOf, wrongAgain } from '../course/again.js'
import type { CourseSide } from '../course/mount.js'
import { quizNext } from '../course/prompt.js'
import type { WebServerLike } from '../http.js'
import type { Study } from '../study.js'
import { registerHearHttp } from './dictate.js'
import { API_PREFIX, createHandler } from './http.js'
import type { Desk } from './desk.js'
import type { AskEfforts } from './effort.js'
import type { HttpDeps } from './http.js'
import type { Pictures } from './pictures.js'
import { registerPictureHttp } from './pictures-tool.js'
import { wake } from './prompt.js'
import { registerShareHttp } from './share.js'
import { registerVoiceHttp } from './speech.js'

/** 出声的和听声的：导师念课文，和学习者开口讲。 */
export function registerSoundHttp(ctx: Context, server: WebServerLike): () => void {
  const disposers = [registerVoiceHttp(ctx, server), registerHearHttp(ctx, server)]
  return () => { for (const dispose of disposers) dispose() }
}

export function registerLectureHttp(ctx: Context, server: WebServerLike, { study, desk, course, pictures, efforts, ...deps }: Pick<HttpDeps, 'store' | 'running' | 'onStudied'> & {
  readonly study: Study
  readonly desk: Desk
  readonly course: CourseSide | undefined
  readonly pictures: Pictures
  readonly efforts?: AskEfforts | undefined
}): () => void {
  const handler = createHandler({
    ...deps,
    efforts,
    log: (message) => ctx.logger.warn(message),
    running: (key) => deps.running(splitKey(key).sessionId),
    teaching: (key) => {
      const { sessionId, lessonId } = splitKey(key)
      const mode = lessonId ? 'course' : 'teach'
      return study.mode(sessionId) === mode && study.active(sessionId) === mode &&
        (!lessonId || course?.store.view(sessionId)?.course.open === lessonId)
    },
    ...(course ? {
      wrongAgain: (key: string, segmentId: string, choice: string) => wrongAgain(course.store, deps.store, key, segmentId, choice),
      mendsOf: (key: string, point: number) => mendsOf(course.store, key, point),
      quizNext: (key: string) => quizNext(course.store, deps.store, key),
    } : {}),
    wake: (key, text, waits) => {
      const { sessionId, lessonId } = splitKey(key)
      if (lessonId !== undefined && course) return course.wake(sessionId, text, waits)
      return study.during(sessionId, 'teach', () => wake(ctx, sessionId, text, { midTurn: study.active(sessionId) === 'teach', waits, desk, efforts }))
    },
  })
  const disposers = [
    registerPictureHttp(server, pictures), registerShareHttp(server, deps.store, pictures),
    server.register({ kind: 'prefix', path: API_PREFIX, auth: 'required', handler }),
    ctx.on('session/event', (session, event) => {
      if (event.type === 'turn/end' && event.data.reason?.kind === 'completed') handler.ended(String(session.id))
    }),
    ctx.on('session/disposed', session => handler.forget(String(session.id))),
  ]
  return () => { for (const dispose of disposers) dispose() }
}
