import type { WebServerLike } from '../http.js';
import { guarded } from '../trust-fence.js';
import type { BookSide } from './mount.js';
export declare const BOOK_PREFIX = "/diagnostic-tutor/book";
export declare function createBookHandler({ books, scans, used, uploadBytes, importRoots }: Pick<BookSide, 'books' | 'scans' | 'used' | 'uploadBytes' | 'importRoots'>): ReturnType<typeof guarded>;
export declare const registerBookHttp: (server: WebServerLike, side: Pick<BookSide, "books" | "scans" | "used" | "uploadBytes">) => (() => void);
//# sourceMappingURL=http.d.ts.map