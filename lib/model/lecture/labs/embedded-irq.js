import { ctl, lab, pick, stop } from './lab-kit.js';
// 第 k 拍占据 (k−1, k]。在右边界先记请求和撤销屏蔽，再判能否响应。
// 进入和返回都发生在拍末。下一段真正占用 CPU 从下一拍开始。
export function irq(p, t) {
    const request = p.request, unmask = p.unmask, boundary = p.boundary, next = p.next, service = p.service;
    const ready = Math.max(request, unmask);
    const accept = ready <= boundary ? boundary : ready <= next ? next : null;
    const first = accept === null ? null : accept + 1;
    const back = accept !== null && service ? accept + service : null;
    const resume = back === null ? null : back + 1;
    const end = resume ?? first ?? ready;
    const time = Math.max(0, Math.min(t, end)), tick = Math.ceil(time);
    const arrived = time >= request, masked = time < unmask, accepted = accept !== null && time >= accept;
    const started = accept !== null && time > accept, returned = back !== null && time >= back, resumed = back !== null && time > back;
    return { request, unmask, boundary, next, service, ready, accept, first, back, resume, end, time, tick,
        arrived, masked, pending: arrived && !accepted, accepted, started, returned, resumed };
}
export function irqFrame(a, zh) {
    if (!a.time)
        return zh ? '开始前' : 'Start';
    return Number.isInteger(a.time) ? zh ? `第 ${a.tick} 拍末` : `End of tick ${a.tick}` : zh ? `第 ${a.tick} 拍内` : `Tick ${a.tick}`;
}
export function irqStatus(a, zh) {
    if (a.resumed)
        return zh ? '主程序执行下一条' : 'Main resumes';
    if (a.returned)
        return zh ? '处理结束，返回' : 'Return from ISR';
    if (a.started)
        return zh ? '执行处理程序' : 'ISR running';
    if (a.accepted)
        return zh ? '响应并转入处理' : 'IRQ accepted';
    if (a.pending)
        return a.masked ? zh ? '挂起，仍被屏蔽' : 'Pending · masked' :
            a.accept === null ? zh ? '挂起，边界未给' : 'Boundary unknown' : zh ? '挂起，等待指令结束' : 'Awaiting boundary';
    if (a.time === a.boundary)
        return zh ? '当前指令结束' : 'Instruction ends';
    return zh ? '尚无请求' : 'No request yet';
}
function issue(p, zh) {
    const a = irq(p, 0);
    if (a.accept !== null)
        return [];
    return [zh ? `还缺第 ${a.ready} 拍末或之后首个指令边界。请补充“后续边界”。` :
            `Set the next boundary at or after the end of tick ${a.ready}.`];
}
function explain(p, t, zh) {
    const a = irq(p, t);
    if (a.accept === null)
        return issue(p, zh)[0];
    if (a.resumed)
        return zh ? `第 ${a.back} 拍末返回。第 ${a.resume} 拍开始执行主程序的下一条指令。` :
            `The ISR returns at the end of tick ${a.back}. The next main instruction starts in tick ${a.resume}.`;
    if (a.returned)
        return zh ? `从第 ${a.first} 拍起，处理共占 ${a.service} 拍。本拍末返回，下一拍才继续主程序。` :
            `The ISR ran for ${a.service} ${a.service === 1 ? 'tick' : 'ticks'} starting in tick ${a.first}. It returns now. Main resumes next tick.`;
    if (a.started)
        return zh ? `第 ${a.accept} 拍末转入，第 ${a.first} 拍开始处理。` + (a.service ? `共占 ${a.service} 拍。` : '处理时长未给，返回时刻未定。') :
            `Entry at the end of tick ${a.accept}. Execution begins in tick ${a.first}. ` + (a.service ? `Duration in ticks is ${a.service}.` : 'Return time needs the ISR length.');
    if (a.accepted) {
        const why = a.unmask === a.accept ? zh ? '解除屏蔽立即生效，恰逢指令结束。' : 'The mask clears at an instruction boundary. ' :
            zh ? '请求已到，未受屏蔽，指令刚好结束。' : 'The request is present and unmasked at the instruction boundary. ';
        return why + (zh ? `本拍末转入，第 ${a.first} 拍开始执行。` : `Enter now and execute in tick ${a.first}.`);
    }
    if (!a.pending && a.time === a.boundary)
        return zh ? '当前指令已结束。中断请求还没到，主程序继续执行。' :
            'The instruction ends before the request arrives. Main continues.';
    if (!a.pending)
        return zh ? `主程序正在运行。请求将在第 ${a.request} 拍末到达。` :
            `Main is running. The request arrives at the end of tick ${a.request}.`;
    if (a.masked)
        return a.time === a.boundary ? zh ? '指令已结束，屏蔽仍有效。请求保持挂起，CPU 继续运行主程序。' :
            'The instruction ends with the mask still in force. The request stays pending and main continues.' :
            zh ? `请求保持挂起，屏蔽将在第 ${a.unmask} 拍末解除。` : `The request stays pending. The mask clears at the end of tick ${a.unmask}.`;
    return zh ? '请求已挂起。CPU 只在指令结束时响应，先让正在执行的指令完成。' :
        'The request is pending. The CPU must finish the current instruction before it can respond.';
}
function irqStops(p) {
    const { request, unmask, boundary, accept, first, back, resume, end } = irq(p, 0);
    const marks = [stop('start', '开始', 'Start', 0)];
    if (accept === null)
        return [...marks, stop('end', '补条件', 'More needed', end)];
    if (request < accept)
        marks.push(stop('request', '请求', 'Request', request));
    if (boundary < accept && boundary !== request)
        marks.push(stop('boundary', '指令末', 'Boundary', boundary));
    if (unmask && unmask < accept && unmask !== boundary && unmask !== request)
        marks.push(stop('unmask', '解除', 'Unmask', unmask));
    marks.push(stop('accept', unmask === accept ? '解除并响应' : request === accept ? '请求并响应' : '响应', unmask === accept ? 'Unmask + accept' : request === accept ? 'Request + accept' : 'Accept', accept), stop('first', '处理首拍', 'ISR starts', first - .5));
    if (back !== null)
        marks.push(stop('return', '返回', 'Return', back), stop('resume', '下一条', 'Resume', resume - .5));
    return [...marks, stop('end', '终点', 'End', end)].sort((a, b) => a.t - b.t);
}
function edge(key, label, en, zero, initial) {
    const choices = [zero];
    for (let i = 1; i <= 8; i++)
        choices.push(key === 'unmask' ? [`至第 ${i} 拍末`, `Until tick ${i} ends`] : [`第 ${i} 拍末`, `End of tick ${i}`]);
    return pick(key, label, en, choices, initial);
}
// 可标范围只取决于题设上限。公开拍号都能用键盘或指针选择。
export const irqScale = (p) => ({ min: 1, max: Math.max(10, p.service + 9), step: 1, start: 1 });
export const interrupt = lab({
    cue: /中断(?:响应|时序|屏蔽|请求|处理程序)|(?:简化 CPU|指令结束|拍末|边界).{0,56}中断|中断.{0,64}(?:指令|拍末|拍起|挂起|嵌套)|\bIRQ\b|\binterrupt (?:timing|handler|latency|mask|request|response)|(?:CPU|instruction boundar|clock cycle).{0,64}interrupt/i,
    title: ['中断请求与响应', 'Interrupt timing'],
    why: ['收到请求就开始处理吗？', 'Does an interrupt run immediately?'],
    controls: [
        edge('unmask', '屏蔽设置', 'Mask', ['未屏蔽', 'Off'], 0),
        ctl('request', '请求到达的拍末', 'Request at end of tick', 1, 8, 2, 1, '', true),
        ctl('boundary', '当前指令结束的拍末', 'Instruction ends after tick', 1, 8, 4, 1, '', true),
        edge('next', '后续边界（若继续）', 'Next boundary if needed', ['未给出', 'Unknown'], 0),
        pick('service', '处理时长', 'ISR length', [['未给出', 'Unknown'], ['1 拍', '1 tick'], ['2 拍', '2 ticks'], ['3 拍', '3 ticks'], ['4 拍', '4 ticks'], ['5 拍', '5 ticks'], ['6 拍', '6 ticks']]),
    ],
    constraints: issue, duration: p => irq(p, 0).end, primary: 'unmask', pairHeight: 334,
    compare: p => ({ ...p, unmask: p.unmask ? 0 : Math.max(p.boundary, p.next) }),
    fields: [['first', '处理首拍', 'First ISR tick', '', 0], ['pending', '请求状态', 'IRQ state'], ['mask', '屏蔽状态', 'Mask'],
        ['accept', '响应拍末', 'Accepted at end of tick', '', 0], ['cpu', 'CPU 状态', 'CPU state'],
        ['return', '返回拍末', 'Return at end of tick', '', 0], ['resume', '主程序恢复拍号', 'Main resumes in tick', '', 0]],
    data: (p, t, zh) => {
        const a = irq(p, t);
        return [a.accepted ? a.first : '—', a.accepted ? zh ? '已响应' : 'Accepted' : a.pending ? zh ? '挂起' : 'Pending' : zh ? '未到' : 'Not yet',
            a.masked ? zh ? '屏蔽中' : 'Masked' : zh ? '未屏蔽' : 'Open', a.accepted ? a.accept : '—', irqStatus(a, zh),
            a.returned ? a.back : '—', a.returned ? a.resume : '—'];
    },
    inline: ['pending', 'mask', 'accept', 'cpu', 'return', 'resume', 'first'],
    marks: irqStops, frame: (p, t, zh) => irqFrame(irq(p, t), zh),
    forecast: { direct: true, at: 'end', label: '处理首拍', en: 'First ISR tick', unit: '', digits: 0,
        scale: irqScale, read: p => irq(p, 0).first,
        explain: (p, _, zh) => explain(p, irq(p, 0).first, zh) },
    given: (p, zh) => {
        const { request, boundary, unmask, next, service, ready } = irq(p, 0);
        return [zh ? `只在指令结束时响应。第 ${request} 拍末请求，第 ${boundary} 拍末当前指令结束。` :
                `Response only at instruction boundaries. Request at the end of tick ${request}. Instruction ends at tick ${boundary}.`,
            unmask ? zh ? `第 ${unmask} 拍末解除屏蔽，立即生效。` : `Mask clears at the end of tick ${unmask}.` : zh ? '未屏蔽。' : 'Unmasked.',
            ready > boundary && next ? zh ? `后续边界在第 ${next} 拍末。` : `Next boundary at the end of tick ${next}.` : '',
            service ? zh ? `处理占 ${service} 拍。` : `ISR length in ticks is ${service}.` : '',
            zh ? '请求保持挂起，忽略进出开销。' : 'Requests persist. Zero entry and exit overhead.'].filter(Boolean).join(zh ? '' : ' ');
    },
    hint: ['拖动请求和解除屏蔽标记。点拍号看拍内，回看可停在拍末。', 'Drag the request and unmask markers. Tap a tick to look inside it. Replay stops at tick ends.'],
    note: explain, feedback: explain,
    caption: ['一格一拍，右边线是拍末。向下转入处理，向上返回主程序。', 'Each cell ends at its right edge. Down enters the ISR (handler). Up returns to main.'],
    assume: ['单中断源，已使能，无嵌套。请求保持挂起。拍末先锁存请求并更新屏蔽，再在指令边界响应。忽略进出开销。时长未给时只跟到处理首拍。', 'Single enabled source, no nesting. Pending requests persist. Latch requests and update the mask before testing the instruction boundary. Zero overhead. With unknown length, stop after the first handler tick.'],
    source: 'Grind EMB-3 simplified CPU · Microchip AVR CPU 12.7.1 Interrupt Response Time (instruction completion only)',
});
//# sourceMappingURL=embedded-irq.js.map