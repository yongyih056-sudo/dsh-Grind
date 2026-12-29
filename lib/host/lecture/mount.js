import { splitKey } from '../../model/course/types.js';
import { mendsOf, wrongAgain } from '../course/again.js';
import { quizNext } from '../course/prompt.js';
import { registerHearHttp } from './dictate.js';
import { API_PREFIX, createHandler } from './http.js';
import { registerPictureHttp } from './pictures-tool.js';
import { wake } from './prompt.js';
import { registerShareHttp } from './share.js';
import { registerVoiceHttp } from './speech.js';
/** 出声的和听声的：导师念课文，和学习者开口讲。 */
export function registerSoundHttp(ctx, server) {
    const disposers = [registerVoiceHttp(ctx, server), registerHearHttp(ctx, server)];
    return () => { for (const dispose of disposers)
        dispose(); };
}
export function registerLectureHttp(ctx, server, { study, desk, course, pictures, efforts, ...deps }) {
    const handler = createHandler({
        ...deps,
        efforts,
        log: (message) => ctx.logger.warn(message),
        running: (key) => deps.running(splitKey(key).sessionId),
        teaching: (key) => {
            const { sessionId, lessonId } = splitKey(key);
            const mode = lessonId ? 'course' : 'teach';
            return study.mode(sessionId) === mode && study.active(sessionId) === mode &&
                (!lessonId || course?.store.view(sessionId)?.course.open === lessonId);
        },
        ...(course ? {
            wrongAgain: (key, segmentId, choice) => wrongAgain(course.store, deps.store, key, segmentId, choice),
            mendsOf: (key, point) => mendsOf(course.store, key, point),
            quizNext: (key) => quizNext(course.store, deps.store, key),
        } : {}),
        wake: (key, text, waits) => {
            const { sessionId, lessonId } = splitKey(key);
            if (lessonId !== undefined && course)
                return course.wake(sessionId, text, waits);
            return study.during(sessionId, 'teach', () => wake(ctx, sessionId, text, { midTurn: study.active(sessionId) === 'teach', waits, desk, efforts }));
        },
    });
    const disposers = [
        registerPictureHttp(server, pictures), registerShareHttp(server, deps.store, pictures),
        server.register({ kind: 'prefix', path: API_PREFIX, auth: 'required', handler }),
        ctx.on('session/event', (session, event) => {
            if (event.type === 'turn/end' && event.data.reason?.kind === 'completed')
                handler.ended(String(session.id));
        }),
        ctx.on('session/disposed', session => handler.forget(String(session.id))),
    ];
    return () => { for (const dispose of disposers)
        dispose(); };
}
//# sourceMappingURL=mount.js.map