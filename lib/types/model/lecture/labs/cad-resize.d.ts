export declare function alignedWidth(left: number, right: number): number;
/** Linear resize with an exact stop at an interior geometric boundary. */
export declare function resize(start: number, end: number, limit: number, t: number): {
    value: number;
    crossing: number | undefined;
};
/** Do not show a false equality if separately rounded dimensions no longer add up. */
export declare function subtraction(total: number, part: number, rest: number): string;
//# sourceMappingURL=cad-resize.d.ts.map