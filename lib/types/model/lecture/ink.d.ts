export interface CharUnit {
    readonly kind: 'char';
    readonly ch: string;
    readonly bold: boolean;
    readonly code: boolean;
}
export interface MathUnit {
    readonly kind: 'math';
    readonly tex: string;
    readonly display: boolean;
}
/** 公式整个算一个单位：一起出现，也只能整个圈住。 */
export type Unit = CharUnit | MathUnit;
export type BlockKind = 'heading' | 'text' | 'bullet' | 'number' | 'code' | 'math';
export interface Block {
    readonly kind: BlockKind;
    readonly marker?: string;
    readonly units: readonly Unit[];
}
/** 模型有时把换行多转义一次。只有整段没有真换行时才还原，避免改坏代码和公式（`\nabla`、`\neq`）。 */
export declare function normalizeInk(text: string): string;
export declare function parseInk(source: string): Block[];
export declare function unitsOf(blocks: readonly Block[]): Unit[];
/** 找到一段原文对应的单位范围（两端都包含）。找不到返回 null。 */
export declare function findSnippet(units: readonly Unit[], snippet: string): {
    from: number;
    to: number;
} | null;
/** 整块板书里的公式，宿主端逐个试排。 */
export declare function formulasIn(source: string): string[];
/** 一整条都是公式的地方（推导的一行、矩阵的一格），导师多写的 $ 去掉。 */
export declare const bareTex: (tex: string) => string;
/** 图上的标签只能是普通的字：把简单的公式写成 λ₁、x² 这样，不露出 $ 和反斜杠。 */
export declare function plainMath(text: string): string;
/** 写这一样要花几份工夫：一个字一份，公式按长短算，免得长公式一下子蹦出来。 */
export declare const weightOf: (unit: Unit) => number;
//# sourceMappingURL=ink.d.ts.map