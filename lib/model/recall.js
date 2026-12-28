/**
 * 今日回顾：小测里答过的题，隔几天再问一次。
 *
 * - 答对了，下次隔得更久；答错了，明天再来。五轮都答对就不再问了。
 * - 排在哪天只看真实的作答。不估计记住了多少，也不催。
 */
import { z } from 'zod';
import { DaySchema } from './course/schema.js';
import { dayDate, localDay } from './course/types.js';
import { SAFE_KEY } from './schema.js';
/** 每一轮之后隔几天。 */
export const GAPS = [1, 3, 7, 14, 30];
/** 一次最多给界面几题。界面自己再分轮。 */
export const CARDS_MAX = 200;
/** 回顾里答过的题记一条。没有记录的，按小测那次作答来排。 */
export const RecallSchema = z.object({
    v: z.literal(1), id: z.string().regex(SAFE_KEY), sessionId: z.string().regex(SAFE_KEY),
    /** 下一次隔的是第几档。 */
    step: z.number().int().min(0).max(GAPS.length),
    /** 哪天再问。null 就是不再问了。 */
    due: DaySchema.nullable(),
    right: z.boolean(),
});
/** 答完这一次，下次是哪天。 */
export function turnAfter(step, right, today) {
    // 五轮都答对以后就停在最后一档；再答一次也不能跑到 schema 外面。
    const next = right ? Math.min(step + 1, GAPS.length) : 0;
    const gap = GAPS[next];
    return { step: next, right, due: gap === undefined ? null : dayDate(today, gap + 1) };
}
export const recallId = ({ sessionId, lessonId, no }, index) => `${sessionId}--${lessonId}--${no}-${index}`;
/** 做完的小测里，每一题下次是哪天。 */
export function planRecall(quizzes, recordOf) {
    return quizzes.flatMap((quiz) => {
        if (quiz.answeredAt === undefined)
            return [];
        const on = localDay(new Date(quiz.answeredAt));
        return quiz.questions.map((question, index) => {
            const id = recallId(quiz, index);
            const { step, due, right } = recordOf(id) ?? turnAfter(0, quiz.answers[index] === question.right, on);
            return { id, quiz, index, step, due, right };
        });
    });
}
/** 今天该问的：上次答错的先来，其余按等得最久的排。 */
export function dueToday(planned, today) {
    return planned
        .filter(({ due }) => due !== null && due <= today)
        .sort((a, b) => Number(a.right) - Number(b.right) || (a.due ?? '').localeCompare(b.due ?? '') || a.id.localeCompare(b.id));
}
export function comingUp(planned, today) {
    const last = dayDate(today, 8);
    const counts = new Map();
    for (const { due, quiz: { sessionId } } of planned) {
        if (due === null || due <= today || due > last)
            continue;
        const key = `${sessionId}|${due}`;
        counts.set(key, { sessionId, date: due, count: (counts.get(key)?.count ?? 0) + 1 });
    }
    return [...counts.values()];
}
//# sourceMappingURL=recall.js.map