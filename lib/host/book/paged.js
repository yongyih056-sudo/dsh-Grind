/** 厚书的目录和前几页仍放在原位置。后面每页单存，进度落盘晚于正文，重开最多重读一批。 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { blankOf, chaptersOf, headingsOf, MAX_CHAPTERS, shiftOf } from '../../model/book/outline.js';
import { mergeSpans } from '../../model/book/types.js';
import { readSheets } from './read.js';
const BATCH = 20;
function scanned(book, blank) {
    if (!blank.length)
        return book;
    const sorted = (before = []) => [...new Set([...before, ...blank])].sort((a, b) => a - b);
    return { ...book, blank: sorted(book.blank), scan: { ...book.scan, all: sorted(book.scan?.all), todo: sorted(book.scan?.todo) } };
}
function batch(book) {
    const { picks, through, done } = book.index;
    const wanted = [];
    for (const [start, end] of picks ?? [[1, book.pages]]) {
        for (let no = Math.max(start, (through ?? done) + 1); no <= end; no++) {
            wanted.push(no);
            if (wanted.length === BATCH)
                return wanted;
        }
    }
    return wanted;
}
export class Paged {
    shelf;
    extract;
    #scheduled = new Map();
    #queue = Promise.resolve();
    constructor(shelf, extract = readSheets) {
        this.shelf = shelf;
        this.extract = extract;
    }
    path(id, no) { return join(this.shelf.dir(), id, `text-${no}.json`); }
    async cached(id, no) {
        try {
            return JSON.parse(await readFile(this.path(id, no), 'utf8'));
        }
        catch {
            return undefined;
        }
    }
    /** 一次开一个读字的进程。当前这一批结束后，点名要的页先于下一批。 */
    #one(fn) {
        const turn = this.#queue.then(fn);
        this.#queue = turn.then(() => { }, () => { });
        return turn;
    }
    schedule(book) {
        if (book.index?.state !== 'reading' || this.#scheduled.has(book.id))
            return;
        const { id } = book;
        const timer = setTimeout(() => {
            void this.#one(async () => {
                if (timer !== this.#scheduled.get(id))
                    return;
                const current = await this.shelf.current(id);
                if (!current || current.index?.state !== 'reading')
                    return;
                return this.#save(current, batch(current), () => timer === this.#scheduled.get(id));
            }).catch(() => timer === this.#scheduled.get(id) ? this.set(id, 'stopped') : undefined).then((next) => {
                if (timer !== this.#scheduled.get(id))
                    return;
                this.#scheduled.delete(id);
                if (next)
                    this.schedule(next);
            }).catch(() => this.#scheduled.delete(id));
        }, 180);
        this.#scheduled.set(id, timer);
        timer.unref();
    }
    cancel(id) {
        clearTimeout(this.#scheduled.get(id));
        this.#scheduled.delete(id);
    }
    async set(id, state, chosen) {
        this.cancel(id);
        const next = await this.shelf.change(id, async (book) => {
            if (!book.index || book.index.done >= book.pages)
                return;
            if (state !== 'reading')
                return { ...book, index: { ...book.index, state } };
            const { preview, done } = book.index;
            const picks = chosen && mergeSpans(chosen).filter(([from]) => from <= book.pages).map(([a, b]) => [a, Math.min(b, book.pages)]);
            if (!picks)
                return { ...book, index: { preview, done, state } };
            const end = picks.at(-1)?.[1] ?? 0;
            if (!end)
                return { ...book, index: { preview, done, state: 'paused' } };
            return { ...book, index: { preview, done, picks, through: Math.min(done, end), state: end <= done ? 'selected' : 'reading' } };
        });
        if (next)
            this.schedule(next);
        return next ?? this.shelf.current(id);
    }
    async need(book, numbers) {
        if (!book.index)
            return;
        const wanted = numbers.filter((n) => Number.isInteger(n) && n > book.index.preview && n <= book.pages);
        if (!wanted.length)
            return;
        await this.#one(async () => {
            const current = await this.shelf.current(book.id);
            if (!current?.index || current.addedAt !== book.addedAt)
                return;
            for (let i = 0; i < wanted.length; i += BATCH)
                await this.#save(current, wanted.slice(i, i + BATCH));
        });
    }
    /** 书没有书签，目录在序言后面：连续读到这几页后再看。已经给学生的目录不重排。 */
    async #outline(book, done, stopped) {
        const { id, pages: total, kind, index } = book;
        if (!index || done < 2 || (book.chapters.length && book.shift !== undefined))
            return book;
        const finish = done === total;
        if (!finish && !stopped && (index.done >= 40 || done < 40))
            return book;
        const folder = join(this.shelf.dir(), id);
        const front = JSON.parse(await readFile(join(folder, 'text.json'), 'utf8')).slice(0, 40);
        const cached = async (from, length) => {
            const pages = await Promise.all(Array.from({ length }, (_, i) => this.cached(id, from + i)));
            if (pages.some((page) => !page))
                throw new Error('page missing');
            return pages;
        };
        front.push(...await cached(front.length + 1, Math.min(done, 40) - front.length));
        const shift = book.shift ?? (kind === 'slides' || kind === 'photos' ? undefined : shiftOf(front));
        if (book.chapters.length)
            return { ...book, shift };
        let chapters = chaptersOf(front, [], kind, shift, total);
        if (!chapters.length && finish && total > front.length) {
            // 书里没有印目录，再逐批过一遍本地的字，手边只留标题和开头的页。
            const marks = [];
            const seen = new Set();
            for (let start = 1; start <= total && marks.length < MAX_CHAPTERS; start += BATCH) {
                const chunk = start <= front.length ? front.slice(start - 1, start + BATCH - 1) : await cached(start, Math.min(BATCH, total - start + 1));
                for (const mark of headingsOf(chunk, kind)) {
                    if (kind === 'slides' ? marks.at(-1)?.title === mark.title : seen.has(mark.title))
                        continue;
                    marks.push({ ...mark, page: mark.page + start - 1 });
                    seen.add(mark.title);
                }
            }
            chapters = chaptersOf(front, marks, kind, shift, total);
        }
        return { ...book, chapters, shift };
    }
    async #save(original, wanted, background) {
        const { id } = original;
        const missing = [];
        for (const n of wanted)
            if (!await this.cached(id, n))
                missing.push(n);
        if (!background && !missing.length)
            return;
        const result = missing.length ? await this.extract(join(this.shelf.dir(), id, 'file.pdf'), missing) : undefined;
        const pages = result && !result.trouble ? result.pages : [];
        return this.shelf.change(id, async (book) => {
            if (!book.index || original.addedAt !== book.addedAt || (background && (!background() || book.index.state !== 'reading')))
                return;
            const blank = [];
            for (const [i, page] of pages.entries()) {
                const n = missing[i];
                await this.shelf.put(this.path(id, n), JSON.stringify(page));
                if (blankOf([page]).length)
                    blank.push(n);
            }
            const next = scanned(book, blank);
            if (!background)
                return next;
            const failedAt = missing[pages.length];
            const done = failedAt === undefined ? wanted.at(-1) : wanted[wanted.indexOf(failedAt) - 1] ?? book.index.through ?? book.index.done;
            if (book.index.picks) {
                const last = book.index.picks.at(-1)[1];
                return { ...next, index: { ...book.index, through: done, state: failedAt ? 'stopped' : done === last ? 'selected' : 'reading' } };
            }
            const known = await this.#outline(next, done, !!failedAt).catch(() => next);
            return { ...known, index: { ...book.index, done, state: failedAt ? 'stopped' : done === book.pages ? 'ready' : 'reading' } };
        });
    }
}
//# sourceMappingURL=paged.js.map