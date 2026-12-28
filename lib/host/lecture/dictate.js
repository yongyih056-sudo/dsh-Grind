import { RateLimiter } from '../limits.js';
import { guarded } from '../trust-fence.js';
import { hostKeys } from './speech.js';
export const HEAR_PREFIX = '/diagnostic-tutor/hear';
const ENDPOINT = 'https://api.deepseek.com/v1/tools/asr';
const TIMEOUT_MS = 60_000;
/** 16 千赫、单声道、16 位，两分钟。 */
const RATE = 16_000;
const MAX_SECONDS = 120;
export const MAX_AUDIO = 44 + RATE * 2 * MAX_SECONDS;
export class HearError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
const READY = new Set(['ready', 'standby', 'waking']);
const TROUBLE = { 'sign-in-required': 'no-account', 'api-key-invalid': 'no-account', 'quota-exceeded': 'no-balance', 'rate-limited': 'busy', 'service-unavailable': 'busy', timeout: 'busy', 'invalid-audio': 'bad-audio' };
const STATUS = { 400: 'bad-audio', 401: 'no-account', 402: 'no-balance', 413: 'bad-audio', 429: 'busy', 503: 'busy', 504: 'busy' };
const wayOf = ({ location }) => (location === 'host-local' ? 'local' : 'cloud');
export class Dictation {
    keys;
    service;
    send;
    constructor(keys, service, send = fetch) {
        this.keys = keys;
        this.service = service;
        this.send = send;
    }
    /** 现在能走哪几条路，最合适的排前面。 */
    async ways() {
        const { providers, only } = this.#own();
        const own = providers.map(wayOf);
        // 学习者在宿主里点名要本机转，就只认本机的
        const direct = only !== 'local' && !own.includes('cloud') && (await this.keys.ready().catch(() => false));
        const ways = [...new Set([...own, ...(direct ? ['cloud'] : [])])];
        // 本机的不花钱、不上传，排前面；宿主里点名要云端的，云端排前面
        ways.sort((a, b) => Number(b === (only ?? 'local')) - Number(a === (only ?? 'local')));
        return ways.length > 0 ? { ways } : { ways, lack: only === 'local' ? 'unprepared' : 'no-account' };
    }
    /** 转一段。界面说了走哪条路，就只走那一条。 */
    async text(audio, way, language) {
        if (!isSpeechWav(audio))
            throw new HearError('bad-audio');
        const signal = AbortSignal.timeout(TIMEOUT_MS);
        const service = this.service();
        const own = this.#own().providers.find((one) => wayOf(one) === way);
        if (service && own) {
            try {
                const spec = service.resolve({ audio, providerId: own.id, language: own.languages.includes(language) ? language : 'auto' });
                return (await service.transcribe(spec, signal)).text.trim();
            }
            catch (error) {
                throw new HearError(TROUBLE[String(error?.code)] ?? 'failed');
            }
        }
        if (way === 'local')
            throw new HearError('failed');
        return this.#ask(audio, signal);
    }
    /** 宿主自带的、现在就能用的几条路。`only`：学习者在宿主里点名要的那一种。 */
    #own() {
        try {
            const shot = this.service()?.snapshot();
            if (!shot)
                return { providers: [] };
            const { providers, selection: { mode, providerId } } = shot;
            const chosen = mode === 'explicit' ? providers.find(({ id }) => id === providerId) : undefined;
            const ready = providers.filter(({ preparation }) => READY.has(preparation.phase));
            if (!chosen)
                return { providers: ready };
            const only = wayOf(chosen);
            return { providers: only === 'local' ? ready.filter((one) => one.id === chosen.id) : [...ready.filter((one) => one.id === chosen.id), ...ready.filter((one) => one.id !== chosen.id)], only };
        }
        catch {
            return { providers: [] };
        }
    }
    async #ask(audio, signal) {
        const key = await this.keys.key();
        if (!key)
            throw new HearError('no-account');
        try {
            const form = new FormData();
            form.append('file', new Blob([new Uint8Array(audio)], { type: 'audio/wav' }), 'speech.wav');
            const reply = await this.send(ENDPOINT, { method: 'POST', redirect: 'error', signal, headers: { authorization: `Bearer ${key}` }, body: form });
            if (!reply.ok)
                throw new HearError(STATUS[reply.status] ?? 'failed');
            const { text } = (await reply.json());
            if (typeof text !== 'string')
                throw new HearError('failed');
            return text.trim();
        }
        catch (error) {
            // 原来的错误里可能带着请求头，不往外传
            throw error instanceof HearError ? error : new HearError('failed');
        }
    }
}
/** 只收界面录出来的那一种：16 千赫、单声道、16 位的 WAV，不超过两分钟。 */
export function isSpeechWav(wav) {
    return wav.length > 44 && wav.length <= MAX_AUDIO && wav.length % 2 === 0
        && wav.toString('latin1', 0, 4) === 'RIFF' && wav.toString('latin1', 8, 16) === 'WAVEfmt ' && wav.toString('latin1', 36, 40) === 'data'
        && wav.readUInt16LE(20) === 1 && wav.readUInt16LE(22) === 1 && wav.readUInt32LE(24) === RATE && wav.readUInt16LE(34) === 16 && wav.readUInt32LE(40) === wav.length - 44;
}
async function readAudio(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_AUDIO)
            return undefined;
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}
export function createHearHandler(dictation) {
    const json = (res, status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)); };
    const limiter = new RateLimiter(60, 60_000);
    return guarded(async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const route = `${req.method ?? 'GET'} ${url.pathname.replace(HEAR_PREFIX, '')}`;
        if (route === 'GET /state')
            return json(res, 200, { ok: true, ...(await dictation.ways()) });
        if (route !== 'POST /text')
            return json(res, 404, { ok: false, error: { code: 'not-found' } });
        if (!limiter.allow('text'))
            return json(res, 429, { ok: false, error: { code: 'rate-limited' } });
        const way = url.searchParams.get('way');
        const audio = way === 'local' || way === 'cloud' ? await readAudio(req) : undefined;
        if (!audio)
            return json(res, 400, { ok: false, error: { code: 'bad-audio' } });
        try {
            json(res, 200, { ok: true, text: await dictation.text(audio, way, url.searchParams.get('lang') === 'en' ? 'en' : 'zh') });
        }
        catch (error) {
            json(res, 502, { ok: false, error: { code: error instanceof HearError ? error.code : 'failed' } });
        }
    });
}
export const registerHearHttp = (ctx, server) => server.register({ kind: 'prefix', path: HEAR_PREFIX, auth: 'required', handler: createHearHandler(new Dictation(hostKeys(ctx), () => ctx.get('speechToText'))) });
//# sourceMappingURL=dictate.js.map