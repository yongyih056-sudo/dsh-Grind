/**
 * 每天学了多少，给主页的格子图用。
 *
 * - 记两样真做过的事：白板上听了几步，答了几题。没做事的日子就是空的，不补、不催。
 * - 装上这一版以前的日子没有记过，从旧记录里的时间倒推一个大概（只多不少的那种不要，取两边较大的）。
 */
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain';
import { z } from 'zod';
import { DaySchema } from '../model/course/schema.js';
import { localDay } from '../model/course/types.js';
export const ACTIVITY_DOMAIN = 'dtdays';
const DayRecord = z.object({ v: z.literal(1), date: DaySchema, steps: z.number().int().nonnegative(), answers: z.number().int().nonnegative() });
const domainDef = defineDomain({
    name: ACTIVITY_DOMAIN, version: 1, layout: 'per-record', invalidRecords: 'backup-and-skip',
    tables: { days: domainTable(DayRecord) },
});
export class Activity {
    domain;
    onSaveError;
    #queue = Promise.resolve();
    constructor(domain, onSaveError = () => { }) {
        this.domain = domain;
        this.onSaveError = onSaveError;
    }
    close() { return this.domain.close(); }
    add(what, count = 1) {
        const date = localDay();
        this.#queue = this.#queue.then(async () => {
            const table = this.domain.table('days');
            const before = table.get(date) ?? { v: 1, date, steps: 0, answers: 0 };
            await table.put(date, { ...before, [what]: before[what] + count });
        }).catch(this.onSaveError);
    }
    /** 旧记录要删掉以前，把从它倒推出来的日子记下来：课删了，学过的日子还在。 */
    keep(past) {
        const kept = this.#queue.then(async () => {
            const table = this.domain.table('days');
            for (const day of this.days(past)) {
                const before = table.get(day.date);
                if (before?.steps !== day.steps || before.answers !== day.answers)
                    await table.put(day.date, { v: 1, ...day });
            }
        });
        this.#queue = kept.catch(() => undefined);
        return kept;
    }
    /** `past` 是旧记录里留下的时间：哪天听过、答过。 */
    days(past) {
        const old = new Map();
        for (const { at, what, count } of past) {
            const date = localDay(new Date(at));
            const day = old.get(date) ?? { steps: 0, answers: 0 };
            old.set(date, { ...day, [what]: day[what] + count });
        }
        const live = new Map(this.domain.table('days').entries());
        return [...new Set([...old.keys(), ...live.keys()])].sort().map((date) => ({
            date, steps: Math.max(old.get(date)?.steps ?? 0, live.get(date)?.steps ?? 0), answers: Math.max(old.get(date)?.answers ?? 0, live.get(date)?.answers ?? 0),
        }));
    }
}
export async function openActivity(facility, onSaveError) {
    return new Activity(await facility.open(domainDef), onSaveError);
}
//# sourceMappingURL=activity.js.map