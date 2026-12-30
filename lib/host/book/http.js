/** 界面放资料、看书页用的接口。 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';
import { z } from 'zod';
import { isPaged } from '../../model/book/formats.js';
import { BOOK_ID } from '../../model/book/types.js';
import { guarded } from '../trust-fence.js';
import { BookError, MAX_BYTES, MOST_PHOTOS } from './shelf.js';
export const BOOK_PREFIX = '/diagnostic-tutor/book';
const Forget = z.object({ id: z.string().regex(BOOK_ID) });
const Import = z.object({ path: z.string().min(1).max(1000) });
const Check = z.object({ size: z.number().int().nonnegative(), name: z.string().max(1000) });
const PageNumber = z.number().int().positive();
const Chosen = z.array(z.tuple([PageNumber, PageNumber]).refine(([a, b]) => a <= b)).min(1).max(300);
const Word = z.string().min(1).max(200);
/** 学习者点了头：请谁认、认哪几张。 */
const Read = z.object({ picks: Chosen.optional(), id: z.string().regex(BOOK_ID), from: z.number().int().min(1), to: z.number().int().min(1), by: z.union([z.literal('mac'), z.object({ provider: Word, model: Word, name: Word })]) });
/** 几张照片按 `sizes` 收：先开好一块总大小的内存边收边填，不再攒一堆再拼一遍。 */
async function photosOf(req, sizes, most) {
    const total = sizes.reduce((sum, size) => sum + size, 0);
    if (sizes.length === 0 || sizes.length > MOST_PHOTOS || !sizes.every((size) => Number.isInteger(size) && size > 0) || total > most)
        return undefined;
    const all = Buffer.allocUnsafe(total);
    let at = 0;
    let seen = 0;
    for await (const chunk of req) {
        seen += chunk.length;
        if (seen > most)
            throw new BookError('too-big');
        // 比说好的张数多出来的部分不收，最后对不上就按格式不对退回去
        if (at + chunk.length > total)
            continue;
        chunk.copy(all, at);
        at += chunk.length;
    }
    if (at !== total)
        return undefined;
    const out = [];
    let from = 0;
    for (const size of sizes) {
        out.push(all.subarray(from, from + size));
        from += size;
    }
    return out;
}
async function bytesOf(req, most) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > most)
            throw new BookError('too-big');
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}
/** `used`：有没有哪门课还带着这一份。带着的不删。 */
export function createBookHandler({ books, scans, used, uploadBytes = () => MAX_BYTES.pdf }) {
    const json = (res, status, body, cache = 'no-store') => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', cache); res.end(JSON.stringify(body)); };
    const fail = (res, status, code) => json(res, status, { ok: false, error: { code } });
    const plain = async (req, schema) => { try {
        return schema.safeParse(JSON.parse((await bytesOf(req, 8192)).toString('utf8'))).data;
    }
    catch {
        return undefined;
    } };
    /** 收下以后先把封面画好，学习者马上就看得到。 */
    const added = async (res, work) => {
        const book = await work;
        void books.draw(book.id, [1]);
        json(res, 200, { ok: true, book });
    };
    return guarded(async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const route = `${req.method ?? 'GET'} ${url.pathname.replace(BOOK_PREFIX, '')}`;
        const id = url.searchParams.get('id') ?? '';
        try {
            switch (route) {
                case 'POST /check': {
                    const info = await plain(req, Check);
                    if (!info)
                        return fail(res, 400, 'invalid-input');
                    await books.check(info.size, uploadBytes(), info.name);
                    return json(res, 200, { ok: true });
                }
                case 'POST /add': {
                    const size = req.headers['content-length'];
                    const input = req.iterator({ destroyOnReturn: false });
                    return await added(res, books.receive(input, url.searchParams.get('name') ?? '', size === undefined ? undefined : Number(size), uploadBytes()));
                }
                // 几张照片接在一起送来，`sizes` 写着每张多大
                case 'POST /photos': {
                    const sizes = (url.searchParams.get('sizes') ?? '').split(',').map(Number);
                    const photos = await photosOf(req, sizes, Math.min(MAX_BYTES.photos, uploadBytes()));
                    if (!photos)
                        return fail(res, 400, 'invalid-input');
                    return await added(res, books.addPhotos(photos, url.searchParams.get('name') ?? ''));
                }
                // 学习者在 DSH 里正看着这个文件，点了「学这份」
                case 'POST /import': {
                    const path = (await plain(req, Import))?.path;
                    if (path === undefined || !isAbsolute(path))
                        return fail(res, 400, 'invalid-input');
                    const info = await stat(path).catch(() => undefined);
                    if (!info?.isFile())
                        return fail(res, 404, 'not-found');
                    if (!isPaged(path))
                        throw new BookError('type');
                    const stream = createReadStream(path, { highWaterMark: 256 * 1024 });
                    try {
                        return await added(res, books.receive(stream, basename(path), info.size, uploadBytes()));
                    }
                    finally {
                        stream.destroy();
                    }
                }
                // 以前放过的，换一章接着学时不用再放一次
                case 'GET /list': return json(res, 200, { ok: true, books: (await books.list()).slice(0, 12).map((book) => ({ ...book, used: used(book.id) })) });
                case 'POST /progress': {
                    const wanted = await plain(req, Forget.extend({ state: z.enum(['reading', 'paused']), picks: Chosen.optional() }));
                    if (!wanted)
                        return fail(res, 400, 'invalid-input');
                    const book = await books.progress(wanted.id, wanted.state, wanted.picks);
                    return book ? json(res, 200, { ok: true, book }) : fail(res, 404, 'not-found');
                }
                case 'GET /one': {
                    await books.progress(id);
                    const found = await scans.look(id);
                    return found ? json(res, 200, { ok: true, ...found }) : fail(res, 404, 'not-found');
                }
                // 学习者说这一份是论文，程序原来没看出来：照论文拆一遍给他看
                case 'GET /article': {
                    const own = await books.article(id);
                    return own ? json(res, 200, { ok: true, article: own.found }) : fail(res, 404, 'not-found');
                }
                // 扫描的页请谁认：他选的模型看不看得了图，看不了还能换谁
                case 'GET /eyes': return json(res, 200, { ok: true, ways: await scans.ways() });
                case 'POST /scan': {
                    const wanted = await plain(req, Read);
                    if (!wanted)
                        return fail(res, 400, 'invalid-input');
                    const found = await scans.start(wanted.id, wanted.by, wanted.from, wanted.to, wanted.picks);
                    return found ? json(res, 200, { ok: true, ...found }) : fail(res, 404, 'not-found');
                }
                case 'POST /halt': {
                    const wanted = await plain(req, Forget);
                    if (!wanted)
                        return fail(res, 400, 'invalid-input');
                    await scans.halt(wanted.id);
                    const book = await books.get(wanted.id);
                    return book ? json(res, 200, { ok: true, book }) : fail(res, 404, 'not-found');
                }
                case 'GET /page': {
                    const no = Number(url.searchParams.get('no'));
                    const page = await books.page(id, no);
                    if (!page)
                        return fail(res, 404, 'not-found');
                    const png = await books.picture(id, no);
                    // 编号由内容定，这一页不会变；图没画出来的下次再试，要照着图认字的认完就变了
                    const still = png !== undefined && !(await books.get(id))?.scan?.all.includes(no);
                    return json(res, 200, { ok: true, page, src: png ? `data:image/png;base64,${png.toString('base64')}` : null }, still ? 'private, max-age=31536000, immutable' : 'no-store');
                }
                case 'POST /forget': {
                    const wanted = await plain(req, Forget);
                    if (!wanted)
                        return fail(res, 400, 'invalid-input');
                    const kept = used(wanted.id);
                    if (!kept) {
                        await scans.halt(wanted.id);
                        await books.remove(wanted.id);
                    }
                    return json(res, 200, { ok: true, kept });
                }
                default: return fail(res, 404, 'not-found');
            }
        }
        catch (error) {
            req.resume();
            fail(res, error instanceof BookError ? 422 : 500, error instanceof BookError ? error.code : 'failed');
        }
    });
}
export const registerBookHttp = (server, side) => server.register({ kind: 'prefix', path: BOOK_PREFIX, auth: 'required', handler: createBookHandler(side) });
//# sourceMappingURL=http.js.map