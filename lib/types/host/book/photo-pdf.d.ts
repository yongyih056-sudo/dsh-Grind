/** 照片有多大，写在 JPEG 的一段记号里。读不出来就不是一张能用的 JPEG。 */
export declare function jpegSize(bytes: Uint8Array): {
    readonly w: number;
    readonly h: number;
    readonly gray: boolean;
} | undefined;
export declare function photosToPdf(photos: readonly Uint8Array[]): Buffer;
/** 和 `photosToPdf` 一样的 PDF，但一张一张读文件、直接写到磁盘，不把整组照片同时放进内存。 */
export declare function photosToPdfFile(files: readonly string[], out: string): Promise<void>;
//# sourceMappingURL=photo-pdf.d.ts.map