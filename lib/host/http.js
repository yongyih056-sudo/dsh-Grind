import { z } from 'zod';
import { BlueprintValidationError, schemaIssues } from '../model/blueprint.js';
import { LocaleSchema, MAX_ANSWER_LENGTH, SAFE_KEY } from '../model/schema.js';
import { DtutorStore, StoreError } from './store.js';
import { guarded } from './trust-fence.js';
import { previewBlueprint, readBlueprint, requestDraft, writeBlueprint } from './http-blueprint.js';
export const API_PREFIX = '/diagnostic-tutor/api';
const MAX_BODY_BYTES = 64 * 1024;
const StartBodySchema = z.object({
    sessionId: z.string().regex(SAFE_KEY),
    goal: z.string().min(1).max(300),
    locale: LocaleSchema.default('zh'),
    background: z.string().max(500).optional(),
    purpose: z.string().max(500).optional(),
    targetLevel: z.string().max(500).optional(),
    timeBudget: z.string().max(500).optional(),
});
const AnswerBodySchema = z.object({
    sessionId: z.string().regex(SAFE_KEY),
    probeId: z.string().regex(SAFE_KEY),
    text: z.string().max(MAX_ANSWER_LENGTH).optional(),
    option: z.number().int().nonnegative().optional(),
    wake: z.boolean().optional(),
});
const SessionBodySchema = z.object({
    sessionId: z.string().regex(SAFE_KEY),
});
function sendJson(res, status, payload) {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(payload));
}
function sendError(res, status, code, message) {
    sendJson(res, status, { ok: false, error: { code, message } });
}
async function readJsonBody(req) {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
        const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
        total += buf.length;
        if (total > MAX_BODY_BYTES) {
            throw new StoreError('invalid-input', 'request body exceeds limit');
        }
        chunks.push(buf);
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (raw.length === 0)
        return {};
    try {
        return JSON.parse(raw);
    }
    catch {
        throw new StoreError('invalid-input', 'request body is not valid JSON');
    }
}
function statusForStoreError(error) {
    switch (error.code) {
        case 'not-found':
            return 404;
        case 'conflict':
        case 'revision-conflict':
        case 'already-answered':
        case 'already-judged':
            return 409;
        case 'phase-error':
        case 'unanswered':
        case 'invalid-input':
            return 400;
    }
}
function startPromptText(view) {
    const { text, locale } = view.goal;
    const hasBackground = !view.missingIntake.includes('background');
    if (locale === 'zh') {
        const next = hasBackground ? '我已填写背景，请直接建图并出第一题。' : '请先用普通对话简短了解我的背景，再建图出第一题。';
        return `我想学习「${text}」。${next}`;
    }
    const next = hasBackground
        ? 'My background is already recorded. Please build the map and ask the first question.'
        : 'Please ask briefly about my background in chat, then build the map and ask the first question.';
    return `I want to learn "${text}". ${next}`;
}
function cardAnswerPromptText(probeId, text, locale) {
    return locale === 'zh'
        ? `我已在题目卡片上回答了问题 ${probeId}：${text}`
        : `I answered probe ${probeId} on the question card: ${text}`;
}
export function createHttpHandler(deps) {
    return guarded(async (req, res) => {
        const method = (req.method ?? 'GET').toUpperCase();
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const subPath = url.pathname.startsWith(API_PREFIX)
            ? url.pathname.slice(API_PREFIX.length) || '/'
            : url.pathname;
        try {
            if (subPath === '/goal') {
                if (method !== 'GET')
                    return sendError(res, 405, 'method-not-allowed', 'use GET /goal');
                const goalId = url.searchParams.get('goalId') ?? undefined;
                const sessionId = url.searchParams.get('sessionId') ?? undefined;
                const view = goalId !== undefined
                    ? (deps.store.goalView(goalId) ?? null)
                    : sessionId !== undefined
                        ? (deps.store.goalViewForSession(sessionId) ?? null)
                        : null;
                const tutorRunning = goalId === undefined && sessionId !== undefined && deps.tutorRunning(sessionId);
                return sendJson(res, 200, { ok: true, view, tutorRunning });
            }
            if (subPath === '/start') {
                if (method !== 'POST')
                    return sendError(res, 405, 'method-not-allowed', 'use POST /start');
                const parsed = StartBodySchema.safeParse(await readJsonBody(req));
                if (!parsed.success) {
                    return sendError(res, 400, 'invalid-input', parsed.error.issues.map((i) => i.message).join('; '));
                }
                const data = parsed.data;
                const intake = {};
                if (data.background !== undefined)
                    intake.background = data.background;
                if (data.purpose !== undefined)
                    intake.purpose = data.purpose;
                if (data.targetLevel !== undefined)
                    intake.targetLevel = data.targetLevel;
                if (data.timeBudget !== undefined)
                    intake.timeBudget = data.timeBudget;
                const view = await deps.store.createGoalForSession({
                    sessionId: data.sessionId,
                    text: data.goal,
                    locale: data.locale,
                    intake,
                });
                const prompt = deps.prompt(data.sessionId, startPromptText(view));
                return sendJson(res, 200, {
                    ok: true,
                    view,
                    prompted: prompt.prompted,
                    ...(prompt.reason === undefined ? {} : { promptReason: prompt.reason }),
                });
            }
            if (subPath === '/probes/answer') {
                if (method !== 'POST')
                    return sendError(res, 405, 'method-not-allowed', 'use POST /probes/answer');
                const parsed = AnswerBodySchema.safeParse(await readJsonBody(req));
                if (!parsed.success) {
                    return sendError(res, 400, 'invalid-input', parsed.error.issues.map((i) => i.message).join('; '));
                }
                const data = parsed.data;
                const goalId = deps.store.getSessionLink(data.sessionId)?.goalId;
                if (goalId === undefined) {
                    return sendError(res, 404, 'not-found', 'no linked goal found for this session');
                }
                const goal = deps.store.getGoal(goalId);
                const probe = deps.store.listProbes(goalId).find((p) => p.id === data.probeId);
                if (goal === undefined || probe === undefined) {
                    return sendError(res, 404, 'not-found', `probe "${data.probeId}" not found`);
                }
                let text = data.text?.trim() ?? '';
                if (data.option !== undefined) {
                    const chosen = probe.options?.[data.option];
                    if (chosen === undefined) {
                        return sendError(res, 400, 'invalid-input', `option index ${data.option} is out of range`);
                    }
                    if (text.length === 0)
                        text = chosen;
                }
                if (text.length === 0) {
                    return sendError(res, 400, 'invalid-input', 'answer text or valid option index is required');
                }
                const { view } = await deps.store.recordAnswer(goalId, data.probeId, {
                    text,
                    via: 'card',
                    ...(data.option === undefined ? {} : { option: data.option }),
                    at: new Date().toISOString(),
                });
                const sessionView = deps.store.goalViewForSession(data.sessionId) ?? view;
                const shouldWake = data.wake ?? true;
                const prompt = shouldWake
                    ? deps.prompt(data.sessionId, cardAnswerPromptText(probe.id, text, goal.locale))
                    : { prompted: false };
                return sendJson(res, 200, {
                    ok: true,
                    view: sessionView,
                    prompted: prompt.prompted,
                    ...(prompt.reason === undefined ? {} : { promptReason: prompt.reason }),
                });
            }
            if (subPath === '/diagnosis/end') {
                if (method !== 'POST')
                    return sendError(res, 405, 'method-not-allowed', 'use POST /diagnosis/end');
                const parsed = SessionBodySchema.safeParse(await readJsonBody(req));
                if (!parsed.success) {
                    return sendError(res, 400, 'invalid-input', parsed.error.issues.map((i) => i.message).join('; '));
                }
                const goalId = deps.store.getSessionLink(parsed.data.sessionId)?.goalId;
                if (goalId === undefined) {
                    return sendError(res, 404, 'not-found', 'no linked goal found for this session');
                }
                const view = await deps.store.endDiagnosisByLearner(goalId);
                const text = view.goal.locale === 'zh'
                    ? '我结束了诊断，请总结并起草学习路线。'
                    : 'I ended the diagnosis. Please summarize it and draft my learning route.';
                const { prompted, reason } = deps.prompt(parsed.data.sessionId, text);
                return sendJson(res, 200, { ok: true, view, prompted, ...(reason === undefined ? {} : { promptReason: reason }) });
            }
            // 导师中途停了：再叫一次，不改任何记录
            if (subPath === '/nudge') {
                if (method !== 'POST')
                    return sendError(res, 405, 'method-not-allowed', 'use POST /nudge');
                const { sessionId } = SessionBodySchema.parse(await readJsonBody(req));
                const view = deps.store.goalViewForSession(sessionId);
                if (view === undefined)
                    return sendError(res, 404, 'not-found', 'no linked goal found for this session');
                // 正忙着，或者题目刚好出来了，就不用再催
                const { prompted, reason } = deps.tutorRunning(sessionId) || view.pendingProbe !== null
                    ? { prompted: true } : deps.prompt(sessionId, view.goal.locale === 'zh' ? '请继续。' : 'Please continue.');
                return sendJson(res, 200, { ok: true, view, prompted, ...(reason === undefined ? {} : { promptReason: reason }) });
            }
            if (subPath === '/blueprint') {
                if (method !== 'GET')
                    return sendError(res, 405, 'method-not-allowed', 'use GET /blueprint');
                return sendJson(res, 200, readBlueprint(deps, url.searchParams));
            }
            if (subPath === '/blueprint/preview') {
                if (method !== 'POST')
                    return sendError(res, 405, 'method-not-allowed', 'use POST /blueprint/preview');
                return sendJson(res, 200, previewBlueprint(deps, await readJsonBody(req)));
            }
            if (subPath === '/blueprint/draft') {
                if (method !== 'POST')
                    return sendError(res, 405, 'method-not-allowed', 'use POST /blueprint/draft');
                return sendJson(res, 200, requestDraft(deps, await readJsonBody(req)));
            }
            if (subPath === '/blueprint/edit' || subPath === '/blueprint/confirm' || subPath === '/blueprint/replan') {
                if (method !== 'POST')
                    return sendError(res, 405, 'method-not-allowed', `use POST ${subPath}`);
                return sendJson(res, 200, await writeBlueprint(deps, subPath, await readJsonBody(req)));
            }
            return sendError(res, 404, 'not-found', `unknown route: ${subPath}`);
        }
        catch (error) {
            if (error instanceof BlueprintValidationError || error instanceof z.ZodError) {
                const { message, issues } = error instanceof BlueprintValidationError
                    ? error : new BlueprintValidationError(schemaIssues(error.issues));
                return sendJson(res, 400, { ok: false, error: { code: 'invalid-input', message, issues } });
            }
            if (error instanceof StoreError) {
                return sendError(res, statusForStoreError(error), error.code, error.message);
            }
            deps.log?.(`[diagnostic-tutor] request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
            return sendError(res, 500, 'internal-error', 'the request could not be completed');
        }
    });
}
export function registerHttp(server, deps) {
    return server.register({
        kind: 'prefix',
        path: API_PREFIX,
        auth: 'required',
        handler: createHttpHandler(deps),
    });
}
//# sourceMappingURL=http.js.map