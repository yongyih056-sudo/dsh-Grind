/** DSH-Grind 自己用哪个模型。主页的选择框和服务端共用。 */
import { z } from 'zod';
/** 哪一家的哪个模型，想多深。没写档位就用那个模型自己的默认。 */
export const PickSchema = z.object({
    provider: z.string().min(1).max(200),
    model: z.string().min(1).max(300),
    reasoningEffort: z.string().min(1).max(100).optional(),
}).strict();
/** 名字跟着一起存：主页一打开就要显示，不能为这个去问一遍每家有哪些模型。 */
export const OwnModelSchema = PickSchema.extend({ name: z.string().min(1), effortName: z.string().min(1).optional() });
//# sourceMappingURL=own-model.js.map