/** 无凭据探测。逐跳检查 DNS，再把连接固定在刚查过的地址上，SNI 和证书仍用原域名。 */
import { lookup } from 'node:dns/promises';
import { get as http } from 'node:http';
import { get as https } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { raceAbort } from './timeout.js';
const reserved = new BlockList();
for (const block of [
    '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12',
    '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24',
    '203.0.113.0/24', '224.0.0.0/3', '2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20',
]) {
    const [address, bits] = block.split('/');
    reserved.addSubnet(address, Number(bits), address.includes(':') ? 'ipv6' : 'ipv4');
}
export function isPublic(address) {
    const family = isIP(address);
    if (family === 4)
        return !reserved.check(address);
    // 只接原生全球单播，不接 IPv4 映射、NAT64、回环、链路本地、组播等。
    return family === 6 && /^[23][a-f\d]{3}:/i.test(address) && !reserved.check(address, 'ipv6');
}
/**
 * 开着代理软件（Clash、Surge 一类）时，域名都解析成 198.18.0.0/15 里的虚拟地址，真地址要到代理那边才知道，这里查不了。
 * 所以只在 https 上放行：证书要对得上这个域名，内网的设备冒充不了。直接写这种地址的照样拦。
 */
const virtual = new BlockList();
virtual.addSubnet('198.18.0.0', 15);
const isVirtual = (address) => isIP(address) === 4 && virtual.check(address);
const LIMIT = 1024 * 1024;
const PREFIX = 1024;
const load = (url, address, pdf, signal) => new Promise((resolve, reject) => {
    const get = url.protocol === 'https:' ? https : http;
    const request = get(url, {
        agent: false, family: isIP(address), signal, maxHeaderSize: 32 * 1024,
        lookup: (_host, _opts, done) => done(null, address, isIP(address)),
        headers: { 'Accept-Encoding': 'identity', 'User-Agent': 'Mozilla/5.0 (compatible; DSH-Grind)', ...(pdf ? { Range: `bytes=0-${PREFIX - 1}` } : {}) },
    }, (response) => {
        const { headers, statusCode: status = 0 } = response;
        const size = Number(headers['content-range']?.split('/')[1] ?? (status === 200 ? headers['content-length'] : undefined));
        const chunks = [];
        let received = 0;
        const finish = () => resolve({ status, data: Buffer.concat(chunks), location: headers.location, size: Number.isSafeInteger(size) && size > 0 ? size : undefined, type: headers['content-type'] });
        response.on('error', reject);
        if (status !== 200 && status !== 206) {
            finish();
            response.destroy();
            return;
        }
        response.on('data', (chunk) => {
            received += chunk.length;
            if (pdf) {
                chunks.push(chunk.subarray(0, PREFIX));
                if (received >= 12) {
                    finish();
                    response.destroy();
                }
            }
            else if (received > LIMIT) {
                reject(new Error('too large'));
                response.destroy();
            }
            else
                chunks.push(chunk);
        });
        response.on('end', finish);
        response.on('aborted', () => reject(new Error('aborted')));
    });
    request.on('error', reject);
});
/** 国内学校的网站还有不少是 GBK 的，照它自己写的编码读。 */
function textOf(data, type = '') {
    const named = /charset\s*=\s*["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]+)/i.exec(data.subarray(0, 4096).toString('latin1'))?.[1];
    try {
        return new TextDecoder(named ?? 'utf-8').decode(data);
    }
    catch {
        return data.toString('utf8');
    }
}
export async function probe(link, options = {}) {
    const { pdf = false, read = load, resolve = async (host) => (await lookup(host, { all: true })).map(({ address }) => address) } = options;
    const timeout = AbortSignal.timeout(9000);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    let url = new URL(link);
    for (let redirects = 0; redirects <= 4; redirects++) {
        signal.throwIfAborted();
        const host = url.hostname.replace(/^\[|\]$/g, '');
        if (!['https:', 'http:'].includes(url.protocol) || url.port || url.username || url.password || url.href.length > 4096 ||
            /(^|\.)(localhost|local|internal|home|lan|arpa|onion)\.?$/i.test(host) || options.allow?.(url) === false)
            throw new Error('blocked URL');
        const addresses = isIP(host) ? [host] : await raceAbort(resolve(host), signal);
        const proxied = !isIP(host) && addresses.some(isVirtual);
        if (!addresses.length || !addresses.every((one) => isPublic(one) || (proxied && isVirtual(one))))
            throw new Error('blocked address');
        if (proxied && url.protocol === 'http:') {
            url.protocol = 'https:';
            continue;
        }
        const address = addresses.find((one) => isIP(one) === 4) ?? addresses[0];
        const { status, data, location, size, type } = await raceAbort(read(url, address, pdf, signal), signal);
        if ([301, 302, 303, 307, 308].includes(status) && location) {
            const next = new URL(location, url);
            if (url.protocol === 'https:' && next.protocol !== 'https:')
                throw new Error('insecure redirect');
            url = next;
            continue;
        }
        if (status !== 200 && !(pdf && status === 206))
            throw new Error(`HTTP ${status}`);
        if (!data.length || data.length > LIMIT)
            throw new Error('bad size');
        if (pdf) {
            if (/html|json/i.test(type ?? '') || !/^%PDF-\d\.\d/.test(data.subarray(0, 9).toString('latin1')))
                throw new Error('not a PDF');
        }
        else if (data.subarray(0, 5).toString('latin1').startsWith('%PDF-'))
            throw new Error('a PDF');
        else if (/\/(login|signin|sign-in)(\/|$)/i.test(url.pathname))
            throw new Error('not a book page');
        return { url: url.href, text: pdf ? '' : textOf(data, type), bytes: size ?? null };
    }
    throw new Error('too many redirects');
}
//# sourceMappingURL=public-web.js.map