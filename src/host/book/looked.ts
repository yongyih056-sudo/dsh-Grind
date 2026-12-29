/** 导师看过哪几页的图。没看过就说不准图里的东西在哪，不让它按位置标。只记到重开 DSH，忘了就再看一次。 */
const seen = new Set<string>()
const key = (sessionId: string, book: string, page: number): string => `${sessionId}|${book}|${page}`

export const looked = (sessionId: string, book: string, page: number): void => { seen.add(key(sessionId, book, page)) }
export const hasLooked = (sessionId: string, book: string, page: number): boolean => seen.has(key(sessionId, book, page))
