/** 把写好的草稿换到正式位置。目标还在、里面又读不出书来（book.json 坏了）：旧的挪到一边留着，新的才放得进来。 */
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { move } from './move.js';
export async function replaceBroken(draft, target, dir, id) {
    try {
        await move(draft, target);
    }
    catch (error) {
        const readable = await readFile(join(target, 'book.json'), 'utf8').then((text) => { try {
            JSON.parse(text);
            return true;
        }
        catch {
            return false;
        } }, () => false);
        if (readable)
            throw error;
        await move(target, join(dir, `.${id}.broken-${Date.now()}`));
        await move(draft, target);
    }
}
/** 同一个文件按调用顺序一份一份换：先画的页不会被后到的旧图盖回去，草稿名每次不一样。 */
export class Writer {
    #queues = new Map();
    put(file, data) {
        const next = (this.#queues.get(file) ?? Promise.resolve()).then(async () => {
            const draft = `${file}.${process.pid}.${randomUUID()}.new`;
            await writeFile(draft, data);
            await move(draft, file);
        });
        const settled = next.catch(() => undefined).finally(() => { if (this.#queues.get(file) === settled)
            this.#queues.delete(file); });
        this.#queues.set(file, settled);
        return next;
    }
}
//# sourceMappingURL=replace.js.map