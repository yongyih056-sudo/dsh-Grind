import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { stateSummary } from '../../model/lecture/guide.js';
import { demosFor } from './demos.js';
import { LECTURE_PROTOCOL } from './protocol.js';
export function registerPrompt(systemPrompt, store, isActive = () => true) {
    const viewOf = (assembly) => {
        const id = String(assembly.agent?.id ?? '');
        return isActive(id) ? store.view(id) : undefined;
    };
    const disposeSection = systemPrompt.section({
        name: 'whiteboard-lecture:protocol', order: 660, interpolate: false,
        text: (assembly) => (viewOf(assembly) ? LECTURE_PROTOCOL : ''),
    });
    const disposeContext = systemPrompt.context({
        name: 'whiteboard-lecture:state', order: 260, interpolate: false,
        text: (assembly) => { const view = viewOf(assembly); return view ? stateSummary(view, undefined, false) + demosFor(view, undefined, undefined) : ''; },
    });
    return () => { disposeContext(); disposeSection(); };
}
export const isRunning = (ctx, sessionId) => ctx.get('agents')?.get(sessionId)?.status === 'running';
/**
 * `steer`：导师闲着就开始，正忙就在它下一步插进去。
 * 光插进去不够：它手头那一段要整个写完才算一步，学习者举了手也得干等。所以他等着的事来了，手头只是提前备课的，先停下（`desk` 分得清）。
 * 它正忙的是另一种模式的事时改用 `followup`，等那一轮结束、换成讲课规则以后再说。
 */
export function wake(ctx, sessionId, text, { midTurn = true, waits, desk, efforts } = {}) {
    const agent = ctx.get('agents')?.get(sessionId);
    if (!agent)
        return { prompted: false, reason: 'no-live-agent' };
    // 上一问已经答完了、等级还没换回来的（比如中途关过 DSH），先换回来
    efforts?.settle(sessionId);
    const message = createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'whiteboard-lecture' } });
    const yields = waits !== undefined && desk?.wait(sessionId, waits) === true;
    if (midTurn && yields && agent.status === 'running') {
        desk.stopped(sessionId);
        // 排着队的别的话都留着。停稳以后，宿主自己接着做新来的这件
        agent.cancel({ kind: 'user' }, { keepInbox: true });
    }
    if (midTurn)
        agent.steer(message);
    else
        agent.followup(message);
    return { prompted: true };
}
//# sourceMappingURL=prompt.js.map