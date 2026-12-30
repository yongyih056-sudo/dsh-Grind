/**
 * 私有版不检查更新，也不从任何公开源安装：只报当前版本，不给更新按钮。
 * 接口形状照旧，`http-study` 的 `/update` 和主页「设置」不用改。
 */
import { readFileSync } from 'node:fs';
const ownVersion = () => JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
export const hostUpdates = (_ctx) => {
    const view = async () => ({ current: ownVersion(), latest: null, phase: 'idle', able: false });
    return { view, start: view };
};
//# sourceMappingURL=update.js.map