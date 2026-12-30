/** 排课的检查：课名要用专业的叫法，一看就知道学的是什么；目标是他能做到的一件事。不合适就请导师重写一次。 */
import type { PlanArgs } from './schema.js';
/** 对最终排好顺序的首课也要检查，不能靠交换输入顺序或重试绕开。 */
export declare function firstLoad(lessons: readonly Pick<PlanArgs['lessons'][number], 'kind' | 'points'>[]): string[];
/**
 * 中文的课每一节还要有英文名。整张单子缺一处也只说一次，免得一节一条。
 * `fresh`：没学过的人，还一节都没上过。这时第一节不能排满。
 */
export declare function checkPlan(lessons: PlanArgs['lessons'], zh: boolean, fresh?: boolean): string[];
//# sourceMappingURL=check-plan.d.ts.map