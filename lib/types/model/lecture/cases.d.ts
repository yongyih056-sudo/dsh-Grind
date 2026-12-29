/** 小写的写法 → 哪些字母要说清大小写。`pairs`：这一段在讲它们的基因型。 */
export interface Cases {
    readonly mixed: ReadonlySet<string>;
    readonly pairs: ReadonlySet<string>;
}
/** `spoken`：这一步念出来的话。`around`：这一段导师写的话。 */
export declare function casesOf(spoken: string, around: string): Cases;
/** `singles`：单独的字母也说。英文的话里 a 和 I 是词，只有公式里的才算。 */
export declare function tellCases(spoken: string, { mixed, pairs }: Cases, zh: boolean, singles?: boolean): string;
//# sourceMappingURL=cases.d.ts.map