import { findOnPage, pageText } from '../book/find.js';
import { bitsOf, bitWith, hasBits } from './bits.js';
import { compileExpr } from './expr.js';
import { bareTex, findSnippet, formulasIn, parseInk, unitsOf } from './ink.js';
import { plotRange } from './layout.js';
import { checkGuess, inviteOf } from './guess.js';
import { noteElement } from './elements.js';
import { checkModel } from './physics/registry.js';
import { adjusted, checkAdjust, checkLive, checkSaid, isLive } from './live.js';
import { checkNumbers } from './check-numbers.js';
import { checkVector, noteVector, planesOf } from './check-plane.js';
import { LOST_SAY, pointsAt } from './pointing.js';
import { aloudOf, plainSay, sayProblem } from './said.js';
import { checkGrow } from './scene.js';
export { actionsOf, elementsOf } from './elements.js';
export const issueLines = (issues) => issues.map(({ step, message }) => `- ${step === 0 ? 'this part' : `step ${step}`}: ${message}`).join('\n');
const listed = (ids) => [...ids].map((id) => `"${id}"`).join(', ') || 'none';
function checkAction(action, known, { checkTex, checkPick, pageOf, questionOf, clipOf }, planes) {
    const issues = [];
    const typeset = (text) => {
        for (const tex of formulasIn(text)) {
            const problem = checkTex(tex);
            if (problem !== null)
                issues.push(`formula "${tex}" does not typeset: ${problem}`);
        }
    };
    const find = (id, type) => {
        const element = known.get(id);
        if (element?.type === type)
            return element;
        const options = [...known.values()].filter((e) => e.type === type).map((e) => e.id);
        // 东西在板上，只是圈不了：说清该换什么，免得它以为没画上去
        const other = type === 'write' && element ? `: it is a ${element.type}. Words can be circled in a note, a derivation, a term card, a brace or a versus${element.type === 'table' ? '; light up a row, a column or a cell with "light"' : ', so say which part you mean, or write it as a note first'}` : ' on the board yet';
        issues.push(`target "${id}" is not a ${type}${other}; available: ${listed(options)}`);
        return undefined;
    };
    /** 要圈的字在不在这一页上。 */
    const onPage = (book, no, snippet, area = false) => {
        const page = pageOf?.(book, no, area) ?? 'there is no material in this course; draw instead';
        if (typeof page === 'string')
            issues.push(page);
        else if (snippet !== undefined && !findOnPage(page, snippet))
            issues.push(`"${snippet}" is not on that page; copy a few words exactly from: ${JSON.stringify(pageText(page).slice(0, 900))}`);
    };
    /** 要圈的字在不在这一题里。 */
    const onQuestion = (q, snippet) => {
        const pieces = questionOf?.(q) ?? 'there are no past papers in this course; draw instead';
        if (typeof pieces === 'string')
            issues.push(pieces);
        else if (snippet !== undefined && !pieces.some((piece) => findOnPage(piece, snippet)))
            issues.push(`"${snippet}" is not in question ${q}; copy a few words exactly from: ${JSON.stringify(pieces.map(pageText).join('\n').slice(0, 900))}`);
    };
    /** 要圈的字在不在剪下来的这一块里。 */
    const onClip = (clip, snippet) => {
        const pieces = clipOf?.(clip) ?? 'there is no paper in this course; draw instead';
        if (typeof pieces === 'string') {
            issues.push(pieces);
            return;
        }
        if (snippet === undefined || pieces.some((piece) => findOnPage(piece, snippet)))
            return;
        const words = pieces.map(pageText).join('\n').trim();
        issues.push(words === '' ? 'there are no words to mark in that piece; point at it with what you say, or draw it yourself next to it' : `"${snippet}" is not in that piece; copy a few words exactly from: ${JSON.stringify(words.slice(0, 900))}`);
    };
    if ('id' in action && known.has(action.id))
        issues.push(`id "${action.id}" is already used; pick a new id`);
    switch (action.type) {
        case 'write': {
            if (unitsOf(parseInk(action.text)).length === 0)
                issues.push('text has nothing to write');
            if (/^\s*\|.*\|\s*$/m.test(action.text))
                issues.push('no tables inside a note; use a "table" action');
            typeset(action.text);
            break;
        }
        case 'derive':
            for (const { tex, why } of action.lines) {
                const problem = checkTex(bareTex(tex));
                if (problem !== null)
                    issues.push(`formula "${tex}" does not typeset: ${problem}`);
                typeset(why ?? '');
            }
            break;
        case 'mark': {
            const sheet = known.get(action.target);
            if (sheet?.type === 'page') {
                onPage(sheet.book, sheet.page, action.area ? undefined : action.snippet, action.area !== undefined);
                break;
            }
            if (sheet?.type === 'exam') {
                onQuestion(sheet.q, action.snippet);
                break;
            }
            if (sheet?.type === 'clip') {
                onClip(sheet, action.snippet);
                break;
            }
            if (sheet && hasBits(sheet)) {
                if (bitWith(sheet, action.snippet) === undefined)
                    issues.push(`snippet "${action.snippet}" is not in "${action.target}"; copy it exactly from one of: ${JSON.stringify(bitsOf(sheet).map(({ text }) => text))}`);
                break;
            }
            const target = find(action.target, 'write');
            if (target && !findSnippet(unitsOf(parseInk(target.text)), action.snippet)) {
                issues.push(`snippet "${action.snippet}" is not in "${action.target}"; copy it exactly from: ${JSON.stringify(target.text)}`);
            }
            break;
        }
        case 'cross': {
            if (action.snippet === undefined) {
                if (!known.has(action.target))
                    issues.push(`target "${action.target}" is not on the board; available: ${listed(known.keys())}`);
                break;
            }
            const target = find(action.target, 'write');
            if (target && !findSnippet(unitsOf(parseInk(target.text)), action.snippet))
                issues.push(`snippet "${action.snippet}" is not in "${action.target}"; copy it exactly from: ${JSON.stringify(target.text)}`);
            break;
        }
        case 'diagram': {
            const ids = new Set();
            const cells = new Map();
            for (const node of action.nodes) {
                if (ids.has(node.id))
                    issues.push(`node id "${node.id}" is used twice`);
                ids.add(node.id);
                const cell = `${node.row},${node.col}`;
                const other = cells.get(cell);
                if (other !== undefined)
                    issues.push(`nodes "${other}" and "${node.id}" share row ${node.row}, col ${node.col}`);
                cells.set(cell, node.id);
            }
            const pairs = new Set();
            for (const { from, to } of action.edges) {
                if (!ids.has(from) || !ids.has(to))
                    issues.push(`edge ${from} → ${to} uses an unknown node; nodes: ${listed(ids)}`);
                if (pairs.has(`${from}>${to}`))
                    issues.push(`edge ${from} → ${to} is listed twice`);
                pairs.add(`${from}>${to}`);
            }
            break;
        }
        case 'send': {
            const target = find(action.target, 'diagram');
            if (target && !target.edges.some(({ from, to }) => (from === action.from && to === action.to) || (from === action.to && to === action.from))) {
                issues.push(`no edge joins "${action.from}" and "${action.to}" in "${action.target}"; edges: ${target.edges.map((e) => `${e.from}→${e.to}`).join(', ') || 'none'}`);
            }
            break;
        }
        case 'set': {
            const target = find(action.target, 'diagram');
            if (target && !target.nodes.some((n) => n.id === action.node)) {
                issues.push(`node "${action.node}" is not in "${action.target}"; nodes: ${listed(target.nodes.map((n) => n.id))}`);
            }
            break;
        }
        case 'plot': {
            if (action.xMin >= action.xMax) {
                issues.push('xMin must be smaller than xMax');
                break;
            }
            try {
                if (plotRange(action).valid < 0.3)
                    issues.push(`"${action.fn}" has almost no real values between ${action.xMin} and ${action.xMax}`);
            }
            catch (error) {
                issues.push(error instanceof Error ? error.message : String(error));
            }
            break;
        }
        case 'point': {
            const target = find(action.target, 'plot');
            if (!target)
                break;
            if (action.x < target.xMin || action.x > target.xMax)
                issues.push(`x must stay between ${target.xMin} and ${target.xMax}`);
            else if (action.y !== undefined) {
                if (action.tangent)
                    issues.push('a tangent needs a point on the curve; leave out y, or leave out tangent');
                // 离曲线太远，整条线会被压扁
                let range;
                try {
                    range = plotRange(target);
                }
                catch {
                    break;
                }
                const far = Math.max(range.max - range.min, Math.abs(range.max), Math.abs(range.min));
                if (action.y < range.min - far || action.y > range.max + far)
                    issues.push(`y = ${action.y} is too far from the curve, which runs from about ${Number(range.min.toPrecision(3))} to ${Number(range.max.toPrecision(3))}`);
            }
            else {
                let y = 0;
                // 算式本身读不懂时，画曲线那一步已经报过错，这里不重复报
                try {
                    y = compileExpr(target.fn)(action.x);
                }
                catch {
                    break;
                }
                if (!Number.isFinite(y))
                    issues.push(`"${target.fn}" has no value at x = ${action.x}`);
            }
            break;
        }
        case 'curve': {
            const target = find(action.target, 'plot');
            if (!target)
                break;
            try {
                if (plotRange({ ...target, fn: action.fn }).valid < 0.3)
                    issues.push(`"${action.fn}" has almost no real values between ${target.xMin} and ${target.xMax}`);
            }
            catch (error) {
                issues.push(error instanceof Error ? error.message : String(error));
            }
            break;
        }
        case 'area': {
            const target = find(action.target, 'plot');
            if (target && (action.from >= action.to || action.from < target.xMin || action.to > target.xMax))
                issues.push(`from must be smaller than to, both between ${target.xMin} and ${target.xMax}`);
            break;
        }
        case 'plane':
            action.vectors.forEach((vector, i) => {
                const before = action.vectors.slice(0, i);
                if (before.some(({ name }) => name === vector.name))
                    issues.push(`vector name "${vector.name}" is used twice`);
                issues.push(...checkVector(vector, before).map((message) => `vector "${vector.name}": ${message}`));
            });
            if (action.vectors.length === 0 && !action.square)
                issues.push('an empty plane shows nothing; add vectors or set square');
            break;
        case 'vector':
            if (find(action.target, 'plane'))
                issues.push(...checkVector(action, planes.get(action.target) ?? []));
            break;
        case 'transform':
            find(action.target, 'plane');
            break;
        case 'table': {
            const width = action.rows[0]?.length ?? 0;
            action.rows.forEach((row, i) => { if (row.length !== width)
                issues.push(`row ${i + 1} has ${row.length} cells but the first row has ${width}; every row needs the same number`); });
            if ((action.style ?? 'table') === 'table' && action.rows.length < 2)
                issues.push('the first row is the header; add at least one more row');
            if (action.style === 'augmented' && width < 2)
                issues.push('an augmented matrix needs at least two columns');
            if ((action.style ?? 'table') === 'table')
                action.rows.flat().forEach(typeset);
            else
                for (const cell of action.rows.flat()) {
                    const problem = checkTex(bareTex(cell));
                    if (problem !== null)
                        issues.push(`cell "${cell}" does not typeset: ${problem}`);
                }
            break;
        }
        case 'light':
        case 'fill': {
            const target = find(action.target, 'table');
            if (!target)
                break;
            const rows = target.rows.length - ((target.style ?? 'table') === 'table' ? 1 : 0);
            const cols = target.rows[0]?.length ?? 0;
            if (action.type === 'light' && action.row === undefined && action.col === undefined)
                issues.push('say which row or col to light up');
            if ((action.row ?? 1) > rows)
                issues.push(`row must be 1 to ${rows}; a header row does not count`);
            if ((action.col ?? 1) > cols)
                issues.push(`col must be 1 to ${cols}`);
            if (action.type === 'fill') {
                if ((action.col ?? 1) - 1 + action.values.length > cols)
                    issues.push(`too many values: a row has ${cols} cells`);
                action.values.forEach(typeset);
            }
            break;
        }
        case 'bars':
            if (action.items.some(({ value }) => value < 0))
                issues.push('bars cannot be negative; use a plot or a table');
            break;
        case 'timeline':
            action.events.forEach(({ what }) => typeset(what));
            break;
        case 'page':
            onPage(action.book, action.page, action.focus);
            break;
        case 'exam':
            onQuestion(action.q, undefined);
            break;
        case 'clip':
            onClip(action, undefined);
            break;
        case 'picture': {
            const problem = checkPick?.(action.pick) ?? null;
            if (problem !== null)
                issues.push(problem);
            break;
        }
        case 'physics':
            issues.push(...checkModel(action));
            break;
        case 'tune': {
            const lab = find(action.target, 'physics');
            if (lab)
                issues.push(...checkModel(lab, action));
            break;
        }
        case 'molecule':
        case 'circuit':
        case 'ray':
            issues.push(...checkLive(action));
            break;
        case 'adjust': {
            const target = known.get(action.target);
            if (isLive(target))
                issues.push(...checkAdjust(target, action));
            else
                issues.push(`target "${action.target}" is not a molecule, circuit or ray on the board yet; available: ${listed([...known.values()].filter(isLive).map(({ id }) => id))}`);
            break;
        }
        case 'scene':
            issues.push(...checkGrow([], { add: action.parts }));
            break;
        case 'grow': {
            const target = find(action.target, 'scene');
            if (!target)
                break;
            if (!action.add?.length && !action.change?.length && !action.spread && !action.clear)
                issues.push('grow does nothing; add, change or spread something');
            issues.push(...checkGrow(target.parts, action));
            break;
        }
        case 'show':
            if (!known.has(action.target))
                issues.push(`target "${action.target}" is not on the board; available: ${listed(known.keys())}`);
            break;
        case 'term': {
            typeset(action.def);
            const problem = action.tex === undefined ? null : checkTex(bareTex(action.tex));
            if (problem !== null)
                issues.push(`formula "${action.tex}" does not typeset: ${problem}`);
            break;
        }
        case 'brace':
            typeset(action.items.flatMap(({ label, note }) => [label, note ?? '']).join('\n'));
            break;
        case 'versus':
            typeset([...action.left.points, ...action.right.points].join('\n'));
            break;
        case 'ask': {
            const { question, options = [], replies } = action;
            typeset([question, ...options].join('\n'));
            if (!replies)
                break;
            if (options.length === 0)
                issues.push('"replies" belong to "options"; an open question has none');
            else if (replies.length !== options.length && replies.length !== options.length + 1)
                issues.push(`"replies" needs ${options.length} lines, one for each option in the same order, and may have one more for a learner who skips; there are ${replies.length}`);
            for (const [i, reply] of replies.entries()) {
                const problem = sayProblem(reply, checkTex, `reply ${i + 1}`);
                if (problem !== null)
                    issues.push(problem);
            }
            break;
        }
    }
    return issues;
}
export function checkSteps(input) {
    const { kind, steps, onBoard, drawn } = input;
    const issues = [];
    const known = new Map(onBoard);
    const planes = planesOf(drawn ?? [...onBoard.values()]);
    let guessed = false;
    /** 对着一块空板子说了几步。 */
    let bare = 0;
    steps.forEach(({ say, do: action }, index) => {
        const step = index + 1;
        if (known.size === 0 && !action)
            bare += 1;
        const unclear = sayProblem(say, input.checkTex);
        if (unclear !== null)
            issues.push({ step, message: unclear });
        if (!action)
            return;
        if (action.type === 'ask' && (kind === 'answer' || index < steps.length - 1)) {
            issues.push({ step, message: 'ask must be the final step of a lesson part' });
        }
        if (inviteOf(action) !== undefined) {
            const problem = checkGuess(action, { lesson: kind === 'lesson', index, used: guessed, checkTex: input.checkTex });
            if (problem !== null)
                issues.push({ step, message: problem });
            guessed = true;
        }
        const found = checkAction(action, known, input, planes);
        if (found.length === 0) {
            const model = action.type === 'adjust' ? known.get(action.target) : action;
            const problem = isLive(model) ? checkSaid(action.type === 'adjust' ? [model, adjusted(model, action)] : [model], aloudOf(say)) : null;
            if (problem !== null)
                found.push(problem);
        }
        noteVector(planes, action);
        issues.push(...found.map((message) => ({ step, message })));
        // 有错的东西也先算上板：这一段反正要整个重写，免得后面几步跟着报一串「没有这个目标」
        if (!('id' in action) || !known.has(action.id))
            noteElement(known, action);
    });
    issues.push(...checkNumbers(drawn ?? [...onBoard.values()], steps));
    // 点在动、在涂色、在圈字，都算画面在变，一张图讲透就行，不逼着再添东西。只拦学习者真的对着空板子听的
    const still = steps.every((step) => !step.do);
    if (kind === 'lesson' && steps.length >= 5 && (bare > 2 || still)) {
        issues.push({ step: steps.length, message: still && bare === 0 ? 'nothing on the board changes in this whole part; point at, move or add what the lines are about'
                : `the board stays empty for ${bare} steps; show what the lines are about. One picture is enough: moving a point, colouring or circling on it counts` });
    }
    return issues;
}
/**
 * 模型连着几次改不对时的退路：去掉画不出来的动作，不靠画面也听得懂的话照讲。
 * 指着那样东西说的话一起换掉，后面接着指的也是，直到板上又有了新的动静。
 */
