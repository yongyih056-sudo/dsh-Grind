/** 只查本版白板附带的物件。请求参数永远不拼成路径。 */
import { subjects } from '../../model/lecture/labs/catalog.js';
import { readFile } from 'node:fs/promises';
const files = {
    ...Object.fromEntries(Object.entries(subjects).map(([k, v]) => [k, v.art ?? []])),
    buoyancy: ['physics/block', 'physics/mass'],
    spring: ['physics/block'],
    collision: ['physics/cart', 'physics/wheel'],
    motion: ['physics/cart', 'physics/wheel'],
    pulley: ['physics/wheel'],
    orbit: ['physics/satellite'],
};
const assets = new Map(Object.values(files).flat().map(file => [file, new URL(`../../lab-art/${file}.webp`, import.meta.url)]));
const COVERS = new Set(['ai', 'art', 'astronomy', 'biology', 'business', 'chemistry', 'code', 'economy', 'engineering', 'geography', 'hardware', 'history', 'language', 'law', 'life', 'math', 'medicine', 'music', 'network', 'other', 'philosophy', 'physics', 'psychology', 'sport', 'stats']);
/** 主题封面按需取，不塞进启动包。 */
export async function coverUrl(name) {
    if (!COVERS.has(name))
        return;
    try {
        const data = await readFile(new URL(`../../art/${name}.webp`, import.meta.url));
        return `data:image/webp;base64,${data.toString('base64')}`;
    }
    catch {
        return undefined;
    }
}
export async function artUrl(name) {
    const path = assets.get(name);
    if (!path)
        return;
    try {
        const data = await readFile(path);
        return `data:image/webp;base64,${data.toString('base64')}`;
    }
    catch {
        return undefined;
    } // 缺图时白板自带的形状还在。
}
export async function illustrations(models) {
    const out = {};
    for (const file of new Set(models.flatMap(k => Object.hasOwn(files, k) ? files[k] : []))) {
        const url = await artUrl(file);
        if (url)
            out[file] = url;
    }
    return out;
}
//# sourceMappingURL=art.js.map