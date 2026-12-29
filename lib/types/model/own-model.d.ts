/** DSH-Grind 自己用哪个模型。主页的选择框和服务端共用。 */
import { z } from 'zod';
/** 哪一家的哪个模型，想多深。没写档位就用那个模型自己的默认。 */
export declare const PickSchema: z.ZodObject<{
    provider: z.ZodString;
    model: z.ZodString;
    reasoningEffort: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type ModelPick = z.infer<typeof PickSchema>;
/** 名字跟着一起存：主页一打开就要显示，不能为这个去问一遍每家有哪些模型。 */
export declare const OwnModelSchema: z.ZodObject<{
    provider: z.ZodString;
    model: z.ZodString;
    reasoningEffort: z.ZodOptional<z.ZodString>;
    name: z.ZodString;
    effortName: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type OwnModel = z.infer<typeof OwnModelSchema>;
export interface Effort {
    readonly id: string;
    readonly name: string;
}
/** 举手提问时能选的推理等级。`now`：这门课平常用的那一档叫什么。 */
export interface AskEffortReply {
    readonly efforts: readonly Effort[];
    readonly now?: string;
}
export interface ModelGroup {
    readonly id: string;
    readonly name: string;
    readonly models: readonly {
        readonly id: string;
        readonly name: string;
        readonly efforts: readonly Effort[];
    }[];
}
export interface ModelChoices {
    /** 没有就是跟着 DSH。 */
    readonly own: OwnModel | null;
    /** 选过的那个现在用不了：那一家没接上，或者模型、档位没有了。 */
    readonly gone: boolean;
    readonly dsh: {
        readonly name: string;
    } | null;
    readonly groups: readonly ModelGroup[];
}
//# sourceMappingURL=own-model.d.ts.map