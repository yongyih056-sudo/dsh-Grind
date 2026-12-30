/**
 * Obsidian 笔记在交给现成的 `src/host/book/notes.ts` 读之前，只做三件小事：
 * 取属性（frontmatter 的 title / tags）、把 `[[双链]]` 换成显示文字、把 callout 标记换成一行字。
 * 公式（`$…$`、`$$…$$`）和代码（代码块、行内反引号）里的字一律不碰；HTML、图片、标题清理都留给现有的 `markdownLines`。
 */
const plain = (value) => value.trim().replace(/^["'](.*)["']$/, '$1').trim();
/** 开头的属性块（`---` 到 `---`）只取 title 和 tags；正文从块后面起。 */
export function frontmatterOf(md) {
    const none = { meta: { tags: [] }, body: md };
    if (!/^\uFEFF?---[ \t]*\r?\n/.test(md))
        return none;
    const lines = md.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
    const end = lines.findIndex((line, i) => i > 0 && /^(?:---|\.\.\.)[ \t]*$/.test(line));
    if (end < 0)
        return none;
    const tags = [];
    let title;
    let inTags = false;
    for (const line of lines.slice(1, end)) {
        const item = /^([\w-]+)\s*:\s*(.*)$/.exec(line);
        if (item) {
            inTags = item[1] === 'tags';
            if (item[1] === 'title' && title === undefined && item[2])
                title = plain(item[2]);
            if (inTags && item[2]) {
                const raw = item[2].trim();
                const inner = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw;
                for (const part of inner.split(/[,\s]+/)) {
                    const tag = plain(part).replace(/^#/, '');
                    if (tag)
                        tags.push(tag);
                }
            }
            continue;
        }
        if (inTags) {
            const one = /^\s*-\s+(.+)$/.exec(line);
            if (one) {
                const tag = plain(one[1]).replace(/^#/, '');
                if (tag)
                    tags.push(tag);
            }
        }
    }
    return { meta: { ...(title ? { title } : {}), tags }, body: lines.slice(end + 1).join('\n') };
}
const cleanTitle = (text) => text.replace(/[\p{Cc}]+/gu, ' ').trim().slice(0, 120);
/** `[[目标|别名]]` 留别名，没有别名留目标（`#` 写成 `>`）。`![[图片]]` 不碰，留给 `notes.ts` 出占位。 */
function wikilinks(text) {
    return text
        .replace(/%%[\s\S]*?%%/g, '')
        .replace(/(?<!!)\[\[([^\]\n]+)\]\]/g, (_, inner) => {
        const bar = inner.indexOf('|');
        const target = (bar < 0 ? inner : inner.slice(0, bar)).trim();
        const alias = bar < 0 ? '' : inner.slice(bar + 1).trim();
        return alias || target.replace(/^#/, '').replace('#', ' > ').trim() || target;
    });
}
/** 一行里只改数学和行内代码外面的部分（和 `notes.ts` 的 `around` 同一个分法）。 */
const outsideMathAndCode = (line, change) => line.split(/(\$\$.*?\$\$|\$[^$\n]+\$|`+[^`]+`+)/).map((part, i) => (i % 2 ? part : change(part))).join('');
const FENCE = /^[\s>]*(`{3,}|~{3,})(.*)$/;
const ATX = /^( {0,3})(#{1,6})[ \t]+(.*)$/;
const CALLOUT = /^(\s*>\s*\[!\w+\][-+]?\s*)(.*)$/;
const SAYS = /[\p{L}\p{N}]/u;
/**
 * 一篇笔记变成一段以 `# 标题` 开头的 Markdown 正文：笔记本身的一级标题压成二级，依此类推，
 * 拼起来交给 `textBook` 时正好一篇一章。正文没有字就返回 undefined（这一篇不要）。
 */
export function prepareNote(md, { drop = 0, fallback }) {
    const { meta, body } = frontmatterOf(md.replace(/^\uFEFF/, ''));
    const lines = body.split('\n').slice(Math.max(0, Math.trunc(drop)));
    const out = [];
    let fence;
    let firstH1;
    let mathOpen = false;
    for (const raw of lines) {
        const line = raw.replaceAll('\t', '    ').trimEnd();
        const mark = FENCE.exec(line);
        if (fence !== undefined) {
            out.push(raw);
            if (mark && mark[1].startsWith(fence) && mark[2].trim() === '')
                fence = undefined;
            continue;
        }
        if (mark && !mark[2].includes('`')) {
            fence = mark[1];
            out.push(line);
            continue;
        }
        // 跨行 $$ 块没关上的行、或者刚关上的那一行，整行不动，免得碰着公式（$$ 只数反引号外的）
        const outsideCode = line.split(/(`+[^`]+`+)/).filter((_, i) => i % 2 === 0).join('');
        const dollarCount = (outsideCode.match(/\$\$/g) ?? []).length;
        if (mathOpen || dollarCount % 2 === 1) {
            if (dollarCount % 2 === 1)
                mathOpen = !mathOpen;
            out.push(line);
            continue;
        }
        const heading = ATX.exec(line);
        if (heading) {
            const level = heading[2].length;
            const inner = heading[3].replace(/\s+#+$/, '').trim();
            if (level === 1 && firstH1 === undefined && inner)
                firstH1 = inner;
            out.push(`${heading[1]}${'#'.repeat(Math.min(6, level + 1))} ${heading[3]}`);
            continue;
        }
        const callout = CALLOUT.exec(line);
        if (callout) {
            const title = outsideMathAndCode(callout[2], wikilinks).trim();
            out.push(title);
            continue;
        }
        out.push(outsideMathAndCode(line, wikilinks));
    }
    if (!out.some((line) => SAYS.test(line) && !FENCE.test(line)))
        return undefined;
    const title = cleanTitle(meta.title ?? firstH1 ?? fallback) || fallback;
    const head = [`# ${title}`, ...(meta.tags.length ? [`Tags: ${meta.tags.join(', ')}`] : [])];
    return { title, body: [...head, '', ...out].join('\n') };
}
//# sourceMappingURL=markdown.js.map