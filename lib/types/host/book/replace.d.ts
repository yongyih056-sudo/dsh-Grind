export declare function replaceBroken(draft: string, target: string, dir: string, id: string): Promise<void>;
/** 同一个文件按调用顺序一份一份换：先画的页不会被后到的旧图盖回去，草稿名每次不一样。 */
export declare class Writer {
    #private;
    put(file: string, data: Uint8Array | string): Promise<void>;
}
//# sourceMappingURL=replace.d.ts.map