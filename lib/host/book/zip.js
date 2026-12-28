export const ZIP_LIMITS = {
    entries: 5000,
    uncompressed: 512 * 1024 * 1024,
    ratio: 100,
    entry: 256 * 1024 * 1024,
};
const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const ZIP64 = 0xffffffff;
/** 读中央目录；不是 ZIP、被截断或用了 ZIP64 时返回 undefined。 */
export function zipStats(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const least = Math.max(0, bytes.length - 22 - 0xffff);
    let eocd = -1;
    for (let at = bytes.length - 22; at >= least; at -= 1) {
        if (view.getUint32(at, true) === EOCD) {
            eocd = at;
            break;
        }
    }
    if (eocd < 0)
        return undefined;
    const entries = view.getUint16(eocd + 10, true);
    const cdSize = view.getUint32(eocd + 12, true);
    const cdOffset = view.getUint32(eocd + 16, true);
    if (entries === 0xffff || cdSize === ZIP64 || cdOffset === ZIP64)
        return undefined;
    if (cdOffset + cdSize > bytes.length)
        return undefined;
    let at = cdOffset;
    let compressed = 0;
    let uncompressed = 0;
    for (let i = 0; i < entries; i += 1) {
        if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL)
            return undefined;
        const packed = view.getUint32(at + 20, true);
        const plain = view.getUint32(at + 24, true);
        if (packed === ZIP64 || plain === ZIP64)
            return undefined;
        const name = view.getUint16(at + 28, true);
        const extra = view.getUint16(at + 30, true);
        const comment = view.getUint16(at + 32, true);
        at += 46 + name + extra + comment;
        if (at > bytes.length)
            return undefined;
        compressed += packed;
        uncompressed += plain;
    }
    return { entries, compressed, uncompressed };
}
/** 像不像解压炸弹：不是 ZIP、条目/总量/压缩比/单条目超过上限。 */
export function zipBomb(bytes) {
    const stats = zipStats(bytes);
    if (!stats) {
        // 不是完整 ZIP 的交给转换器去拒；只有带 ZIP64 哨兵值的才在这里拦。
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const eocd = findEocd(view, bytes.length);
        if (eocd < 0)
            return false;
        return view.getUint16(eocd + 10, true) === 0xffff || view.getUint32(eocd + 12, true) === ZIP64 || view.getUint32(eocd + 16, true) === ZIP64;
    }
    if (stats.entries > ZIP_LIMITS.entries)
        return true;
    if (stats.uncompressed > ZIP_LIMITS.uncompressed)
        return true;
    if (stats.compressed === 0 ? stats.uncompressed > 0 : stats.uncompressed / stats.compressed > ZIP_LIMITS.ratio)
        return true;
    // 单条目上限：再扫一遍，避免为了一个超大条目把总量算进去以后才发现。
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const eocd = findEocd(view, bytes.length);
    if (eocd < 0)
        return true;
    const entries = view.getUint16(eocd + 10, true);
    let at = view.getUint32(eocd + 16, true);
    for (let i = 0; i < entries; i += 1) {
        const plain = view.getUint32(at + 24, true);
        if (plain > ZIP_LIMITS.entry)
            return true;
        at += 46 + view.getUint16(at + 28, true) + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return false;
}
function findEocd(view, length) {
    const least = Math.max(0, length - 22 - 0xffff);
    for (let at = length - 22; at >= least; at -= 1)
        if (view.getUint32(at, true) === EOCD)
            return at;
    return -1;
}
//# sourceMappingURL=zip.js.map