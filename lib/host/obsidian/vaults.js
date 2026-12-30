/**
 * 这台电脑上有哪些 Obsidian 库：读 Obsidian 自己的 obsidian.json。只读，从不写——Obsidian 开着的时候会随时重写这个文件。
 * 文件里没有的，界面上还可以让学习者自己填一个文件夹路径。
 */
import { readFile } from 'node:fs/promises';
import { homedir, platform } from 'node:os';
import { basename, join } from 'node:path';
/** Obsidian 放库列表的文件，三个系统放的地方不一样。 */
export function obsidianConfigPath(env = process.env, os = platform(), home = homedir()) {
    if (os === 'darwin')
        return join(home, 'Library', 'Application Support', 'obsidian', 'obsidian.json');
    if (os === 'win32')
        return join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'obsidian', 'obsidian.json');
    return join(env.XDG_CONFIG_HOME || join(home, '.config'), 'obsidian', 'obsidian.json');
}
/** 读得到的库，最近打开的排前面。文件没有、坏了、格式不认，都当没有。 */
export async function listVaults(file = obsidianConfigPath()) {
    let raw;
    try {
        raw = await readFile(file, 'utf8');
    }
    catch {
        return [];
    }
    try {
        const vaults = JSON.parse(raw).vaults;
        if (typeof vaults !== 'object' || vaults === null)
            return [];
        return Object.entries(vaults).flatMap(([id, one]) => typeof one?.path === 'string' && one.path.length > 0 ? [{ id, name: basename(one.path) || one.path, path: one.path, open: one.open === true }] : []).sort((a, b) => Number(b.open) - Number(a.open) || a.name.localeCompare(b.name));
    }
    catch {
        return [];
    }
}
//# sourceMappingURL=vaults.js.map