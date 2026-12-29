/**
 * 讲课的工具 `whiteboard_teach`：收下一小段课，检查通过才上板。找图片的在 `pictures-tool.ts`，听学习者讲的在 `listen-tool.ts`。
 *
 * - 只给正在上课的会话，普通对话和复习考试里看不到它。
 * - 写错了就退回，说清每一处怎么改；同一会话连着两次改不对，第三次去掉画不出来的动作，不靠画面的话照讲。
 * - 这里不执行模型写的任何代码：动作只有固定几种，画面全部由程序画。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ToolDefinition, ToolRegistry } from '@deepseek-ai/dsh-tools';
import type { CheckInput, Element } from '../../model/lecture/check.js';
import type { LectureView, Step } from '../../model/lecture/types.js';
import type { AskEfforts } from './effort.js';
import type { Pictures } from './pictures.js';
import type { LectureStore } from './store.js';
export declare const TOOL_NAME = "whiteboard_teach";
export declare function checkTex(tex: string): string | null;
/** 一门课里每一节各有一块白板：由课程说这一段写到哪块上、写完接着做什么。 */
export interface TeachRoute {
    has(sessionId: string): boolean;
    /** 这门课已经确认、可以上白板了。没给就按可以处理。 */
    ready?(sessionId: string): boolean;
    /** 没说是哪一节，就是正开着的那一节。那一节还没开始上就报错。 */
    keyOf(sessionId: string, lesson: string | undefined, kind?: 'answer' | 'lesson'): string;
    hint(sessionId: string): string;
    /** 学习者选的讲法和学法。没说就是 undefined。 */
    ways?(sessionId: string): {
        way: string | undefined;
        learn: string | undefined;
    };
    /** 排课时说好这块白板要讲的几个知识点。 */
    points?(board: string): readonly string[];
    /** 学科和单元只用来消除歧义。 */
    subject?(board: string): (string | undefined)[];
    /** 学习者带了资料：这几步要用到的书页，和写明第几页以后的步子。 */
    pages?(sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['pageOf']>;
    /** 学习者带了往年卷子：这几步要用到的题上印着哪些字。 */
    questions?(sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['questionOf']>;
    /** 这几步要从论文上剪的几块，印着哪些字。 */
    clips?(sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['clipOf']>;
    named?(sessionId: string, steps: readonly Step[]): Promise<Step[]>;
}
/** 自写题可以考以前的课。按被回应的原题取点号范围。合答时一份错点不能同时记给两题。 */
export declare function missedIn(before: LectureView, replyTo: readonly string[] | undefined, missed: number[], course: TeachRoute): number[];
export declare function createTeachTool(store: LectureStore, isLinked: (agent: Agent | undefined) => boolean, course?: TeachRoute, pictures?: Pictures, efforts?: Pick<AskEfforts, 'settle'>): ToolDefinition;
/** 按会话开放工具：宿主问「这个 Agent 有哪些工具」时，没开课或不在教学模式的会话得到空列表。 */
export declare function createRegistry(ctx: Context, store: LectureStore, isActive?: (sessionId: string) => boolean, course?: TeachRoute, pictures?: Pictures, efforts?: Pick<AskEfforts, 'settle'>): Pick<ToolRegistry, 'get' | 'getAll'>;
//# sourceMappingURL=tools.d.ts.map