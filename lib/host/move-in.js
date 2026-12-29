/**
 * 以前开的课用的是 DSH 左栏里的普通对话。这里把它们搬进课自己的对话：
 *
 *   1. 用宿主自己的分叉接口（rc.5 `session.fork`；0.4 起它只抄成普通对话，要抄成 `side` 得用 `forkSession`）把整段对话抄一份，左栏不列它；
 *   2. 原来的记录存成一个备份文件，再把课、板书、小测、回顾换到新编号下（`Study.carry`）；
 *   3. 原来的对话归档，不删，学习者在左栏的筛选里还找得到。
 *
 * 哪一步没成，原来的课都原样能用，下次启动再试。收起来的、删掉的、学习者自己归档过的不搬。
 */
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { openRoomAt } from './room.js';
const NEEDS = ['sessionController', 'sessionPersistence', 'workspaceRegistry'];
/** 主页最多等这么久。没搬完也先给看，旧课照样打得开。 */
const WAIT_MS = 5000;
const folder = () => join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'diagnostic-tutor', 'moved');
const backupOf = (sessionId) => join(folder(), `${sessionId}.json`);
/** 课真的删掉时，搬家时存的备份也不留。 */
export const forgetBackup = (sessionId) => rm(backupOf(sessionId), { force: true });
export class MoveIn {
    ctx;
    study;
    running;
    #work = Promise.resolve();
    constructor(ctx, study, running) {
        this.ctx = ctx;
        this.study = study;
        this.running = running;
    }
    start() {
        this.#work = this.study.settleCarried().catch((error) => { this.#warn('finish an earlier move', error); });
        this.ctx.inject([...NEEDS], (scope) => {
            const host = Object.fromEntries(NEEDS.map((name) => [name, scope.get(name)]));
            this.#work = this.#work.then(() => this.#all(host));
        });
    }
    /** 主页列课以前先等一等，免得列出来的编号马上就换掉。 */
    settled() {
        let timer;
        return Promise.race([this.#work, new Promise((resolve) => { timer = setTimeout(resolve, WAIT_MS); })]).finally(() => clearTimeout(timer));
    }
    async #all(host) {
        for (const { sessionId, away, deletedAt } of this.study.topics()) {
            if (away || deletedAt || this.running(sessionId))
                continue;
            try {
                await this.#one(host, sessionId);
            }
            catch (error) {
                this.#warn(`move ${sessionId}`, error);
            }
        }
    }
    async #one({ sessionController, sessionPersistence, workspaceRegistry }, from) {
        if (workspaceRegistry.archivedSessionIds.includes(from))
            return;
        const header = (await sessionPersistence.stat(from))?.header;
        if (!header || header.origin !== undefined)
            return;
        const copied = sessionController.forkSession
            ? sessionController.forkSession(from, () => ({ cut: { kind: 'latest-completed-turn' }, meta: { origin: 'side' } }))
            : sessionController.fork({ sessionId: from, origin: 'side' });
        const to = await copied.then(({ sessionId }) => sessionId, (error) => {
            // 一轮都没说完的对话没什么可抄，给它一个空的
            if (error.code === 'session/fork-unavailable' && header.cwd !== undefined)
                return openRoomAt(this.ctx, header.cwd);
            throw error;
        });
        await this.study.carry(from, to, async (rows) => {
            await mkdir(folder(), { recursive: true });
            // 先写旁边再换名：写到一半断了，也不会留下半截备份
            const draft = `${backupOf(to)}.part`;
            await writeFile(draft, JSON.stringify({ from, to, at: new Date().toISOString(), rows }), { mode: 0o600 });
            await rename(draft, backupOf(to));
        });
        await workspaceRegistry.archiveSession(from);
    }
    #warn(what, error) { this.ctx.logger.warn(`[diagnostic-tutor] could not ${what}: ${String(error)}`); }
}
//# sourceMappingURL=move-in.js.map