export function salvage(input) {
    const dropped = [];
    const lost = [];
    const kept = [];
    const known = new Map(input.onBoard);
    const planes = planesOf(input.drawn ?? [...input.onBoard.values()]);
    const notice = LOST_SAY[input.locale ?? 'zh'];
    let guessed = false;
    /** 刚有一样东西没画出来，后面还没有新的可看。 */
    let missing = false;
    input.steps.forEach((step, index) => {
        const say = plainSay(step.say, input.checkTex);
        let action = step.do;
        // 备好的回应写坏了就不用它，题照问，答完由导师现回
        if (action?.type === 'ask' && action.replies && checkAction(action, known, input, planes).length > 0)
            action = { ...action, replies: undefined };
        const misplacedAsk = action?.type === 'ask' && (input.kind === 'answer' || index < input.steps.length - 1);
        let gone = false;
        if (action && (misplacedAsk || checkAction(action, known, input, planes).length > 0)) {
            dropped.push(index + 1);
            gone = action.type !== 'ask';
            action = undefined;
        }
        if (gone)
            missing = true;
        else if (action && action.type !== 'ask')
            missing = false;
        if (missing && (say === '' || pointsAt(say) || (action?.type === 'ask' && pointsAt(action.question)))) {
            if (action)
                dropped.push(index + 1);
            // 连着几步指着同一样看不见的东西，说一遍就够了
            if (kept.at(-1)?.say === notice)
                return;
            lost.push(kept.length);
            kept.push({ say: notice });
            return;
        }
        // 先猜这件事放错了地方，就不猜，图照画
        if (inviteOf(action) !== undefined) {
            if (checkGuess(action, { lesson: input.kind === 'lesson', index: kept.length, used: guessed, checkTex: input.checkTex }) === null)
                guessed = true;
            else
                action = { ...action, guess: undefined };
        }
        if (action)
            noteVector(planes, action);
        noteElement(known, action);
        if (gone)
            lost.push(kept.length);
        if (say || action)
            kept.push({ say: say || '…', ...(action ? { do: action } : {}) });
    });
    return { steps: kept, dropped, lost };
}
//# sourceMappingURL=check.js.map