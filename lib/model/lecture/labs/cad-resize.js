import { clamp, fmt } from './lab-kit.js';
/** Use the entered decimals as integer drawing units when they fit. In particular,
 * 69.7 + 10.4 must meet 80.1 without admitting any neighbouring plate widths. */
function drawingUnits(...sizes) {
    const places = Math.max(...sizes.map(v => String(v).split('.')[1]?.length ?? 0));
    const scale = 10 ** places;
    const units = (v) => Math.round(v * scale);
    return sizes.every(v => units(v) <= Number.MAX_SAFE_INTEGER / 4 && units(v) / scale === v)
        ? { units, scale } : { units: (v) => v, scale: 1 };
}
export function alignedWidth(left, right) {
    const { units, scale } = drawingUnits(left, right);
    return (units(left) + units(right)) / scale;
}
/** Linear resize with an exact stop at an interior geometric boundary. */
export function resize(start, end, limit, t) {
    const { units, scale } = drawingUnits(start, end, limit);
    const a = units(start), b = units(end), c = units(limit), f = clamp(t / 4);
    const crossing = c > Math.min(a, b) && c < Math.max(a, b) ? 4 * (c - a) / (b - a) : undefined;
    const value = t === crossing ? limit : f === 0 ? start : f === 1 ? end : (a + (b - a) * f) / scale;
    return { value, crossing };
}
/** Do not show a false equality if separately rounded dimensions no longer add up. */
export function subtraction(total, part, rest) {
    const a = fmt(total), b = fmt(part), c = fmt(rest);
    const error = Math.abs(Number(a) - Number(b) - Number(c));
    return error > Math.abs(Number(c)) * 1e-10 ? c : `${a} − ${b} = ${c}`;
}
//# sourceMappingURL=cad-resize.js.map