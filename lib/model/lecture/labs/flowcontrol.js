import { domain } from '../physics/controls.js';
import { ctl, fmt, lab, pick, stop, tex } from './lab-kit.js';
// 窗口是已经发出未确认的总量上限。先减在途量，最后才对 MSS 取整。
export function allowance(p) {
    const cap = Math.min(p.rwnd, p.cwnd), step = p.bytes ? p.mss : 1;
    const free = Math.max(0, cap - p.flight), ratio = free / step;
    const full = Math.floor(ratio), remainder = free - step * full;
    const limiting = p.rwnd === p.cwnd ? 'both' : p.rwnd < p.cwnd ? 'rwnd' : 'cwnd';
    return { cap, step, free, full, remainder, limiting, unit: p.bytes ? 'B' : 'MSS' };
}
export const limitName = (p, zh) => {
    const a = allowance(p);
    if (a.limiting === 'both')
        return zh ? '两个窗口同样大' : 'Equal windows';
    return a.limiting === 'rwnd' ? (zh ? '接收窗口 rwnd' : 'Receive window rwnd') : (zh ? '拥塞窗口 cwnd' : 'Congestion window cwnd');
};
const amount = (key, zh, en, value) => domain(ctl(key, zh, en, 0, 16, value, 1, '', true), 0, 1e9);
const remaining = (p, zh) => {
    const a = allowance(p);
    if (!p.rwnd)
        return zh ? '接收方通告零窗口，普通新数据先停。单凭这个信号，不能断言网络拥塞。零窗口探测另算。' :
            'A zero advertised window stops ordinary new data. It does not prove congestion. Zero-window probes are separate.';
    if (a.cap < p.flight)
        return zh ? '在途数据已超过新上限。剩余名额按 0 计，已经发出的数据仍在途中。' :
            'Outstanding data exceeds the new cap. No new data fits, but the sent data remains in flight.';
    const name = limitName(p, zh);
    return zh ? `${name}。在途的 ${p.flight} ${a.unit} 已算在上限 ${a.cap} ${a.unit} 内。${a.remainder ? '余下 ' + a.remainder + ' B 不够再凑一整段。' : ''}` :
        `${name}. The ${p.flight} ${a.unit} already sent counts toward the ${a.cap} ${a.unit} cap.${a.remainder ? ' The last ' + a.remainder + ' B cannot fill another segment.' : ''}`;
};
export const models = {
    flightcap: lab({
        cue: /TCP.{0,20}(?:流量控制.{0,15}拥塞控制|拥塞控制.{0,15}流量控制|双窗口|零窗|滑动窗口(?:为|是)?(?:零|0)|剩余发送|可发整段)|(?:rwnd|接收窗口|接收端通告|receiver (?:advertised )?window).{0,50}(?:cwnd|拥塞窗口|congestion window|在途|未确认)|(?:cwnd|拥塞窗口|congestion window).{0,50}(?:rwnd|接收窗口|receiver window)|\brwnd\s*(?:=|为)?\s*0\b|TCP.{0,25}(?:send allowance|flow and congestion control|zero.window)/i,
        title: ['TCP 流量控制与拥塞控制', 'TCP flow and congestion control'],
        why: ['两个窗口都还开着，能把较小的那个全部用来发新数据吗？', 'Is the entire smaller window available for new data?'],
        assume: ['普通 TCP 发送，数据充足，只考虑两个窗口和在途量。按整段发送，不含重传、探测和应用限制。窗口和在途量共用单位。',
            'Ordinary new TCP data, whole segments only. Use one unit for rwnd, cwnd and flight. bytes=1 requires MSS in bytes. No retransmission, probes or other limits.'],
        controls: [amount('rwnd', '接收窗口 rwnd', 'Receive window rwnd', 4), amount('cwnd', '拥塞窗口 cwnd', 'Congestion window cwnd', 8),
            amount('flight', '已发未确认', 'In flight', 3), pick('bytes', '共同单位', 'Window units', [['整段 MSS', 'MSS'], ['字节 B', 'Bytes']]),
            domain(ctl('mss', '每段字节数', 'Segment size', 100, 2000, 1000, 50, 'B', true), 1, 65535)],
        fields: [['full', '还能发的整段数', 'More full segments', '', 0], ['cap', '在途上限', 'Flight cap'], ['flight', '在途数据', 'In flight'],
            ['free', '剩余可用量', 'Available'], ['limit', '约束', 'Limiting window'], ['remainder', '不满整段的余量', 'Remainder']],
        data(p, _, zh) {
            const s = allowance(p), number = (v) => fmt(v) + ' ' + s.unit;
            return [s.full, number(s.cap), number(p.flight), number(s.free), limitName(p, zh), number(s.remainder)];
        },
        inline: ['full', 'cap', 'flight', 'limit'],
        marks: () => [stop('start', '两个窗口', 'Windows', 0), stop('cap', '取较小值', 'Lower limit', 1), stop('flight', '扣去在途', 'Deduct flight', 2), stop('end', '按整段算', 'Whole segments', 3)],
        duration: 3, primary: 'rwnd', compare: p => ({ ...p, rwnd: p.rwnd >= p.cwnd ? (p.rwnd ? Math.floor(p.rwnd / 2) : 1) : Math.min(1e9, p.cwnd + 2) }),
        frame: (_, t, zh) => (zh ? ['两个窗口', '找共同上限', '扣去在途量', '只发整段'] : ['Windows', 'Find the cap', 'Subtract flight', 'Whole segments'])[Math.floor(t)],
        given: (p, zh) => `rwnd = ${p.rwnd} · cwnd = ${p.cwnd} · ${zh ? '在途' : 'in flight'} ${p.flight} ${p.bytes ? 'B · MSS = ' + p.mss + ' B' : 'MSS'}`,
        hint: ['拖两个窗口的端点，或把在途段数改大。看哪边先卡住。', 'Drag either window end or increase the amount in flight. Which limit binds first?'],
        note: (p, _, zh) => remaining(p, zh),
        math: [tex `W=\min(\mathrm{rwnd},\mathrm{cwnd})`, tex `N=\left\lfloor\frac{\max(0,W-\mathrm{flight})}{\mathrm{MSS}}\right\rfloor`],
        forecast: {
            at: 'end', direct: true, label: '还能发的整段数', en: 'Additional full segments', unit: '',
            scale: p => ({ min: 0, max: Math.max(1, Math.ceil(Math.max(p.rwnd, p.cwnd) / allowance(p).step)), start: 0, step: 1 }),
            read: p => allowance(p).full, explain: (p, _, zh) => remaining(p, zh),
        },
        source: 'TCP congestion control · RFC 5681, Sections 2–3 · https://www.rfc-editor.org/rfc/rfc5681#section-2 · RFC 9293, 3.8.6.1 · https://www.rfc-editor.org/rfc/rfc9293#section-3.8.6.1',
    }),
};
//# sourceMappingURL=flowcontrol.js.map