/** 文件先放到书架旁的临时目录。只保留前 1 KiB 认格式，编号仍取原文件 SHA-256 的前 10 位。 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, open, rm, statfs, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
export class BookError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
export const MAX_BYTES = { pdf: 5 * 1024 ** 3, office: 50 * 1024 ** 2, photos: 120 * 1024 ** 2 };
/** 0.4 的聊天导入服务有公开的 limits()。旧宿主或服务不可用时用同一默认值。 */
export function hostUploadBytes(ctx) {
    try {
        const api = ctx.get('deepseekChatImport');
        const cap = api?.limits(new AbortController().signal).maxUploadBytes;
        if (cap && Number.isSafeInteger(cap) && cap > 0)
            return cap;
    }
    catch { /* 服务未挂载或当前身份读不到配置 */ }
    return MAX_BYTES.pdf;
}
export function typeOf(bytes, name) {
    const ending = /\.(docx?|pptx?)$/i.exec(name)?.[1]?.toLowerCase();
    const head = Buffer.from(bytes.subarray(0, 4)).toString('hex');
    if (head === '504b0304' || head === 'd0cf11e0')
        return ending && head === (ending.endsWith('x') ? '504b0304' : 'd0cf11e0') ? ending : null;
    return Buffer.from(bytes.subarray(0, 1024)).includes('%PDF-') ? 'pdf' : null;
}
export function diskError(error) {
    return ['ENOSPC', 'EDQUOT'].includes(error?.code ?? '') ? new BookError('no-room') : error;
}
export async function checkRoom(dir, size, space = statfs) {
    await mkdir(dir, { recursive: true });
    const { bavail, bsize } = await space(dir);
    if (bavail * bsize < size)
        throw new BookError('no-room');
}
export async function preflight(dir, expected, cap, name) {
    if (expected !== undefined) {
        if (!Number.isSafeInteger(expected) || expected < 0)
            throw new BookError('incomplete');
        if (expected > MAX_BYTES.office && /\.(docx?|pptx?)$/i.test(name))
            throw new BookError('office-size');
        if (expected > cap)
            throw new BookError('too-big');
    }
    await checkRoom(dir, expected ?? 1);
}
// Office 和照片生成的 PDF 也交路径给读书的进程。书架编号仍取转换前的原文件。
export async function keepConverted(dir, data, keep) {
    let folder;
    try {
        await checkRoom(dir, data.length);
        folder = await mkdtemp(join(dir, '.converted-'));
        const file = join(folder, 'file.pdf');
        await writeFile(file, data, { mode: 0o600 });
        return await keep(file);
    }
    catch (error) {
        throw diskError(error);
    }
    finally {
        if (folder)
            await rm(folder, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
    }
}
export async function stage(dir, input, name, expected, cap, keep) {
    let folder;
    try {
        await preflight(dir, expected, cap, name);
        folder = await mkdtemp(join(dir, '.incoming-'));
        const file = join(folder, 'upload');
        const hash = createHash('sha256');
        const head = Buffer.alloc(1024);
        let size = 0;
        const out = await open(file, 'wx', 0o600);
        try {
            for await (const chunk of input) {
                if (size < head.length)
                    head.set(chunk.subarray(0, head.length - size), size);
                size += chunk.length;
                if (size > cap)
                    throw new BookError('too-big');
                // 浏览器和本机文件都有总长度。分块传输未给长度时，每次写前再查这一块。
                if (expected === undefined)
                    await checkRoom(dir, chunk.length);
                else if (size > expected)
                    throw new BookError('incomplete');
                if (size > MAX_BYTES.office && typeOf(head, name) !== 'pdf')
                    throw new BookError('office-size');
                if (size >= head.length && size - chunk.length < head.length && !typeOf(head, name))
                    throw new BookError('type');
                hash.update(chunk);
                await out.writeFile(chunk);
            }
        }
        finally {
            await out.close();
        }
        if (expected !== undefined && size !== expected)
            throw new BookError('incomplete');
        const type = typeOf(head.subarray(0, size), name);
        if (!type)
            throw new BookError('type');
        return await keep({ file, type, id: 'b' + hash.digest('hex').slice(0, 10) });
    }
    catch (error) {
        throw diskError(error);
    }
    finally {
        if (folder)
            await rm(folder, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
    }
}
//# sourceMappingURL=upload.js.map