/**
 * 每个对话现在处在哪种模式：一门课，或者更早版本留下的教学（白板讲课）、复习考试（诊断）。
 *
 * - 几套规则互相矛盾，所以导师同一时间只拿到一套规则和工具，由 `active()` 决定。
 * - 切换时导师可能正忙。那一轮还按原来的规则做完，下一轮才换，免得备了一半的课或判了一半的题作废。
 * - 哪边都没有记录的对话没有模式，就是普通对话。删掉的主题也一样，直到学习者把它放回来。
 */
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain';
import { localDay } from '../model/course/types.js';
import { isDone } from '../model/done.js';
import { daysKept } from '../model/kept.js';
import { arranged, StudyRecordSchema, summarizeTopic } from '../model/study.js';
/** 宿主自带的提问工具会绕开学习记录，这两种模式里不让用，告诉导师该用什么。 */
export const ASK_INSTEAD = {
    course: 'Use course_ask before planning and course_quiz after a lesson.',
    review: 'Use ordinary chat for background and tutor_ask for diagnostic questions in this learning session.',
};
export const STUDY_DOMAIN_NAME = 'dtstudy';
const studyDomain = defineDomain({
    name: STUDY_DOMAIN_NAME,
    version: 1,
    layout: 'per-record',
    invalidRecords: 'backup-and-skip',
    tables: { sessions: domainTable(StudyRecordSchema) },
});
export class Study {
    domain;
    sides;
    /** 已经切换、还没写进磁盘的记录也要马上算数。 */
    #records = new Map();
    /** 切换时导师正忙的对话：这一轮结束前仍按这里的模式。 */
    #busyWith = new Map();
    /** 正在跑的这一轮是课里的事。 */
    #ours = new Set();
    /** 同一个会话的迁移/删除排队执行，避免和并发的搬移互相踩。 */
    #locks = new Map();
    constructor(domain, sides) {
        this.domain = domain;
        this.sides = sides;
        for (const [id, record] of domain.table('sessions').entries())
            this.#records.set(id, record);
    }
    close() { return this.domain.close(); }
    #withLock(ids, task) {
        const unique = [...new Set(ids)];
        const previous = unique.map((id) => this.#locks.get(id) ?? Promise.resolve());
        const run = Promise.all(previous).then(() => task());
        const settled = run.catch(() => undefined);
        for (const id of unique)
            this.#locks.set(id, settled);
        return run.finally(() => { for (const id of unique)
            if (this.#locks.get(id) === settled)
                this.#locks.delete(id); });
    }
    has(sessionId, mode) {
        if (mode === 'course')
            return this.sides.course?.has(sessionId) === true;
        return mode === 'teach' ? this.sides.lecture?.has(sessionId) === true : this.sides.tutor.getSessionLink(sessionId) !== undefined;
    }
    /** 学习者选的模式。合并以前的旧记录没有选过，有哪边就是哪边。 */
    mode(sessionId) { return this.gone(sessionId) ? undefined : this.#modeOf(sessionId); }
    /** 学习者删掉了，还没到真的没有的那一天。 */
    gone(sessionId) { return this.#records.get(sessionId)?.deletedAt !== undefined; }
    #modeOf(sessionId) {
        const chosen = this.#records.get(sessionId)?.mode;
        if (chosen && this.has(sessionId, chosen))
            return chosen;
        return ['course', 'teach', 'review'].find((mode) => this.has(sessionId, mode));
    }
    /** 导师这一轮用的模式。 */
    active(sessionId) {
        const busy = this.#busyWith.get(sessionId);
        if (busy)
            return busy;
        // 收起来的主题就是普通对话：手头这一轮做完，规则和工具都撤掉，再打开来学才回来
        if (this.#records.get(sessionId)?.away && !this.#ours.has(sessionId))
            return undefined;
        return this.mode(sessionId);
    }
    /** 这一轮是课里叫起来的，或者导师已经动了课里的工具。 */
    turnIsOurs(sessionId) { this.#ours.add(sessionId); }
    /** 进入某种模式，顺便记下这个主题刚学过。那一边得先建好。学完的打开看看不算又学了一次，时间不动。 */
    async enter(sessionId, mode) {
        const before = this.active(sessionId);
        const topic = this.topic(sessionId);
        const openedAt = topic?.mode === mode && isDone(topic) ? this.#records.get(sessionId)?.openedAt ?? topic.lastAt : new Date().toISOString();
        // 又打开来学，就不再算收起来的
        const { away: _, ...kept } = this.#records.get(sessionId) ?? {};
        const record = { ...kept, v: 1, sessionId, mode, openedAt };
        this.#records.set(sessionId, record);
        if (before === mode)
            this.#busyWith.delete(sessionId);
        else if (before !== undefined && this.sides.running(sessionId))
            this.#busyWith.set(sessionId, before);
        await this.#save(record);
    }
    /** 学习者在哪一边做了事，就进入哪种模式，再去叫导师。主题已经删掉、别处还开着旧页面的，不叫。 */
    during(sessionId, mode, call) {
        if (this.gone(sessionId))
            return { prompted: false, reason: 'deleted' };
        void this.enter(sessionId, mode);
        return call();
    }
    async #save(record) {
        try {
            await this.domain.table('sessions').put(record.sessionId, record);
        }
        catch (error) {
            this.sides.onSaveError?.(error);
        }
    }
    /** 置顶、改名、收起来。不算学过一次，排在哪里不变。 */
    async arrange(sessionId, { title, pinned, away }) {
        const before = this.#recordOf(sessionId);
        if (!before)
            return;
        const next = { title: title === null ? undefined : title ?? before.title, pinned: pinned ?? before.pinned, away: away ?? before.away };
        const record = {
            v: 1, sessionId, mode: before.mode, openedAt: before.openedAt,
            ...(next.title === undefined ? {} : { title: next.title }), ...(next.pinned ? { pinned: true } : {}), ...(next.away ? { away: true } : {}), ...(before.deletedAt ? { deletedAt: before.deletedAt } : {}),
        };
        this.#records.set(sessionId, record);
        await this.#save(record);
    }
    #recordOf(sessionId) {
        const topic = this.topic(sessionId);
        return topic && (this.#records.get(sessionId) ?? { v: 1, sessionId, mode: topic.mode, openedAt: topic.lastAt });
    }
    /* --------------------------------------------------------- 删掉、放回来 */
    /** 删掉：记录先都留着，只是哪里都不再用它。没存成就当没删，如实报出去。 */
    async remove(sessionId) {
        return this.#withLock([sessionId], async () => {
            const before = this.#recordOf(sessionId);
            if (!before || before.deletedAt)
                return;
            await this.#put({ ...before, deletedAt: new Date().toISOString() });
            this.#busyWith.delete(sessionId);
            // 正忙的是学习者在这个对话里的别的事，就让它做完
            if (this.#ours.has(sessionId) && this.sides.running(sessionId))
                this.sides.stop?.(sessionId);
        });
    }
    async restore(sessionId) {
        return this.#withLock([sessionId], async () => {
            const { deletedAt, ...before } = this.#records.get(sessionId) ?? {};
            if (deletedAt !== undefined)
                await this.#put(before);
        });
    }
    async #put(record) {
        await this.domain.table('sessions').put(record.sessionId, record);
        this.#records.set(record.sessionId, record);
    }
    /** 真的删掉，找不回来了。只删学习者已经删掉的；这个对话的记录最后删，中途断了下次接着删。 */
    async erase(sessionId) {
        return this.#withLock([sessionId], async () => {
            if (!this.gone(sessionId))
                return;
            await this.sides.activity?.keep(this.#past().past);
            await this.#wipe(sessionId);
        });
    }
    async #wipe(sessionId) {
        const { tutor, lecture, course, forget } = this.sides;
        await forget?.(sessionId);
        await lecture?.erase(sessionId);
        await course?.erase(sessionId);
        await tutor.erase(sessionId);
        await this.domain.table('sessions').delete(sessionId);
        this.#records.delete(sessionId);
    }
    /* ------------------------------------------------------------- 换个对话 */
    /**
     * 整个主题换到另一个对话名下。先抄，核对一样了、`keep` 存好备份了，才删原来的。
     * 新的那条记着从哪儿来、抄齐没有：没抄齐就断了，抄的作废，原来的照用；抄齐了才断的，下次接着删原来的。
     */
    async carry(from, to, keep) {
        return this.#withLock([from, to], async () => {
            const before = this.#recordOf(from);
            if (!before || this.#records.has(to))
                throw new Error('nothing to move, or the new conversation is taken');
            const moving = { ...before, sessionId: to, movedFrom: from };
            const { tutor, lecture, course, carry } = this.sides;
            const look = (id) => JSON.stringify([lecture?.view(id), course?.view(id), tutor.getSessionLink(id)], (key, value) => (key === 'sessionId' ? undefined : value));
            const sourceBefore = look(from);
            await this.#put(moving);
            try {
                const rows = { study: [before], ...(await lecture?.carry(from, to)), ...(await course?.carry(from, to)), ...(await tutor.carry(from, to)), ...(await carry?.(from, to)) };
                if (look(from) !== sourceBefore)
                    throw new Error('the source changed while copying');
                if (look(from) !== look(to))
                    throw new Error('the copy does not match');
                await keep(rows);
                await this.#put({ ...moving, carried: true });
            }
            catch (error) {
                await this.#wipe(to);
                throw error;
            }
            await this.#leave(to);
        });
    }
    async #leave(to) {
        const { movedFrom, carried: _, ...record } = this.#records.get(to);
        if (movedFrom !== undefined)
            await this.#wipe(movedFrom);
        await this.#put(record);
    }
    /** 上次搬到一半断了的，收拾好。 */
    async settleCarried() {
        for (const [id, { movedFrom, carried }] of [...this.#records]) {
            if (movedFrom !== undefined)
                await this.#withLock([id, movedFrom], async () => { await (carried ? this.#leave(id) : this.#wipe(id)); });
        }
    }
    /** 到了日子的，真的删掉。一个没删成不碍着别的，下次再来。 */
    async sweep(now = Date.now()) {
        for (const [id, { deletedAt }] of [...this.#records]) {
            if (deletedAt === undefined || daysKept(deletedAt, now) > 0)
                continue;
            try {
                await this.erase(id);
            }
            catch (error) {
                this.sides.onSaveError?.(error);
            }
        }
    }
    turnEnded(sessionId) { this.#busyWith.delete(sessionId); this.#ours.delete(sessionId); }
    topic(sessionId) {
        const mode = this.#modeOf(sessionId);
        const record = this.#records.get(sessionId);
        const topic = mode && summarizeTopic({
            sessionId, mode, record,
            lecture: this.sides.lecture?.view(sessionId), goal: this.sides.tutor.goalViewForSession(sessionId),
            course: this.sides.course?.view(sessionId),
        });
        return topic && arranged(topic, record);
    }
    /** 学过的全部主题，最近的在前。删掉还没到日子的也在，带着 `deletedAt`。 */
    topics() {
        const ids = new Set([...(this.sides.lecture?.sessionIds() ?? []), ...this.sides.tutor.linkedSessionIds(), ...(this.sides.course?.sessionIds() ?? [])]);
        // 正往这边抄、还没抄齐的不算
        return [...ids].filter((id) => { const { movedFrom, carried } = this.#records.get(id) ?? {}; return movedFrom === undefined || carried === true; }).flatMap((id) => this.topic(id) ?? []).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
    }
    /** 每天学了多少，还有第一次来学是什么时候。 */
    activity() {
        const { past, starts } = this.#past();
        const days = this.sides.activity?.days(past) ?? [];
        const [first, day] = [starts.sort()[0], days[0]?.date];
        // 最早学的那门删掉了，就从最早有记录的那天算
        return { days, firstAt: day !== undefined && (first === undefined || day < localDay(new Date(first))) ? new Date(`${day}T12:00`).toISOString() : first ?? null };
    }
    /** 从旧记录里倒推：哪天听过、答过，还有每个主题是什么时候开始的。 */
    #past() {
        const { tutor, lecture, course } = this.sides;
        const past = [];
        const starts = [];
        for (const id of lecture?.sessionIds() ?? []) {
            const view = lecture?.view(id);
            if (!view)
                continue;
            starts.push(view.lecture.createdAt);
            const heard = view.segments.findIndex((segment) => segment.id === view.lecture.cursor?.segmentId);
            for (const { createdAt, steps, reply } of view.segments.slice(0, heard + 1)) {
                past.push({ at: createdAt, what: 'steps', count: steps.length });
                if (typeof reply === 'string')
                    past.push({ at: createdAt, what: 'answers', count: 1 });
            }
        }
        for (const id of tutor.linkedSessionIds()) {
            const goal = tutor.goalViewForSession(id);
            if (!goal)
                continue;
            starts.push(goal.goal.createdAt);
            for (const { answer } of goal.probes)
                if (answer)
                    past.push({ at: answer.at, what: 'answers', count: 1 });
        }
        for (const id of course?.sessionIds() ?? [])
            starts.push(course.need(id).course.createdAt);
        return { past, starts };
    }
}
export async function openStudy(facility, sides) {
    return new Study(await facility.open(studyDomain), sides);
}
//# sourceMappingURL=study.js.map