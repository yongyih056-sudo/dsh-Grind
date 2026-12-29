import type { WebServerLike } from './http.js';
import type { OwnModels } from './own-model.js';
import type { Recall } from './recall.js';
import type { Study } from './study.js';
import { guarded } from './trust-fence.js';
import type { Updates } from './update.js';
export declare const STUDY_PREFIX = "/diagnostic-tutor/study";
type RoomSides = [room?: (workspaceId: string) => Promise<string>, moved?: () => Promise<void>, updates?: Updates, models?: OwnModels, log?: (message: string) => void];
export declare function createStudyHandler(study: Study, recall?: Recall, room?: (workspaceId: string) => Promise<string>, moved?: () => Promise<void>, updates?: Updates, models?: OwnModels, log?: (message: string) => void): ReturnType<typeof guarded>;
export declare function registerStudyHttp(server: WebServerLike, study: Study, recall?: Recall, ...rooms: RoomSides): () => void;
export {};
//# sourceMappingURL=http-study.d.ts.map