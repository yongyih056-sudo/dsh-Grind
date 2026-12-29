/**
 * 课程协议按阶段取用：摸底只要第 1 节，排课要第 1、2 节，上课才需要完整版。
 * 从同一份 COURSE_PROTOCOL 切出来，避免维护三份会漂移的文案。
 */
import { COURSE_PROTOCOL } from './protocol.js';
const at = (heading) => {
    const index = COURSE_PROTOCOL.indexOf(`\n${heading}`);
    if (index < 0)
        throw new Error(`COURSE_PROTOCOL is missing "${heading}"`);
    return index;
};
const chat = COURSE_PROTOCOL.slice(at('## In chat'));
const intake = COURSE_PROTOCOL.slice(0, at('## 2. Plan')).trimEnd();
const planning = COURSE_PROTOCOL.slice(0, at('## 3. Teach')).trimEnd();
/** 摸底、选书、挑考点：只给第 1 节和聊天规则。 */
export const COURSE_PROTOCOL_INTAKE = `${intake}\n${chat}`;
/** 排课、看草稿：给第 1、2 节和聊天规则。 */
export const COURSE_PROTOCOL_PLANNING = `${planning}\n${chat}`;
//# sourceMappingURL=protocol-split.js.map