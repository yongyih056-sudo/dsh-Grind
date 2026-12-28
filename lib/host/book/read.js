/** 一个线程一次只看一小段。每收到一页就重新计时，卡在后面的页也把前面的交回去。 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { Semaphore } from '../limits.js';
/** 编译以后线程、字表、解图程序在 lib/。 */
const READER = new URL('../../book-reader.js', import.meta.url);
const CMAPS = new URL('../../cmaps/', import.meta.url);
const IDLE_MS = 45_000;
const DRAW_MS = 60_000;
/** 同时最多两个 PDF 线程，避免一次导入很多份时把内存撑爆。 */
const workers = new Semaphore(2);
/** Windows 路径也要以 / 结尾。 */
export function folderFor(url, windows = process.platform === 'win32') {
    const path = fileURLToPath(url, { windows });
    return windows ? path.replaceAll('\\', '/') : path;
}
// 每个文件用新线程，线程之间只复用 Node 编译的 pdf.js 代码。目录由本进程独占。
let compiled;
function cacheDir() {
    if (compiled)
        return compiled;
    try {
        const dir = mkdtempSync(join(tmpdir(), 'grind-reader-'));
        process.once('exit', () => { try {
            rmSync(dir, { recursive: true, force: true });
        }
        catch { /* 临时目录已被清理 */ } });
        compiled = dir;
    }
    catch { /* 临时目录只读时照常解析 */ }
    return compiled;
}
function openWorker(reader, task) {
    const cache = cacheDir();
    return new Worker(reader, {
        env: cache ? { NODE_COMPILE_CACHE: cache } : {},
        workerData: task ?? null, transferList: task?.data ? [task.data.buffer] : [],
        resourceLimits: { maxOldGenerationSizeMb: 384 }, stdout: true, stderr: true,
    });
}
/** 小文件写盘时就加载 pdf.js，写完并查重后才给线程文件路径。不跨文件复用线程。 */
export function warmReader() {
    let ready = openWorker(READER);
    ready.once('error', () => { ready = undefined; });
    const expire = setTimeout(() => discard(), 5000);
    expire.unref();
    function discard() {
        clearTimeout(expire);
        if (ready)
            void ready.terminate().catch(() => { });
        ready = undefined;
    }
    return {
        read: (source) => {
            const warm = ready;
            ready = undefined;
            clearTimeout(expire);
            return readPdf(source, READER, CMAPS, undefined, warm);
        },
        discard,
    };
}
function run(reader, task, source, most, instead, progress, warm) {
    return workers.run(() => new Promise((resolve) => {
        const input = typeof source === 'string' ? { file: source } : { data: new Uint8Array(source) };
        const work = { ...task, ...input, wasm: folderFor(new URL('./wasm/', reader)) };
        const worker = warm ?? openWorker(reader, work);
        let settled = false;
        const done = (reply, closed = false) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            // 正常回信时文件已经关闭，可以同时落盘和收线程。出错时等系统关完句柄再移动文件。
            const stopped = worker.terminate();
            if (closed) {
                resolve(reply);
                void stopped.catch(() => { });
            }
            else
                void stopped.then(() => resolve(reply), () => resolve(reply));
        };
        const timer = setTimeout(() => done(instead('heavy')), most);
        worker.on('message', (reply) => {
            if (progress && reply && typeof reply === 'object' && ('opened' in reply || 'page' in reply || 'finished' in reply)) {
                const result = progress(reply);
                if (result !== undefined)
                    done(result, true);
                else
                    timer.refresh();
            }
            else
                done(reply, true);
        });
        worker.once('error', (error) => done(instead(error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'heavy' : 'unread')));
        worker.once('exit', () => done(instead('unread')));
        if (warm)
            worker.postMessage(work);
    }));
}
export function readPdf(source, reader = READER, cmaps = CMAPS, sheets, warm) {
    let part;
    return run(reader, { cmaps: folderFor(cmaps), ...(sheets ? { sheets } : {}) }, source, IDLE_MS, (trouble) => part ? { ...part, stopped: true } : { trouble }, (message) => {
        if ('opened' in message)
            part = message.opened;
        else if ('page' in message)
            part?.pages.push(message.page);
        else if (part)
            return message.stopped ? { ...part, stopped: true } : part;
        return undefined;
    }, warm);
}
export const readSheets = (file, pages) => readPdf(file, READER, CMAPS, pages);
export const drawPdf = (source, pages, long, reader = READER, cmaps = CMAPS) => run(reader, { cmaps: folderFor(cmaps), draw: { pages, long } }, source, DRAW_MS, () => undefined);
//# sourceMappingURL=read.js.map