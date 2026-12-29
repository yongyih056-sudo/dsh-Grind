/** 只修复整段被多转义的围栏文本，保留转义字符本身就是考点的题目。 */
export function normalizeModelText(text) {
    if (!text.includes('```') || /[\r\n]/.test(text))
        return text;
    return text.replaceAll('\\r\\n', '\n').replaceAll('\\n', '\n').replaceAll('\\t', '\t');
}
const SLASHED = '=<>≤≥≡≈∼≃≅∈∋∣∥⊂⊃⊆⊇⊢⊨∃';
const AFTER = new RegExp(`[${SLASHED}]\u0338`, 'g');
const BEFORE = new RegExp(`\u0338\\s*([${SLASHED}])`, 'g');
/**
 * 「≠」有时被拆成两个字：一道不占宽度的斜杠（U+0338）和一个「=」。LaTeX 排的 PDF 还把斜杠放在前面，
 * 画出来就盖到前一个字上。拼回一个字。
 */
export const struck = (text) => (text.includes('\u0338')
    ? text.replace(AFTER, (pair) => pair.normalize('NFC')).replace(BEFORE, (_, sign) => `${sign}\u0338`.normalize('NFC'))
    : text);
//# sourceMappingURL=text.js.map