/** 导师看过哪几页的图。没看过就说不准图里的东西在哪，不让它按位置标。只记到重开 DSH，忘了就再看一次。 */
const seen = new Set();
const key = (sessionId, book, page) => `${sessionId}|${book}|${page}`;
export const looked = (sessionId, book, page) => { seen.add(key(sessionId, book, page)); };
export const hasLooked = (sessionId, book, page) => seen.has(key(sessionId, book, page));
//# sourceMappingURL=looked.js.map