import { lab, ctl, pick, stop, tex, clamp } from './lab-kit.js';
import { domain } from '../physics/controls.js';
import { ints } from './step-film.js';
function split(parts, mtu, df) {
    const result = [], room = mtu - 20, full = 8 * Math.floor(room / 8);
    for (const part of parts) {
        if (df && part.size > room)
            return [];
        let start = part.start, left = part.size;
        while (left > 0) {
            const size = left > room ? full : left;
            result.push({ start, size, more: left > size || part.more });
            start += size;
            left -= size;
        }
    }
    return result;
}
export function routeIP(p) {
    // 教学路由表只覆盖文档网段 192.0.2.0/24。
    const routes = [{ net: 0, bits: 24, via: 'A' }, { net: 128, bits: 25, via: 'B' }, { net: 192, bits: 26, via: 'C' }];
    const match = routes.filter(r => Math.floor(p.dest / 2 ** (32 - r.bits)) === r.net / 2 ** (32 - r.bits));
    const first = split([{ start: 0, size: p.payload, more: false }], p.mtu, !!p.df);
    const next = split(first, p.next, !!p.df);
    return { routes, match, chosen: match.at(-1), first, next, drop: !first.length ? 1 : !next.length ? 2 : 0 };
}
export function inspectIP(p, t) {
    const a = routeIP(p), hop = t < 2 ? 0 : t < 3 ? 1 : 2;
    const parts = hop === 1 ? a.first : hop === 2 ? a.next : [{ start: 0, size: p.payload, more: false }];
    const part = parts.find(v => p.probe >= v.start && p.probe < v.start + v.size);
    return { ...a, hop, parts, part, dropped: a.drop && hop >= a.drop };
}
const routeNote = (p, t, zh) => {
    const a = inspectIP(p, t);
    if (t < 1)
        return zh ? '目标地址的前 24 位相同，再看最后一个字节。' : 'The first 24 bits match. Compare the last byte.';
    if (!a.hop)
        return zh ? `取匹配位数最多的 /${a.chosen.bits}，交给 ${a.chosen.via}。` : `Choose the longest match /${a.chosen.bits} via ${a.chosen.via}.`;
    if (a.dropped)
        return zh ? `第 ${a.drop} 跳超过 MTU 又不许分片，丢弃。` : `Hop ${a.drop} exceeds its MTU with DF set. Drop.`;
    if (!a.part)
        return zh ? '探针超过有效载荷，选一个包内字节。' : 'Probe outside payload. Pick a byte inside.';
    return zh ? '偏移始终相对于原始数据开头，单位是 8 字节。' : 'Offsets stay relative to the original payload, in units of eight bytes.';
};
// C31. 8 个等长数据段，接收端保留乱序数据。相同 ACK 按到达顺序计数。
// 轮次的发送上限固定，用来隔离流控和拥塞控制，不以墙钟计超时。
export function windowTrace(p) {
    const n = 8, limit = p.window, missing = p.loss;
    let base = 0, next = 0, dup = 0, drop = false, retry = 0;
    const stored = new Set();
    const frames = [];
    function put(kind, id = 0) { frames.push({ kind, id, base, next, dup, drop, retry, stored: [...stored] }); }
    function arrive(id) {
        stored.add(id);
        const old = base;
        while (stored.has(base + 1))
            base++;
        if (base === old)
            dup++;
        else
            dup = 0;
        put(base === old ? 'duplicate' : 'ack', id);
    }
    put('open');
    while (base < n) {
        const waiting = [];
        while (next < Math.min(n, base + limit)) {
            next++;
            waiting.push(next);
            put('send', next);
        }
        for (const id of waiting) {
            if (!drop && id === missing) {
                drop = true;
                put('lost', id);
            }
            else
                arrive(id);
            if (dup === 3 && retry === 0) {
                retry = base + 1;
                put('fast', retry);
            }
        }
        if (retry > base) {
            arrive(retry);
        }
        else if (base < n && next === Math.min(n, base + limit)) {
            retry = base + 1;
            put('timeout', retry);
            arrive(retry);
        }
    }
    return frames;
}
const events = {
    open: ['窗口刚打开', 'Open window'], send: ['发送', 'Send'], lost: ['途中丢失', 'Lost'], ack: ['收到段', 'Segment received'],
    duplicate: ['乱序收到段', 'Out-of-order segment'], fast: ['快速重传', 'Fast retransmit'], timeout: ['超时重传', 'Timeout retransmit'],
};
export function tcpEvent(p, t, zh) {
    const frames = windowTrace(p), time = clamp(t || 0, 0, frames.length - 1), i = Math.floor(time);
    const v = frames[i], name = events[v.kind][zh ? 0 : 1];
    const last = Math.min(8, v.base + p.window);
    return { v, frames, i, f: time - i, word: name + (v.id ? ' · ' + v.id : ''), ack: 1 + p.bytes * v.base, last, slots: last - v.next };
}
const tcpNote = (p, t, zh) => {
    const { v, word, last, slots } = tcpEvent(p, t, zh);
    if (v.kind === 'duplicate' || v.kind === 'ack') {
        const why = v.kind === 'duplicate' ? (zh ? '后到的段先缓存，累计 ACK 没变。' : 'Out-of-order data stays buffered. The cumulative ACK is unchanged. ') :
            (zh ? 'ACK 指下一个要收的字节。' : 'ACK identifies the next byte needed. ');
        if (v.base === 8)
            return why + (zh ? '8 段都收齐了。' : 'All 8 segments have arrived.');
        return why + (zh ? '发送窗口最远到第 ' + last + ' 段，还能新发 ' + slots + ' 段。' : 'The window ends at segment ' + last + ', leaving ' + slots + ' new slots.');
    }
    if (v.kind === 'timeout')
        return zh ? '凑不齐 3 次重复确认，等超时再补。' : 'Too few duplicate ACKs. Resend on timeout.';
    if (v.kind === 'fast')
        return zh ? '收到了 3 次重复确认，先补最左边的缺口。' : 'Three duplicate ACKs. Retransmit the first gap.';
    return word + (zh ? '。ACK 是下一个需要的字节号。' : '. ACK is the next byte needed.');
};
// C32. Reno 的教学轮次图。快速恢复只画退出恢复后的值，省略重复 ACK 导致的临时膨胀。
export function saw(p) {
    let cwnd = 1, threshold = p.threshold;
    return ints(26).map(i => {
        const event = cwnd >= p.lossAt ? (p.timeout ? 'timeout' : 'fast') : cwnd < threshold ? 'slow' : 'avoid';
        const at = { i, cwnd, threshold, event };
        if (event === 'slow')
            cwnd = Math.min(threshold, cwnd * 2);
        if (event === 'avoid')
            cwnd++;
        if (event === 'fast' || event === 'timeout') {
            threshold = Math.max(2, Math.floor(cwnd / 2));
            cwnd = event === 'fast' ? threshold : 1;
        }
        return at;
    });
}
export function roundText(kind, zh) {
    if (kind === 'fast')
        return zh ? '丢包 · 快速恢复' : 'Loss · fast recovery';
    if (kind === 'timeout')
        return zh ? '丢包 · 超时' : 'Loss · timeout';
    return kind === 'slow' ? (zh ? '慢启动' : 'Slow start') : (zh ? '拥塞避免' : 'Congestion avoidance');
}
export const transport = {
    iproute: lab({
        cue: /IP(?:v4)?\s*(?:分片|子网|转发)|子网掩码|^路由表$|最长前缀(?:匹配)?|逐跳转发|IP(?:v4)? fragmentation|longest prefix match|subnet mask/i,
        title: ['IP 分片与最长前缀匹配', 'IPv4 fragmentation and longest prefix match'],
        why: ['3 条路由都能匹配，路由器要把后面的整条路都算好才发吗？', 'With three matching routes, must the router decide every later hop?'],
        controls: [ctl('dest', '目标地址末字节', 'Last octet', 0, 255, 203, 1, '', true),
            domain(ctl('payload', '原数据', 'Payload', 1, 5000, 4000, 1, 'B', true), 1, 65515, 'IPv4 20-byte header and total length at most 65535 bytes'),
            ...['mtu', 'next'].map((k, i) => domain(ctl(k, `第 ${i + 1} 跳 MTU`, `Hop ${i + 1} MTU`, 68, 2000, i ? 620 : 1500, 1, 'B', true), 68, 65535)),
            pick('df', '能否分片', 'Fragmentation', [['允许', 'Allowed'], ['禁止分片', 'DF set']]),
            domain(ctl('probe', '要追的字节（从 0 起）', 'Probe index', 0, 4500, 1500, 1, 'B', true), 0, 65514)],
        compare: ['dest', 90, 203], duration: 3, inline: ['prefix', 'via', 'n', 'size', 'offset', 'mf'],
        fields: [['prefix', '最长匹配', 'Longest match'], ['via', '下一跳', 'Next hop'], ['n', '当前片数', 'Fragments'], ['size', '选中片的数据', 'Selected payload', 'B'], ['offset', '片偏移', 'Offset', '×8 B'], ['mf', '还有后片 MF', 'More fragments']],
        data: (p, t) => { const a = inspectIP(p, t); return [t >= 1 ? '/' + a.chosen.bits : '—', t >= 1 ? a.chosen.via : '—', a.parts.length, a.part?.size ?? '—', a.part ? a.part.start / 8 : '—', a.part ? Number(a.part.more) : '—']; },
        marks: () => [stop('route', '选下一跳', 'Next hop', 1), stop('first', '第 1 跳', 'Hop 1', 2), stop('next', '第 2 跳', 'Hop 2', 3)],
        hint: ['拖动数据条上的点。看选中字节在两跳后落到哪一片。', 'Drag the payload marker to track one byte across both links.'],
        note: routeNote, feedback: routeNote,
        assume: ['只演示 192.0.2.0/24 内的教学路由表。每条路径接同样的第 2 段链路。IPv4 无选项，首部 20 B。分片保留相对原包的偏移，目的地才重组。', 'Teaching routes within 192.0.2.0/24. All routes face the same second link. IPv4 without options, 20-byte headers. Only the destination reassembles.'],
        math: [tex `L_{\rm nonfinal}\le8\lfloor(\mathrm{MTU}-20)/8\rfloor`],
        source: 'RFC 791 3.1, RFC 1812 5.2.4.3 · Longest match',
    }),
    tcpwindow: lab({
        cue: /滑动窗口(?:协议|流控)|TCP.{0,6}(?:丢包|重传|窗口|流量控制)|累计确认|快速重传|tcp.{0,10}(?:window|retransmi|flow control)|sliding window protocol/i,
        title: ['TCP 滑动窗口与丢包重传', 'TCP sliding window and retransmission'],
        why: ['第 2 段丢了，收到了第 3、4 段，累计 ACK 能越过缺口吗？', 'Segment 2 is lost. Can ACK skip to segments 3 and 4?'],
        controls: [ctl('window', '发送上限', 'Send cap', 1, 8, 4, 1, 'MSS', true), ctl('loss', '丢第几段，0 不丢', 'Lost segment, 0 for none', 0, 8, 2, 1, '', true),
            domain(ctl('bytes', '每段字节', 'Segment size', 1, 1500, 100, 1, 'B', true), 1, 65495)],
        compare: ['window', 1, 4], duration: p => windowTrace(p).length - 1, inline: ['ack', 'sent', 'dup', 'retry'],
        fields: [['ack', '累计 ACK', 'ACK'], ['sent', '已发不同段', 'Distinct sent'], ['dup', '连续重复 ACK', 'Duplicate ACKs'], ['retry', '重传的段', 'Retransmitted']],
        data: (p, t) => { const { v, ack } = tcpEvent(p, t, false); return [ack, v.next, v.dup, v.retry || '—']; },
        marks: p => {
            const a = windowTrace(p), at = (k) => a.findIndex(v => v.kind === k);
            const retry = Math.max(at('timeout'), at('fast'));
            const first = a.findIndex(v => v.kind === 'ack' || v.kind === 'duplicate');
            const next = a.findIndex((v, i) => i > p.window && (v.kind === 'send' || v.kind === 'fast' || v.kind === 'timeout'));
            const batch = next > 0 ? next - 1 : a.length - 1;
            return [stop('burst', '第一批已发', 'First flight', p.window), ...(at('lost') > 0 ? [stop('loss', '丢段', 'Lost', at('lost'))] : []),
                stop('firstAck', '第 1 次确认', 'First ACK', first), stop('batch', '首批反馈后', 'After first batch', batch),
                ...(retry >= 0 ? [stop('retry', '补缺口', 'Retransmit', retry)] : []), stop('end', '收齐', 'Complete', a.length - 1)].sort((a, b) => a.t - b.t);
        },
        frame: (p, t, zh) => tcpEvent(p, t, zh).word, hint: ['点一个段让它丢一次。调小窗口，看能不能收到 3 次重复 ACK。', 'Pick a segment to lose once. Reduce the window and count duplicate ACKs.'],
        note: tcpNote, feedback: tcpNote,
        assume: ['数据从字节 1 开始，8 个等长段。按批发满、按序反馈，丢一次，缓存乱序段，逐段确认。固定发送上限，丢段选 0 表示不丢。省略拥塞窗口变化、延迟 ACK、SACK 和计时细节。', 'Eight equal segments starting at byte 1. Fill then process feedback. At most one loss. Buffer out-of-order data, ACK each arrival. Fixed cap. No cwnd dynamics, delayed ACK, SACK or timer durations.'],
        source: 'RFC 9293 · Send window. RFC 5681 3.2 · Fast retransmit',
    }),
    congestion: lab({
        cue: /拥塞控制|拥塞窗口|慢启动|拥塞避免|TCP Reno|congestion control|congestion window|slow start/i,
        title: ['TCP 拥塞控制', 'TCP congestion control'],
        why: ['同样是丢包，等到超时和提前收到重复 ACK，下一轮从同样大的窗口开始吗？', 'After a loss, do a timeout and three duplicate ACKs leave the same window?'],
        controls: [ctl('threshold', '初始慢启动阈值', 'Initial ssthresh', 2, 32, 8, 1, 'MSS', true),
            ctl('lossAt', '达到此窗口发生丢包', 'Loss at window', 4, 32, 12, 1, 'MSS', true),
            pick('timeout', '发现丢包', 'Loss signal', [['3 次重复 ACK', '3 duplicate ACKs'], ['超时', 'Timeout']])],
        compare: ['timeout', 1, 0], duration: 25, inline: ['cwnd', 'ssthresh', 'step'],
        fields: [['cwnd', '拥塞窗口', 'cwnd', 'MSS'], ['ssthresh', '慢启动阈值', 'ssthresh', 'MSS'], ['step', '下一步', 'Next action']],
        data: (p, t, zh) => { const a = saw(p)[Math.floor(t)]; return [a.cwnd, a.threshold, roundText(a.event, zh)]; },
        marks: p => {
            const i = saw(p).findIndex(a => a.cwnd >= p.lossAt);
            return [stop('first', '第一轮后', 'First round', 1), ...(i >= 0 && i < 25 ? [stop('loss', '首次丢包', 'First loss', i), ...(i + 1 < 25 ? [stop('after', '恢复后', 'After loss', i + 1)] : [])] : []), stop('end', '第 25 轮', 'Round 25', 25)];
        },
        frame: (_, t, zh) => zh ? `第 ${Math.floor(t)} 轮` : 'Round ' + Math.floor(t),
        hint: ['拖窗口曲线上的点，停在首次丢包前后。对比超时的情况。', 'Scrub the curve across the first loss. Compare with a timeout.'],
        note: ['慢启动每轮翻倍到阈值，之后每轮加 1。到设定窗口模拟丢包。', 'Double up to the threshold, then add one per round. A set window triggers a simulated loss.'],
        assume: ['简化 Reno，初始 1 MSS。按轮近似，发送满窗。丢包后阈值取在途段数的一半向下取整，至少 2。快速恢复画退出后的窗口，超时回 1。', 'Simplified Reno, initial 1 MSS. Full-window rounds. On loss, threshold halves flight size in whole segments, minimum 2. Show exit from fast recovery. Timeout restarts at 1.'],
        caption: ['横轴为轮次，省略快速恢复时临时增大的窗口和超时等待。', 'Rounds, omitting temporary inflation and timeout duration.'],
        source: 'RFC 5681 3.1–3.2 · Reno, round approximation',
    }),
};
//# sourceMappingURL=memory-net.js.map