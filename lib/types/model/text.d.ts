/** 只修复整段被多转义的围栏文本，保留转义字符本身就是考点的题目。 */
export declare function normalizeModelText(text: string): string;
/**
 * 「≠」有时被拆成两个字：一道不占宽度的斜杠（U+0338）和一个「=」。LaTeX 排的 PDF 还把斜杠放在前面，
 * 画出来就盖到前一个字上。拼回一个字。
 */
export declare const struck: (text: string) => string;
//# sourceMappingURL=text.d.ts.map