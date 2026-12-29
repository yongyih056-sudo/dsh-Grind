/** 优先用本段已提供参数的实验。超出假设才退回常规板书。只讲方法，不回显题干。 */
import { irqBoundary, normalizeTopic, powerTransfer, sendAllowance, singleLink, supports } from '../../model/lecture/physics/choose.js';
import { imagingTask } from '../../model/lecture/physics/waves.js';
import { gridFrequency } from '../../model/lecture/shelf.js';
export function boardGuidance({ title, en, ask, now, points = [], selected, segment }, observations, ready) {
    const focus = selected && points[selected - 1];
    const text = normalizeTopic([now, focus, segment, title, en, ask, ...observations, ...(!focus ? points : [])].filter(Boolean).join('、'));
    const lines = [];
    if (ready.has('inertiaresponse'))
        lines.push('Use inertiaresponse only after nominal frequency f0, system MVA base S, initial balance and inertia H are known. A load increase is a positive step. At fixed input, df/dt=−f0*step/(2*H*S). Show continuity at step and the initial tangent only. Never infer the nadir or steady frequency from it.');
    else if (gridFrequency(text))
        lines.push('For the initial frequency slope of one equivalent synchronous area, ask for nominal f0, the common MVA base S and inertia H in seconds if missing. At balance before the step, frequency is continuous. For the initial swing use df/dt = f0*(Pm−Pe)/(2*H*S) in Hz/s, with mechanical input Pm and electrical output Pe in MW. If both are already in pu on the same base, omit S. A positive load step at unchanged input gives a negative initial slope. Show both sides of the step in a table. Plot the short-time tangent only, label its units and compare Δf with f0. A nadir or steady frequency needs further response data.');
    if (ready.has('holeoffset'))
        lines.push('For holeoffset, put the two left references at x=0 in separate rows. Change only the driving width. Read x=width−right against the fixed left offset. Compare at the extreme and return to initial by tuning width.');
    else if (/板宽|加宽|改宽|plate width|change.{0,12}width/i.test(text) && /孔心|边距|孔位|hole cent(?:er|re)|edge offset/i.test(text))
        lines.push('Fix the reference edge and label units per grid step. Use plane points in separate rows, varying only the driving width. Combine width minus the fixed offset for a hole tied to the moving edge. Keep a hole tied to the reference edge fixed. Plan both the extreme and the return with vector. Keep other points and coefficients unchanged. Use scene and grow for a fixed demonstration.');
    if (ready.has('rotatingfield'))
        lines.push('Use rotatingfield to sum the signed phase components from a fixed side. Numeric at is physical time in seconds. Divide electrical angle by pole pairs for mechanical angle. Swapping B and C reverses direction. Speed magnitude is 60f/p rpm.');
    else if (/旋转磁场|三相.{0,40}(?:磁场|合场|绕组|电机)|(?:电机|绕组).{0,120}三相|rotating magnetic field|three.phase (?:motor|winding)/i.test(text))
        lines.push('For a balanced rotating field, keep one viewing side and draw the winding axes. At each stated time sum signed phase components with plane and combo. Check the magnitude. Turn the resultant alone in equal-length steps shorter than half a turn. Mark physical time separately from playback. For p pole pairs, electrical angle advances by ±2πfΔt, mechanical angle by that divided by p. Swapping two phases reverses direction. Speed magnitude is 60f/p rpm.');
    const { pair, imaging, aperture } = imagingTask(text);
    if (pair && imaging)
        lines.push('For paraxial thin lenses, make a signed table labelled "x1=0, x2=d". Use columns d, v1, u2, f2, v2, x (same length units), m1, M. Positive x follows the light. From each lens v=f*u/(u−f), m=−f/(u−f). Carry u2=d−v1. A negative u2 is a virtual object. Keep its sign in the table and skip that real-object demo. Final x=d+v2 and M=m1*m2. If u2=f2, rays emerge parallel and no finite screen gives a sharp image. Only v2>0 forms a real image beyond lens 2. If u1=f1 the second lens receives parallel rays, v2=f2, M=−f2/f1.');
    if (aperture)
        lines.push('Compute paraxial image distance from object and focal length separately. For a circular stop use a table labelled "Circular aperture" or "圆孔" with D0, D, A, A/A0, v and units. For diameter D the area is πD²/4. Only with uniform full illumination at the same incident irradiance, unchanged transmission and no additional clipping does the total flux ratio equal (D/D0)². This does not give image-plane irradiance.');
    if (/链路|网络时延|传播时延|存储转发|分组传|首比特|packet|link|network latency|propagation delay|round.trip time/i.test(text) && !singleLink(text))
        lines.push('Use a table or timeline per link. In seconds, serialization is 8 × bytes / bit rate and propagation is distance / signal speed. Keep each given rate and speed. Add only specified processing, queue and overhead costs. For store-and-forward start each next transmission after the complete packet arrives. Distinguish first and last bits and any separate reply.');
    if (ready.has('powerangle'))
        lines.push('For powerangle check export sign. EV sin(δ)/X is pu. Multiply by the three-phase MVA base once. For inverse=1 set target in MW and read solutions at end. The sweep angle is not a solution unless its power matches.');
    else if (powerTransfer(text))
        lines.push('For a generator behind a purely reactive link, use derive and plot. Define the positive export direction and angle difference. With δ = internal angle minus bus angle, P = E V sin(δ)/X in pu on a common base. Convert to MW with the three-phase MVA base once. For degrees plot sin(pi*x/180). Check all roots in the given interval, including the supplementary angle when distinct. Recheck the sign by reversing the angle.');
    if (ready.has('simplebeam'))
        lines.push('Use simplebeam with the actual load positions a,b from A. Check moments about either support using the full span. For shear set diagram=1 and compare before/after at load or, when present, second. For moment use diagram=2. Read the full peak interval, not just one point.');
    else if (supports.test(text))
        lines.push('Draw the whole beam, both reactions and all loads. Make a table of signed moments about a support. For vertical loads F at x from the left support and span L, R_right L = Σ(F x), R_left + R_right = ΣF. Check about the other end with arms L−x and full support separation L. Include any horizontal forces or applied couples separately.');
    if (ready.has('irq'))
        lines.push('In irq, at boundary k evaluate pending and mask after that tick. First handler tick is k+1, main resumes at k+service+1. Set next or service to 0 if unknown. With other overhead or mask ordering use a timeline instead.');
    else if (irqBoundary.test(text) && /中断|挂起|屏蔽|interrupt|\b(?:ISR|IRQ)\b/i.test(text))
        lines.push('Use timeline and table with the given clock. Mark arrival, pending state, mask and instruction ends. Find the first eligible boundary k with a pending, enabled, unmasked request. Separate the tick ending there from the next tick. With zero overhead, service runs k+1 through k+n for n ticks and main resumes at k+n+1. Respect the stated overhead and when unmasking takes effect.');
    if (ready.has('flightcap'))
        lines.push('For flightcap set bytes=1 with MSS in bytes when needed. Use min(rwnd, cwnd) minus flight, clamp at zero, then round down to full segments. A zero receive window alone does not imply congestion. A probe is separate.');
    else if (sendAllowance(text))
        lines.push('Use a table. Put windows and outstanding data in the same units. The cap is min(rwnd, cwnd). Ordinary new data is limited to max(0, cap − flight). For full segments divide the remaining bytes by MSS and round down. Name the binding window or tie. A zero receive window alone does not show congestion. Separate any zero-window probe from ordinary data.');
    if (ready.has('gridbalance'))
        lines.push('If the sign of a tie is missing, use direction=0 to compare both directions before asking. Show the required generation, never treat the trial setting as a given or an answer.');
    if (ready.has('threephase'))
        lines.push('Use phase peak, not RMS. Convert ms to s for numeric at. If only timing is given, explicitly normalize the peak and do not infer voltages.');
    if (ready.has('neutralwire'))
        lines.push('Equal meter readings alone are insufficient. Ask for phases and harmonic content first. Enter fundamental RMS separately from third harmonic. Do not report a phase angle for zero current.');
    if (ready.has('gpio'))
        lines.push('Keep unknown wire, mode and load at 0. Ask what connects to each LED terminal before inferring current direction or light.');
    if (ready.has('pwm'))
        lines.push('For an inclusive 0..top counter, clock is the tick rate in MHz. High means count < compare. Show the last high tick and the next tick, if present. A constant output has no switching frequency.');
    if (ready.has('tonefilter'))
        lines.push('At exact cutoff keep known=0 until the gain is given, then tune known=1 and edge together. Never infer a cutoff gain from the passband.');
    return lines.length ? '\nUse the original conditions on the board:\n' + lines.join('\n') : '';
}
//# sourceMappingURL=demo-guidance.js.map