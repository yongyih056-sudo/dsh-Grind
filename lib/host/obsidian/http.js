/**
 * Obsidian 的库：找得到哪些库、列一个文件夹里的笔记、把一篇笔记或一个文件夹读成一份资料。
 *
 * - 只读库里的文件，从不写回去。点开头的文件和文件夹（.obsidian、.trash）不碰。
 * - 读完的字进书架，和课本同一条路。编号按内容算，笔记改了再导一次就是新的一份。
 * - 双链、属性、callout 在 ./markdown.ts 预处理，公式和代码里的字不动；读成资料走现有的 book/notes.ts。
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { z } from 'zod';
import { textBook } from '../book/notes.js';
import { BookError, MAX_BYTES } from '../book/upload.js';
import { guarded } from '../trust-fence.js';
import { prepareNote } from './markdown.js';
import { listVaults } from './vaults.js';
export const OBSIDIAN_PREFIX = '/diagnostic-tutor/obsidian';
/** 一次最多读几篇。 */
export const MOST_NOTES = 200;
/** 最多去掉开头这么多行。 */
export const MOST_DROP = 5000;
/** 请求体上限：200 个长文件名加路径也就几十 KB，留到 256 KB 绰绰有余。 */
const MOST_BODY = 256 * 1024;
/** 按读出来的字算编号，和书架放 .md 的算法一样：笔记改了再导一次就是新的一份。 */
export const notesId = (text) => `b${createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 10)}`;
const hidden = (name) => name.startsWith('.');
/** 用固定的排序语言，不跟机器的系统语言走：同一批笔记在哪台机器上列出来的顺序都一样。 */
const byName = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
const slash = (path) => path.split(sep).join('/');
/** 这个路径属于哪个库：往上找有 .obsidian 的那一层。找不到就不说库，路径照原样。 */
export async function vaultOf(path) {
    const full = resolve(path);
    let dir = full;
    for (let up = 0; up < 64; up++) {
        if (await stat(join(dir, '.obsidian')).then((info) => info.isDirectory(), () => false))
            return { vault: basename(dir) || dir, path: slash(relative(dir, full)) || '.' };
        const parent = dirname(dir);
        if (parent === dir)
            break;
        dir = parent;
    }
    return { vault: '', path: full };
}
async function listFolder(dir) {
    const out = [];
    for (const one of await readdir(dir, { withFileTypes: true })) {
        if (hidden(one.name))
            continue;
        const full = join(dir, one.name);
        if (one.isDirectory())
            out.push({ name: one.name, path: full, kind: 'folder', bytes: undefined });
        else if (one.isFile() && /\.md$/i.test(one.name))
            out.push({ name: one.name, path: full, kind: 'note', bytes: (await stat(full)).size });
    }
    return out.sort((a, b) => (a.kind === b.kind ? byName(a.name, b.name) : a.kind === 'folder' ? -1 : 1));
}
/** 文件夹里的笔记，按路径排好。点开头的不要；`only` 给了就只要这几篇（从文件夹起写）。 */
async function notesIn(dir, only) {
    // 点了名的就按名字直接找，不再把整个文件夹走一遍
    if (only !== undefined) {
        const root = resolve(dir);
        const picked = [];
        for (const rel of only) {
            if (rel.split(/[\/]/).some((part) => part === '' || part.startsWith('.')))
                continue;
            const full = resolve(root, rel);
            if (!full.startsWith(root + sep) || !/\.md$/i.test(full))
                continue;
            if (await stat(full).then((info) => info.isFile(), () => false))
                picked.push(full);
        }
        return picked.sort((a, b) => byName(a, b));
    }
    const found = [];
    // 找到的比上限多一条就停：不为了报错把整棵树走完（像 C:\Windows 这样的文件夹要走几分钟）
    const walk = async (at) => {
        if (found.length > MOST_NOTES)
            return;
        const entries = await readdir(at, { withFileTypes: true }).catch(() => undefined);
        if (!entries)
            return;
        for (const one of entries) {
            if (hidden(one.name))
                continue;
            const full = join(at, one.name);
            if (one.isDirectory())
                await walk(full);
            else if (one.isFile() && /\.md$/i.test(one.name))
                found.push(full);
            if (found.length > MOST_NOTES)
                return;
        }
    };
    await walk(dir);
    return found.sort((a, b) => byName(a, b));
}
/** 逐篇预处理：没有字的跳过。先看大小再读：几百 MB 的笔记一口气读进来会把宿主撑爆。 */
async function load(files, drop) {
    const notes = [];
    let total = 0;
    for (const file of files) {
        const info = await stat(file);
        if (info.size > MAX_BYTES.text - total)
            throw new BookError('heavy');
        total += info.size;
        const note = prepareNote(await readFile(file, 'utf8'), { drop, fallback: basename(file).replace(/\.md$/i, '') || file });
        if (note)
            notes.push(note);
    }
    return notes;
}
const List = z.object({ path: z.string().min(1).max(4096) });
const Import = z.object({ path: z.string().min(1).max(4096), drop: z.number().int().min(0).max(MOST_DROP).optional(), picks: z.array(z.string().min(1).max(1024)).max(MOST_NOTES).optional() });
const TOO_BIG = Symbol('too-big');
async function bodyOf(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        chunks.push(chunk);
        if ((size += chunk.length) > MOST_BODY)
            return TOO_BIG;
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }
    catch {
        return undefined;
    }
}
export function createObsidianHandler({ books, now = () => new Date() }) {
    const json = (res, status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)); };
    const fail = (res, status, code) => json(res, status, { ok: false, error: { code } });
    return guarded(async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const path = url.pathname.replace(OBSIDIAN_PREFIX, '') || '/';
        try {
            switch (`${req.method ?? 'GET'} ${path}`) {
                case 'GET /vaults': return json(res, 200, { ok: true, vaults: await listVaults() });
                case 'POST /list': {
                    const body = await bodyOf(req);
                    if (body === TOO_BIG)
                        return fail(res, 413, 'body-too-big');
                    const wanted = List.safeParse(body);
                    if (!wanted.success || !isAbsolute(wanted.data.path))
                        return fail(res, 400, 'invalid-input');
                    const info = await stat(wanted.data.path).catch(() => undefined);
                    if (!info?.isDirectory())
                        return fail(res, 422, 'not-found');
                    const parent = dirname(wanted.data.path);
                    return json(res, 200, { ok: true, ...(await vaultOf(wanted.data.path)), path: wanted.data.path, parent: parent === wanted.data.path ? undefined : parent, entries: await listFolder(wanted.data.path) });
                }
                case 'POST /import': {
                    const body = await bodyOf(req);
                    if (body === TOO_BIG)
                        return fail(res, 413, 'body-too-big');
                    const wanted = Import.safeParse(body);
                    if (!wanted.success || !isAbsolute(wanted.data.path))
                        return fail(res, 400, 'invalid-input');
                    const { path: at, drop = 0, picks } = wanted.data;
                    const info = await stat(at).catch(() => undefined);
                    if (!info)
                        return fail(res, 422, 'not-found');
                    const one = info.isFile();
                    if (one && !/\.md$/i.test(at))
                        return fail(res, 422, 'not-notes');
                    const files = one ? [at] : await notesIn(at, picks);
                    if (files.length === 0)
                        return fail(res, 422, 'not-notes');
                    if (files.length > MOST_NOTES)
                        return fail(res, 422, 'too-many');
                    const notes = await load(files, drop);
                    if (notes.length === 0)
                        return fail(res, 422, 'empty');
                    const name = one ? notes[0].title : (basename(at).replace(/[\p{Cc}]/gu, '').trim().slice(0, 120) || 'notes');
                    const text = `${notes.map((note) => note.body).join('\n\n')}\n`;
                    const bytes = new TextEncoder().encode(text);
                    // 交给现成的 textBook 读行、分页、排章；名字不带后缀只给卡片看
                    const { book, pages } = textBook(bytes, notesId(text), `${name}.md`, now());
                    const kept = await books.adopt({ book: { ...book, name }, pages });
                    return json(res, 200, { ok: true, book: kept });
                }
                default: return fail(res, 404, 'not-found');
            }
        }
        catch (error) {
            if (res.writableEnded)
                return;
            if (error instanceof BookError)
                return fail(res, 422, error.code);
            if (error?.code === 'ENOENT')
                return fail(res, 422, 'not-found');
            fail(res, 500, 'failed');
        }
    });
}
export const registerObsidianHttp = (server, deps) => server.register({ kind: 'prefix', path: OBSIDIAN_PREFIX, auth: 'required', handler: createObsidianHandler(deps) });
//# sourceMappingURL=http.js.map