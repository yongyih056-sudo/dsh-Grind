export class SaveError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
const FOLDER = { zh: '学习笔记', en: 'Study notes' };
const TRIES = 50;
/** 只新建，已经有了就别写。 */
const ONLY_NEW = { kind: 'createIfAbsent' };
const codeOf = (error) => error?.code;
/**
 * 0.4.1 起要连新文件的权限一起交，照以前那样写，它没动文件就先报 `FS_INVALID_ARGUMENT`，这时换新写法。
 * 不能反过来先试新写法：以前的 DSH 看不懂，会当成「随便写」，把同名的盖掉。
 */
const writeNew = (files, target, text, policy) => files.writeText(target, text, ONLY_NEW, undefined, policy).catch((error) => {
    if (codeOf(error) !== 'FS_INVALID_ARGUMENT')
        throw error;
    return files.writeText(target, text, { createMode: 0o644, expected: ONLY_NEW }, undefined, policy);
});
/** 主题是学习者随便写的，去掉文件名里不能用的字。 */
export function fileName(topic) {
    const name = topic.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^[.\s]+/, '').slice(0, 60).trim();
    return name || 'notes';
}
export async function saveNotes(ctx, sessionId, topic, locale, text) {
    const session = ctx.get('agents')?.get(sessionId)?.session;
    const cwd = session?.header?.cwd;
    const find = (name) => ctx.get(name);
    const files = find('fs');
    if (!session || !cwd || !files)
        throw new SaveError('no-workspace');
    const policy = find('sandboxPolicy')?.resolve({ session });
    if (policy?.mode === 'read-only')
        throw new SaveError('read-only');
    try {
        for (let no = 1; no <= TRIES; no += 1) {
            const path = `${FOLDER[locale]}/${fileName(topic)}${no === 1 ? '' : ` ${no}`}.md`;
            const target = await files.resolve(path, { cwd });
            if (await files.stat(target))
                continue;
            try {
                await writeNew(files, target, text, policy);
                return path;
            }
            catch (error) {
                // 刚好被别人抢先建了同名的：换下一个编号，不让整次保存失败
                if (codeOf(error) === 'FS_ALREADY_EXISTS')
                    continue;
                throw error;
            }
        }
    }
    catch (error) {
        if (codeOf(error) === 'FS_SANDBOX_DENIED')
            throw new SaveError('read-only');
        ctx.logger.warn(`[diagnostic-tutor] could not save the notes: ${String(error)}`);
    }
    throw new SaveError('failed');
}
//# sourceMappingURL=save-notes.js.map