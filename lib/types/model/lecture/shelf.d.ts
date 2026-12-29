/** 学习者眼下要弄懂的这一节。`now`：他刚举手问的那句。 */
export interface ShelfLesson {
    readonly title: string;
    readonly en?: string | undefined;
    readonly ask?: string | undefined;
    readonly points?: readonly string[] | undefined;
    readonly topic?: string | undefined;
    readonly unit?: string | undefined;
    readonly now?: string | undefined;
    readonly selected?: number | undefined;
    readonly segment?: string | undefined;
}
/** `sure`：说的就是这件事；不然只是字面上像，可能不合适。`point`：跟第几个知识点有关，从 1 数起。 */
export interface Offer {
    readonly model: string;
    readonly sure: boolean;
    readonly point?: number | undefined;
}
export declare const gridFrequency: (text: string) => boolean;
/** 只在本节查条件。有明确选点时，另一点的限定不能覆盖它。 */
export declare function allowedOffer(model: string, { title, en, ask, points, topic, unit, now, selected, segment }: ShelfLesson, observations?: readonly string[], vocabulary?: readonly string[]): boolean;
/** 缓存上限：提示词构建反复问同一节，留最近用过的这些节就够了。 */
export declare const OFFER_CACHE_LIMIT = 200;
export interface OfferCacheStats {
    readonly size: number;
    readonly hits: number;
    readonly misses: number;
    readonly evictions: number;
    readonly limit: number;
}
export declare function offersFor(lesson: ShelfLesson): Offer[];
export declare function offerCacheStats(): OfferCacheStats;
/** 测试用：清空缓存和计数。 */
export declare function clearOfferCache(): void;
//# sourceMappingURL=shelf.d.ts.map