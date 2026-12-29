import { z } from 'zod';
import { localDay } from '../model/course/types.js';
import { PickSchema } from '../model/own-model.js';
import { SAFE_KEY } from '../model/schema.js';
import { ArrangeSchema, StudyModeSchema } from '../model/study.js';
import { ModelGoneError } from './own-model.js';
import { guarded } from './trust-fence.js';
export const STUDY_PREFIX = '/diagnostic-tutor/study';
const MAX_BODY = 4 * 1024;
const Session = z.object({ sessionId: z.string().regex(SAFE_KEY) });
const Room = z.object({ workspaceId: z.string().min(1).max(200) });
const Open = Session.extend({ mode: StudyModeSchema.optional() });
const Recalled = z.object({ id: z.string().regex(SAFE_KEY), choice: z.number().int().nonnegative().nullable() });
/** 空的就是改回跟着 DSH。 */
const Picked = z.object({ own: PickSchema.nullable() }).strict();
const Arranged = Session.extend(ArrangeSchema.shape);
function send(res, status, body) {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(body));
}
const fail = (res, status, code, message) => send(res, status, { ok: false, error: { code, message } });
async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY)
            return undefined;
        chunks.push(chunk);
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }
    catch {
        return undefined;
    }
}
export function createStudyHandler(study, recall, room, moved, updates, models, log) {
    return guarded(async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const route = `${req.method ?? 'GET'} ${url.pathname.replace(STUDY_PREFIX, '')}`;
        try {
            if (route === 'GET /topics') {
                await moved?.();
                await study.sweep();
                return send(res, 200, { ok: true, topics: study.topics() });
            }
            if (updates && route === 'GET /update')
                return send(res, 200, { ok: true, ...await updates.view() });
            if (updates && route === 'POST /update')
                return send(res, 200, { ok: true, ...await updates.start() });
            if (models && route === 'GET /model')
                return send(res, 200, { ok: true, own: models.own });
            if (models && route === 'GET /model/choices')
                return send(res, 200, { ok: true, ...await models.choices() });
            if (models && route === 'POST /model') {
                const parsed = Picked.safeParse(await readBody(req));
                if (!parsed.success)
                    return fail(res, 400, 'invalid-input', 'expected {own: {provider, model, reasoningEffort?} | null}');
                try {
                    await models.pick(parsed.data.own);
                }
                catch (error) {
                    return error instanceof ModelGoneError ? fail(res, 409, 'model-gone', error.message) : fail(res, 500, 'internal', 'the choice could not be saved');
                }
                return send(res, 200, { ok: true, own: models.own });
            }
            if (route === 'GET /activity')
                return send(res, 200, { ok: true, ...study.activity() });
            if (route === 'GET /recall')
                return send(res, 200, { ok: true, ...(recall?.view() ?? { today: localDay(), cards: [], coming: [] }) });
            if (route === 'POST /recall') {
                const parsed = Recalled.safeParse(await readBody(req));
                if (!parsed.success)
                    return fail(res, 400, 'invalid-input', 'expected {id, choice}');
                const reply = await recall?.answer(parsed.data.id, parsed.data.choice);
                return reply ? send(res, 200, { ok: true, ...reply }) : fail(res, 409, 'conflict', 'this question is not due today');
            }
            if (route === 'GET /topic') {
                const parsed = Session.safeParse(Object.fromEntries(url.searchParams));
                if (!parsed.success)
                    return fail(res, 400, 'invalid-input', 'sessionId is missing or malformed');
                return send(res, 200, { ok: true, topic: study.topic(parsed.data.sessionId) ?? null });
            }
            if (route === 'POST /room') {
                const parsed = Room.safeParse(await readBody(req));
                if (!parsed.success)
                    return fail(res, 400, 'invalid-input', 'expected {workspaceId}');
                try {
                    return send(res, 200, { ok: true, sessionId: await room?.(parsed.data.workspaceId) });
                }
                catch (error) {
                    log?.(`[diagnostic-tutor] could not open room: ${error instanceof Error ? error.message : String(error)}`);
                    return fail(res, 503, error instanceof ModelGoneError ? 'model-gone' : 'no-room', error instanceof ModelGoneError ? error.message : 'the room could not be opened');
                }
            }
            if (route === 'POST /open') {
                const parsed = Open.safeParse(await readBody(req));
                if (!parsed.success)
                    return fail(res, 400, 'invalid-input', 'expected {sessionId, mode?}');
                const { sessionId, mode = study.mode(sessionId) } = parsed.data;
                if (!mode || study.gone(sessionId) || !study.has(sessionId, mode))
                    return fail(res, 404, 'not-found', 'this conversation has nothing to open in that mode');
                await study.enter(sessionId, mode);
                return send(res, 200, { ok: true, topic: study.topic(sessionId) ?? null });
            }
            if (route === 'POST /arrange') {
                const parsed = Arranged.safeParse(await readBody(req));
                if (!parsed.success)
                    return fail(res, 400, 'invalid-input', 'expected {sessionId, title?, pinned?, away?}');
                const { sessionId, ...change } = parsed.data;
                if (!study.topic(sessionId))
                    return fail(res, 404, 'not-found', 'this conversation is not a topic');
                await study.arrange(sessionId, change);
                return send(res, 200, { ok: true, topic: study.topic(sessionId) });
            }
            if (route === 'POST /remove' || route === 'POST /restore' || route === 'POST /erase') {
                const parsed = Session.safeParse(await readBody(req));
                if (!parsed.success)
                    return fail(res, 400, 'invalid-input', 'expected {sessionId}');
                const { sessionId } = parsed.data;
                if (!study.topic(sessionId))
                    return fail(res, 404, 'not-found', 'this conversation is not a topic');
                if (route !== 'POST /remove' && !study.gone(sessionId))
                    return fail(res, 409, 'conflict', 'this topic is not deleted');
                const how = route === 'POST /remove' ? 'remove' : route === 'POST /restore' ? 'restore' : 'erase';
                try {
                    await study[how](sessionId);
                }
                catch {
                    return fail(res, 500, 'internal', 'the change could not be saved');
                }
                return send(res, 200, { ok: true, topic: study.topic(sessionId) ?? null });
            }
            return fail(res, 404, 'not-found', 'no such route');
        }
        catch (error) {
            log?.(`[diagnostic-tutor] study request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
            return fail(res, 500, 'internal', 'the request could not be completed');
        }
    });
}
export function registerStudyHttp(server, study, recall, ...rooms) {
    return server.register({ kind: 'prefix', path: STUDY_PREFIX, auth: 'required', handler: createStudyHandler(study, recall, ...rooms) });
}
//# sourceMappingURL=http-study.js.map