import { asksBackground, saysNever } from './level.js';
export const COURSE_KINDS = ['short', 'long', 'review'];
/** 开头标准题里「一点没学过」的那一项，界面上的字就是这几个。 */
export const NEVER_LEARNED = {
    zh: { review: '没学过，第一次接触', long: '完全没接触过', short: '完全没接触过' },
    en: { review: 'Never learned it, this is my first time', long: 'Never touched it', short: 'Never touched it' },
};
/** 说了一点没学过。这样的人不拿这门课里的东西去考他：考什么都答不上来，也问不出东西。 */
export const isNewcomer = ({ basics, kind, locale, topic }) => basics?.some(({ question, answer }) => asksBackground(question) && answer !== null && (answer === NEVER_LEARNED[locale][kind] || saysNever(answer, topic))) ?? false;
/** 讲法和学法。以前只有一道题，「先让我试」那时算讲法，现在是学法。 */
export function waysOf({ way, learn }) {
    return way === 'try' ? { way: undefined, learn: learn ?? 'try' } : { way, learn };
}
/** 「术语（English）：是什么」拆成两半。没按这样写的，就没有术语。 */
export function pointParts(point) {
    const at = /^([^：:]{1,60}?)\s*[：:]\s*(?=\S)/.exec(point);
    return at ? { term: at[1], text: point.slice(at[0].length) } : { text: point };
}
/** 一次最多考几处，再多就成大考了。 */
const CHECK_MAX = 5;
/** 「考我这几处」考哪几处：还没答对的先来；都答对过了，就都再考一次。 */
export function toCheck(pauses) {
    const open = pauses.filter(({ result }) => result !== 'right');
    return (open.length > 0 ? open : pauses).slice(0, CHECK_MAX);
}
/** 正在重讲，还没听完。 */
export const isAgain = ({ again }) => again?.over === false;
/** 小测做了几题就放下了。导师提前出好、一题没动的不算，免得还没听完就被带去做题。 */
export const midQuiz = ({ quiz }) => quiz !== undefined && !quiz.done && quiz.answered > 0;
/** 每一节课在白板那边都有自己的一份记录，编号由对话编号和课号拼成。 */
export const lessonKey = (sessionId, lessonId) => `${sessionId}--${lessonId}`;
export function splitKey(key) {
    const [, sessionId, lessonId] = /^(.+)--(l\d+)$/.exec(key) ?? [];
    return sessionId === undefined ? { sessionId: key, lessonId: undefined } : { sessionId, lessonId };
}
/** 第几天是哪一天。日期写成 `2026-12-24`，不带钟点，免得差时区。 */
export function dayDate(startOn, day) {
    const [year = 1970, month = 1, date = 1] = startOn.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, date + day - 1)).toISOString().slice(0, 10);
}
/** 这一天是课程的第几天。 */
export const dayNumber = (startOn, date) => Math.round((Date.parse(date) - Date.parse(startOn)) / 86_400_000) + 1;
/** 今天的日期，按本机时区。 */
export function localDay(now = new Date()) {
    const two = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
//# sourceMappingURL=types.js.map