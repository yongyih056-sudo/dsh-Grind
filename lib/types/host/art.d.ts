import type { WebServerLike } from './http.js';
import { guarded } from './trust-fence.js';
export declare const ART_PREFIX = "/diagnostic-tutor/art";
/** 读一张插画，给存成文件的课当封面。名字不合规或文件不在就返回 undefined。 */
export declare function uiArtDataUrl(name: string, dirs?: readonly string[]): Promise<string | undefined>;
export declare function createArtHandler(dirs?: readonly string[]): ReturnType<typeof guarded>;
export declare const registerArtHttp: (server: WebServerLike) => (() => void);
//# sourceMappingURL=art.d.ts.map