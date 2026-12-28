/**
 * OOXML（docx/pptx）是 ZIP。交给 DSH 的转换器之前先看中央目录：
 * 条目太多、解压后太大、压缩比太高的，直接拒掉，免得一个几十 KB 的文件撑爆内存或磁盘。
 * 只读中央目录，不解压任何内容。
 */
export interface ZipStats {
    readonly entries: number;
    readonly compressed: number;
    readonly uncompressed: number;
}
export declare const ZIP_LIMITS: {
    readonly entries: 5000;
    readonly uncompressed: number;
    readonly ratio: 100;
    readonly entry: number;
};
/** 读中央目录；不是 ZIP、被截断或用了 ZIP64 时返回 undefined。 */
export declare function zipStats(bytes: Uint8Array): ZipStats | undefined;
/** 像不像解压炸弹：不是 ZIP、条目/总量/压缩比/单条目超过上限。 */
export declare function zipBomb(bytes: Uint8Array): boolean;
//# sourceMappingURL=zip.d.ts.map