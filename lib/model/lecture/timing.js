/** 说话和动作的时长估算。语音引擎给了真实进度就用真实的，没给才用这里的估算。 */
import { parseInk, unitsOf, weightOf } from './ink.js';
/** 每秒约 4.8 个汉字或 15 个字母，句读再停一下。 */
export function speechMs(text, rate = 1) {
    const wide = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) ?? []).length;
    const narrow = (text.match(/[A-Za-z0-9]/g) ?? []).length;
    const stops = (text.match(/[。！？.!?]/g) ?? []).length;
    const commas = (text.match(/[，、；：,;:]/g) ?? []).length;
    return Math.max(500, (wide / 4.8 + narrow / 15) * 1000 + stops * 300 + commas * 150) / rate;
}
/** 按句子切开。每句单独朗读：字幕跟着换，暂停后从这一句开头接着讲。 */
export function sentencesOf(text) {
    const parts = text.trim().match(/[^。！？!?.\n]+(?:[。！？!?]+|\.(?=\s|$)|\.|\n|$)["”’）)]*/g) ?? [];
    const out = [];
    for (const part of parts) {
        const piece = part.replace(/\s+/g, ' ');
        const previous = out.at(-1);
        // 小数点、缩写和太短的碎片并回上一句
        if (previous !== undefined && (piece.trim().length < 3 || (previous.endsWith('.') && !/^\s/.test(piece)))) {
            out[out.length - 1] = previous + piece;
        }
        else
            out.push(piece);
    }
    return out.map((piece) => piece.trim()).filter(Boolean);
}
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/** 一个动作演多久。写字尽量和这句话一起写完，字多也不会拖。 */
export function actionMs(action, spokenMs) {
    switch (action?.type) {
        case undefined: return 0;
        case 'write': {
            const count = Math.max(1, unitsOf(parseInk(action.text)).reduce((sum, unit) => sum + weightOf(unit), 0));
            return count * clamp((spokenMs * 0.85) / count, 16, 70);
        }
        case 'derive': return clamp(spokenMs * 0.85, action.lines.length * 700, action.lines.length * 2400);
        case 'mark':
        case 'cross': return 750;
        case 'diagram': return clamp(action.nodes.length * 320 + action.edges.length * 260, 900, 4200);
        case 'send': return 1500;
        case 'set': return 700;
        case 'plot': return 1700;
        case 'point': return action.tangent ? 1800 : 1200;
        case 'curve': return 1500;
        case 'area': return 1300;
        case 'plane': return clamp(700 + action.vectors.length * 550, 1000, 3600);
        case 'vector': return 1400;
        // 平面变形是最值得看清楚的一下，慢一点
        case 'transform': return 2600;
        case 'table': return clamp(action.rows.length * 380, 700, 3000);
        case 'light': return 600;
        case 'fill': return 900;
        case 'bars': return clamp(action.items.length * 300, 900, 2200);
        case 'timeline': return clamp(spokenMs * 0.8, action.events.length * 400, action.events.length * 1600);
        case 'term': return clamp(spokenMs * 0.6, 1400, 4200);
        case 'brace': return clamp(spokenMs * 0.8, action.items.length * 420, action.items.length * 1600);
        case 'versus': return clamp(spokenMs * 0.8, 1200, (action.left.points.length + action.right.points.length) * 900);
        case 'picture': return 900;
        case 'page':
        case 'exam':
        case 'clip': return 1100;
        case 'molecule': return 1500;
        case 'circuit': return 1600;
        case 'physics':
        case 'tune': return action.at === 0 ? 300 : clamp(spokenMs * 0.88, 2600, 6800);
        case 'ray': return 1700;
        // 角度慢慢转过去，才看得见光是怎么跟着拐的
        case 'adjust': return action.angle === undefined ? 1100 : 2400;
        case 'scene': return clamp(action.parts.length * 420, 900, 3600);
        case 'grow': return action.spread ? 1200 + action.spread * 900 : clamp((action.add?.length ?? 0) * 420, 1000, 4200);
        case 'show': return 500;
        case 'ask': return 250;
    }
}
/** DeepSeek 语音合成的音色：海星是女声，暗潮是男声。 */
export const CLOUD_VOICES = ['stella', 'tide'];
//# sourceMappingURL=timing.js.map