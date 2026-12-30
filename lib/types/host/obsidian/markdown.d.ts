/**
 * Obsidian 笔记在交给现成的 `src/host/book/notes.ts` 读之前，只做三件小事：
 * 取属性（frontmatter 的 title / tags）、把 `[[双链]]` 换成显示文字、把 callout 标记换成一行字。
 * 公式（`$…$`、`$$…$$`）和代码（代码块、行内反引号）里的字一律不碰；HTML、图片、标题清理都留给现有的 `markdownLines`。
 */
export interface NoteMeta {
    readonly title?: string | undefined;
    readonly tags: readonly string[];
}
/** 开头的属性块（`---` 到 `---`）只取 title 和 tags；正文从块后面起。 */
export declare function frontmatterOf(md: string): {
    readonly meta: NoteMeta;
    readonly body: string;
};
export interface PreparedNote {
    readonly title: string;
    readonly body: string;
}
/**
 * 一篇笔记变成一段以 `# 标题` 开头的 Markdown 正文：笔记本身的一级标题压成二级，依此类推，
 * 拼起来交给 `textBook` 时正好一篇一章。正文没有字就返回 undefined（这一篇不要）。
 */
export declare function prepareNote(md: string, { drop, fallback }: {
    readonly drop?: number;
    readonly fallback: string;
}): PreparedNote | undefined;
//# sourceMappingURL=markdown.d.ts.map