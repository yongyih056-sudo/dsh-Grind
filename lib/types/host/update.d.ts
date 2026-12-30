import type { Context } from '@deepseek-ai/cordis';
import type { UpdateView } from '../model/update.js';
export interface Updates {
    view(): Promise<UpdateView>;
    start(): Promise<UpdateView>;
}
export declare const hostUpdates: (_ctx: Context) => Updates;
//# sourceMappingURL=update.d.ts.map