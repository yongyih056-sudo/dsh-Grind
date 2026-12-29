/** 把写好的草稿换到正式位置。目标还在、里面又读不出书来（book.json 坏了）：旧的挪到一边留着，新的才放得进来。 */
import { readFile } from 'node:fs/promises';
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
//# sourceMappingURL=replace.js.map