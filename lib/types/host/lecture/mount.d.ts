/** 把白板讲课的接口接到宿主上。编号带着课号的，是一门课里的一节，导师还是那个对话里的导师。 */
import type { Context } from '@deepseek-ai/cordis';
import type { CourseSide } from '../course/mount.js';
import type { WebServerLike } from '../http.js';
import type { Study } from '../study.js';
import type { Desk } from './desk.js';
import type { AskEfforts } from './effort.js';
import type { HttpDeps } from './http.js';
import type { Pictures } from './pictures.js';
/** 出声的和听声的：导师念课文，和学习者开口讲。 */
export declare function registerSoundHttp(ctx: Context, server: WebServerLike): () => void;
export declare function registerLectureHttp(ctx: Context, server: WebServerLike, { study, desk, course, pictures, efforts, ...deps }: Pick<HttpDeps, 'store' | 'running' | 'onStudied'> & {
    readonly study: Study;
    readonly desk: Desk;
    readonly course: CourseSide | undefined;
    readonly pictures: Pictures;
    readonly efforts?: AskEfforts | undefined;
}): () => void;
//# sourceMappingURL=mount.d.ts.map