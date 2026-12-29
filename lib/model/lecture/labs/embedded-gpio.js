import { lab, pick, stop } from './lab-kit.js';
// 先推断驱动端和支路外端，再看二者之间是否有正向通路。
// 只比较整条 LED + R 支路的端电位，不能把电源电压当作 LED 自身的压降。
export function gpio(p, t) {
    const step = Math.max(0, Math.min(4, Math.floor(t)));
    const pin = p.mode === 1 ? p.bit : null, other = p.wire === 1 ? 0 : p.wire === 2 ? 1 : null;
    const same = pin !== null && other !== null && pin === other;
    const lit = same ? false : pin === null || other === null || !p.load ? null : true;
    const direction = lit === null ? null : !lit ? 0 : p.wire === 1 ? 1 : -1;
    return { step, pin, other, same, lit, direction, possible: lit === null ? 2 : 1 };
}
export function toRail(value) {
    return value === null ? '?' : value === 1 ? 'VDD' : 'GND';
}
export function needPins(p, zh) {
    const needs = [];
    if (!p.mode)
        needs.push(zh ? '是否启用推挽、是否复用' : 'push-pull enable and pin function');
    if (!p.wire)
        needs.push(zh ? 'LED 接线' : 'LED wiring');
    if (!p.load && !gpio(p, 4).same)
        needs.push(zh ? '供电及限流' : 'supply and series resistor');
    return needs.join(zh ? '、' : ', ');
}
function gpioNote(p, t, zh) {
    const { step, pin, lit, same, direction } = gpio(p, t);
    if (!step)
        return zh ? '锁存位记录写入的值。先查该位是否控制引脚。' : 'The latch holds the written bit. First check whether it drives the pin.';
    if (step === 1 && pin !== null)
        return zh ? `已启用推挽且无复用。写 ${pin} 把引脚接到 ${toRail(pin)}。` :
            `Push-pull GPIO is enabled. Writing ${pin} ties the pin to ${toRail(pin)}.`;
    if (lit === null)
        return (zh ? '还要确认' : 'Check ') + needPins(p, zh) + (zh ? '，才能判断亮灭。' : ' before deciding.');
    if (same)
        return zh ? `支路两端都接 ${toRail(pin)}，没有电位差，电流为零。` :
            `Both ends are at ${toRail(pin)}. No potential difference means zero current.`;
    return direction === 1 ? (zh ? '电流从 VDD 经上侧开关流出引脚，通过 LED 和限流电阻回到地。' : 'Current leaves the pin through the LED and resistor to ground.') :
        (zh ? '电流从 VDD 经电阻和 LED 流入引脚，再经下侧开关回到地。' : 'Current goes from VDD through the resistor and LED into the pin, then to ground.');
}
export const output = lab({
    cue: /^GPIO$|GPIO.{0,65}(?:输出锁存|推挽|LED|点灯|灯亮|output latch|push.pull)|(?:LED|锁存位|推挽输出).{0,50}(?:GPIO|LED|点灯|灯亮)|(?:source|sink).{0,12}current.{0,32}LED/i,
    title: ['GPIO 与 LED 接线', 'GPIO and LED wiring'],
    why: ['写 1 就能点亮 LED 吗？', 'Does writing 1 always light the LED?'],
    controls: [
        pick('bit', '输出锁存位', 'Output latch', [['0', '0'], ['1', '1']], 1),
        pick('mode', '引脚模式', 'Pin mode', [['未确认', 'Unknown'], ['推挽输出，无复用', 'Push-pull GPIO']]),
        pick('wire', '支路接线', 'Wiring', [['未确认', 'Unknown'], ['阳极侧接引脚，另一端接地', 'Pin to anode, return to GND'], ['阳极侧接电源，阴极接引脚', 'VDD to anode, cathode to pin']]),
        pick('load', '供电与限流', 'Supply and resistor', [['未确认', 'Unknown'], ['供电足够，串有限流电阻', 'Adequate supply, series resistor']]),
    ],
    duration: 4, primary: 'wire', pairHeight: 332,
    compare: ['wire', 2, 1],
    fields: [['possible', '亮灭的可能数', 'Possible LED states', '', 0], ['pin', '引脚电位', 'Pin potential'],
        ['far', '另一端电位', 'Other terminal'], ['current', '支路电流', 'Branch current'], ['led', 'LED 状态', 'LED state']],
    inline: ['possible', 'pin', 'far', 'current', 'led'],
    data: (p, t, zh) => {
        const { step, pin, other, lit, direction, possible } = gpio(p, t);
        const flow = direction === null ? zh ? '待确认' : 'Unknown' : direction === 0 ? '0 A' : direction === 1 ? zh ? '流出引脚' : 'Out of pin' : zh ? '流入引脚' : 'Into pin';
        const result = lit === null ? zh ? '条件不足' : 'Undetermined' : lit ? zh ? '亮' : 'On' : zh ? '灭' : 'Off';
        return [step === 4 ? possible : '—', step >= 1 ? toRail(pin) : '—', step >= 2 ? toRail(other) : '—', step >= 3 ? flow : '—', step === 4 ? result : '—'];
    },
    marks: () => [stop('latch', '写入', 'Write', 0), stop('pin', '引脚', 'Pin', 1), stop('leads', '两端', 'Terminals', 2),
        stop('path', '通路', 'Path', 3), stop('end', '亮灭', 'LED', 4)],
    frame: (_, t, zh) => (zh ? ['查锁存位', '查引脚', '比电位', '查通路', '判亮灭'] : ['Latch', 'Pin', 'Terminals', 'Path', 'LED'])[Math.max(0, Math.min(4, Math.floor(t)))],
    forecast: { direct: true, at: 'end', label: '亮灭的可能数', en: 'Possible LED states', unit: '', digits: 0,
        scale: () => ({ min: 1, max: 2, step: 1, start: 1 }), read: p => gpio(p, 4).possible,
        explain: (p, t, zh) => gpioNote(p, t, zh) },
    given: (p, zh) => [
        zh ? `输出锁存位为 ${p.bit}。` : `The output latch holds ${p.bit}.`,
        p.mode ? zh ? '推挽已使能，无复用。' : 'Push-pull GPIO is enabled.' : '',
        p.wire === 1 ? zh ? '阳极侧接引脚，阴极侧接地。' : 'Pin to anode, cathode side to GND.' :
            p.wire === 2 ? zh ? '阳极侧接同一 VDD，阴极侧接引脚。' : 'Same VDD to anode, cathode to pin.' : '',
        p.load ? zh ? '串有限流电阻，供电足够。' : 'Series resistor and adequate supply.' : '',
    ].filter(Boolean).join(zh ? '' : ' '),
    hint: ['点图中条件补全电路，或把支路右端拖到电源或地。', 'Set the conditions in the diagram or drag the right terminal to VDD or GND.'],
    feedback: gpioNote, note: gpioNote,
    assume: ['理想稳态推挽输出。已知模式表示输出已使能且无复用。供电及限流已确认时，正向支路有足够电流发光。只判断方向和亮灭，不估算亮度。', 'Ideal static push-pull GPIO with no alternate function when confirmed. A confirmed supply and resistor allow a forward LED to light. No current magnitude or brightness model.'],
    caption: ['A 为阳极，K 为阴极。箭头表示常规电流方向，分步检查不代表实际延迟。', 'A is the anode and K the cathode. Arrows show conventional current. Steps trace the reasoning.'],
    source: 'Grind EMB-1 · STMicroelectronics RM0091 8.3.10 Output configuration, ideal push-pull model',
});
//# sourceMappingURL=embedded-gpio.js.map