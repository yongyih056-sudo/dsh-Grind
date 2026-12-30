import { ACTIVITY_DOMAIN, openActivity } from './activity.js';
import { registerArtHttp } from './art.js';
import { mountBoardSignal } from './board-signal.js';
import { bookSide } from './book/mount.js';
import { attachAnswerCapture } from './capture.js';
import { courseRoute, courseTools, mountCoursePrompt, registerCourseHttp } from './course/mount.js';
import { COURSE_DOMAIN, openCourseStore } from './course/store.js';
import { registerStudyHttp } from './http-study.js';
import { API_PREFIX, registerHttp } from './http.js';
import { Desk } from './lecture/desk.js';
import { AskEfforts } from './lecture/effort.js';
import { registerLectureHttp, registerSoundHttp } from './lecture/mount.js';
import { forgetBackup, MoveIn } from './move-in.js';
import { Pictures } from './lecture/pictures.js';
import { registerPrompt as registerLecturePrompt, wake as wakeLecturer } from './lecture/prompt.js';
import { mountSignal as mountLectureSignal } from './lecture/signal.js';
import { DOMAIN_NAME as LECTURE_DOMAIN, openLectureStore } from './lecture/store.js';
import { createRegistry as createLectureRegistry } from './lecture/tools.js';
import { openRecall, RECALL_DOMAIN } from './recall.js';
import { OwnModels } from './own-model.js';
import { openRoom } from './room.js';
import { DTUTOR_DOMAIN_NAME, openDtutorStore } from './store.js';
import { ASK_INSTEAD, openStudy, STUDY_DOMAIN_NAME } from './study.js';
import { isTutorRunning, promptSession, registerTutorPrompt } from './tutor/prompt.js';
import { watchStalls, watchTurns } from './turns.js';
import { createTutorRegistry } from './tutor/tools.js';
import { hostUpdates } from './update.js';
export const name = 'diagnostic-tutor';
export const inject = ['tools', 'storageDomain'];
function withService(ctx, service, mount) {
    const ready = ctx.get(service);
    if (ready)
        mount(ctx, ready);
    else
        ctx.inject([service], (scope) => { mount(scope, scope.get(service)); });
}
export async function apply(ctx) {
    const tools = ctx.get('tools');
    const facility = ctx.get('storageDomain');
    if (!tools || !facility) {
        ctx.logger.error(`[diagnostic-tutor] missing required service(s):${tools ? '' : ' tools'}${facility ? '' : ' storageDomain'}`);
        return;
    }
    const open = async (domain, effect, task) => {
        try {
            const store = await task();
            ctx.effect(() => () => store.close());
            return store;
        }
        catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            ctx.logger.error(`[diagnostic-tutor] could not open storage domain "${domain}": ${reason}. ${effect}`);
            return undefined;
        }
    };
    const running = (sessionId) => isTutorRunning(ctx, sessionId);
    const [pictures, models] = await Promise.all([new Pictures().open(), new OwnModels(ctx).open()]);
    const store = await open(DTUTOR_DOMAIN_NAME, 'Plugin loaded inert.', () => openDtutorStore(facility));
    if (!store)
        return;
    const lecture = await open(LECTURE_DOMAIN, 'Teaching mode is off.', () => openLectureStore(facility));
    const course = await open(COURSE_DOMAIN, 'New topics cannot be started.', () => openCourseStore(facility, lecture));
    const activity = await open(ACTIVITY_DOMAIN, 'Daily activity is not recorded.', () => openActivity(facility, (error) => ctx.logger.warn(`[diagnostic-tutor] could not save the daily activity: ${String(error)}`)));
    const study = await open(STUDY_DOMAIN_NAME, 'Plugin loaded inert.', () => openStudy(facility, {
        tutor: store, lecture, course, activity, running,
        stop: (sessionId) => ctx.get('agents')?.get(sessionId)?.cancel({ kind: 'user' }), forget: async (sessionId) => { await recall?.forget(sessionId); await forgetBackup(sessionId); }, carry: async (from, to) => recall?.carry(from, to), recallView: (sessionId) => recall?.snapshot(sessionId),
        onSaveError: (error) => ctx.logger.warn(`[diagnostic-tutor] could not save the learning mode: ${String(error)}`),
    }));
    if (!study)
        return;
    const recall = await open(RECALL_DOMAIN, 'Daily recall is off.', () => openRecall(facility, { course, topic: (id) => study.topic(id), onAnswer: () => activity?.add('answers') }));
    const reviewing = (sessionId) => study.active(sessionId) === 'review';
    const teaching = (sessionId) => study.active(sessionId) === 'teach';
    const coursing = (sessionId) => study.active(sessionId) === 'course';
    const desk = new Desk();
    const efforts = lecture && await new AskEfforts(ctx, lecture, models, (id) => side?.store.view(id)?.course.open).load();
    const side = course && {
        store: course, lectures: lecture, running, active: coursing, shelf: bookSide(ctx, course, undefined, () => models.own),
        wake: (sessionId, text, waits) => study.during(sessionId, 'course', () => wakeLecturer(ctx, sessionId, text, { midTurn: coursing(sessionId), waits, desk, efforts })),
        onAnswer: (count) => activity?.add('answers', count), title: (id) => study.topic(id)?.title, settled: (...at) => recall?.settled(...at) ?? false,
    };
    for (const watch of [() => watchTurns(ctx, study, desk), () => watchStalls(ctx, (sessionId) => study.active(sessionId) !== undefined)])
        ctx.effect(watch);
    const moving = new MoveIn(ctx, study, running);
    moving.start();
    withService(ctx, 'webServer', (target, value) => {
        const server = value;
        target.effect(() => registerStudyHttp(server, study, recall, async (workspaceId) => openRoom(ctx, workspaceId, await models.forCourse()), () => moving.settled(), hostUpdates(ctx), models));
        target.effect(() => { const offs = [registerSoundHttp(ctx, server), registerArtHttp(server)]; return () => { for (const off of offs)
            off(); }; });
        target.effect(() => registerHttp(server, {
            store,
            tutorRunning: running,
            prompt: (sessionId, text) => {
                const go = () => promptSession(ctx, sessionId, text);
                return sessionId ? study.during(sessionId, 'review', go) : go();
            },
        }));
        if (lecture)
            target.effect(() => registerLectureHttp(ctx, server, { store: lecture, pictures, running, study, desk, efforts, course: side, onStudied: (what) => activity?.add(what) }));
        if (side)
            target.effect(() => registerCourseHttp(ctx, server, side));
        ctx.logger.debug(`[diagnostic-tutor] HTTP API mounted at ${API_PREFIX}`);
    });
    withService(ctx, 'systemPrompt', (target, value) => {
        const systemPrompt = value;
        target.effect(() => registerTutorPrompt(systemPrompt, store, reviewing));
        if (lecture)
            target.effect(() => registerLecturePrompt(systemPrompt, lecture, teaching));
        if (side)
            target.effect(() => mountCoursePrompt(value, side));
        ctx.logger.debug('[diagnostic-tutor] systemPrompt section/context registered');
    });
    mountBoardSignal(ctx);
    mountLectureSignal(ctx);
    // 入队时绑定题目，pre-step 中等待作答写入
    ctx.effect(() => attachAnswerCapture(ctx, store, reviewing));
    const registry = createTutorRegistry(ctx, store, reviewing);
    if (lecture)
        ctx.effect(() => tools.include(createLectureRegistry(ctx, lecture, (id) => teaching(id) || coursing(id), side && courseRoute(side), pictures, efforts)));
    if (side)
        ctx.effect(() => tools.include(courseTools(ctx, side)));
    ctx.effect(() => {
        const disposeRegistry = tools.include(registry);
        const disposeAskGuard = tools.guard?.(({ name, agent }) => (name === 'ask_user_question' && agent !== undefined ? ASK_INSTEAD[study.active(String(agent.id)) ?? 'teach'] : undefined));
        return () => {
            disposeAskGuard?.();
            disposeRegistry();
        };
    });
    ctx.logger.debug(`[diagnostic-tutor] v2 ready — domain "${store.name}", ${registry.getAll().length} tools registered`);
}
//# sourceMappingURL=index.js.map