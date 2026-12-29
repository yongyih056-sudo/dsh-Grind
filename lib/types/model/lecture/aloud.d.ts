/** 中文配音会把 kg 念成「k g」，常见的写成话。 */
export declare const UNITS: Readonly<Record<string, string>>;
export declare const CAPPED: RegExp;
/** 一条公式念出来是什么。`tex` 不带 $。 */
export declare function readTex(tex: string, zh: boolean): string;
//# sourceMappingURL=aloud.d.ts.map