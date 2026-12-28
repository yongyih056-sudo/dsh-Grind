import { lab, ctl, pick, stop, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
import { inputs, keyInput, listControls } from './step-film.js';
// C33. 两个独立解析器 A、B。时间 0 先完成 A 的冷查。权威在 change 秒后改记录。
// 只模拟 A 记录正缓存和正常到期，不访问外部网络。
export function resolveDemo(p, t) {
    const ttl = p.ttl, change = p.change, age = t < 4 ? 0 : t < 5 ? change : change + p.wait;
    const hit = age < ttl, old = '192.0.2.' + p.old, fresh = '192.0.2.' + p.fresh;
    return { age, hit, old, fresh, source: t < 4 ? old : fresh, warm: t < 3 ? '—' : t < 5 ? old : hit ? old : fresh, cold: t >= 5 ? fresh : '—',
        remain: t < 3 ? 0 : t >= 5 && !hit ? ttl : Math.max(0, ttl - age), expired: age >= ttl && t >= 4, queries: t < 5 ? '—' : hit ? 0 : 3 };
}
const dnsNote = (p, t, zh) => {
    if (t < 4)
        return (zh ? ['A 冷启动，先向根问路。', '根指向顶级域。', '顶级域指向权威服务器。', '权威给出地址，A 从收到答复时开始计时。'] :
            ['A starts with an empty cache.', 'The root refers A to the TLD.', 'The TLD refers A to the authority.', 'The authority answers. A starts its TTL clock.'])[Math.floor(t)];
    if (t < 5)
        return zh ? '权威刚改记录，其他解析器不会立即收到推送。' : 'The authority changes a record. No update is pushed to other resolvers.';
    return resolveDemo(p, t).hit ? (zh ? 'A 还在有效期内。B 没存过，直接走完整查询。' : 'A can reuse its cache. B has no entry and looks it up.') :
        (zh ? 'A 的缓存到期，A 和 B 都要重新问。' : 'The entry expired. Both A and B must look it up.');
};
export function joinRows(p, t = 12) {
    const left = [p.a, p.b, null], right = [p.r, p.s, p.nullable ? null : p.u];
    const out = [], log = [];
    left.forEach((x, i) => {
        let matched = false;
        right.forEach((y, j) => {
            const equal = x === null || y === null ? null : x === y;
            const active = log.length + 1 <= t;
            log.push({ i, j, equal, pad: false });
            if (equal) {
                matched = true;
                if (active)
                    out.push({ a: i, b: j });
            }
        });
        const pad = !matched && !!p.outer;
        if (pad && log.length + 1 <= t)
            out.push({ a: i, b: null });
        log.push({ i, j: -1, equal: null, pad });
    });
    return { left, right, out, last: log[Math.floor(t) - 1], log, distinct: new Set(out.map(v => v.a)).size };
}
const joinNote = (p, t, zh) => {
    const row = joinRows(p, t).last;
    if (!row)
        return zh ? '每次取左表一行，与右表逐行比较。' : 'Compare one left row with each right row.';
    if (row.pad)
        return zh ? '这一行没有配对，左连接仍留一行，右边补 NULL。' : 'No pair for this row. A left join keeps it with a NULL right side.';
    if (row.j < 0)
        return zh ? '这行比较完了。' : 'This left row is complete.';
    if (row.equal === null)
        return zh ? '至少一边是 NULL，等号的结果未知，不算配对。' : 'At least one key is NULL. Equality is unknown, so there is no match.';
    return row.equal ? (zh ? '又配上一次，再添一行。' : 'A match adds one output row.') : (zh ? '两个值不同，跳过这对。' : 'Different values. Skip this pair.');
};
// C35. 9 个唯一键最多 4 片叶子，d≥2 时根不会再分裂。
// 左边保留 d 个，右边首键复制到父节点。页改写按一次操作触及的页计，不代表 I/O。
function locate(leaves, v) {
    let i = 0;
    while (i + 1 < leaves.length && leaves[i + 1][0] <= v)
        i++;
    return i;
}
export function btree(p, t = Infinity) {
    const d = p.order, keys = inputs(p, 9), leaves = [[]];
    let splits = 0, writes = 0, split = -1, target = -1, duplicate = false;
    const limit = Math.floor(t), lo = p.lo, hi = p.hi;
    for (let i = 0; i < Math.min(9, limit); i++) {
        const v = keys[i], j = locate(leaves, v), leaf = leaves[j];
        duplicate = leaf.includes(v);
        target = j;
        split = -1;
        if (duplicate)
            continue;
        leaf.push(v);
        leaf.sort((a, b) => a - b);
        writes++;
        if (leaf.length > 2 * d) {
            leaves.splice(j + 1, 0, leaf.splice(d));
            splits++;
            writes += 2;
            split = j + 1;
            target = locate(leaves, v);
        }
    }
    const sep = leaves.slice(1).map(row => row[0]);
    const first = locate(leaves, lo);
    let last = first;
    while (last + 1 < leaves.length && leaves[last + 1][0] <= hi)
        last++;
    const count = lo > hi ? 0 : last - first + 1, end = 10 + count;
    const visits = limit <= 10 ? 0 : Math.min(limit - 10, count);
    const page = limit < 10 ? target : visits ? first + visits - 1 : -1;
    const matches = leaves.slice(first, first + visits).flat().filter(v => v >= lo && v <= hi);
    return { keys, leaves, sep, first, last, page, duplicate, writes, splits, end, visits, matches, split: limit <= 9 ? split : -1 };
}
const treeNote = (p, t, zh) => {
    const a = btree(p, t);
    if (t < 1)
        return zh ? '每片叶子最多放 ' + 2 * p.order + ' 个键。' : 'Each leaf holds at most ' + 2 * p.order + ' keys.';
    if (t < 10) {
        if (a.duplicate)
            return zh ? '这个键已经在叶页里，唯一索引不再插入。' : 'This key is present. No duplicate goes into a unique index.';
        if (a.split !== -1)
            return zh ? '叶子放不下，拆开。右叶的最小键要复制一份到根，原件留在叶子。' : 'Split the full leaf. Copy the first key of the right leaf to the root. Keep it in the leaf too.';
        return zh ? '增加一条记录，也要改写一片索引叶页。' : 'Inserting a new row also modifies a leaf of this index.';
    }
    if (p.lo > p.hi)
        return zh ? '下限超过上限，区间为空。' : 'Lower bound exceeds upper. The result is empty.';
    return t < 11 ? (zh ? '从根找第一个可能包含下限的叶页。' : 'Find the starting leaf for the lower bound.') :
        zh ? '从这一页向右扫。遇到上限就停。' : 'Scan leaves to the right up to the upper bound.';
};
// C36. PostgreSQL 普通 SELECT，读者在另一事务提交前后分两次读取。
export function ledger(p, t) {
    const a = p.a, b = p.b, n = p.amount, commit = p.late ? 4 : 3, read = p.late ? 3 : 4;
    const visible = t >= commit, after = read > commit && !p.isolation;
    const first = t >= 1 ? a : null, second = t >= read ? b + (after ? n : 0) : null;
    return { a, b, commit, read, visible, after, first, second, actualA: visible ? a - n : a, actualB: visible ? b + n : b,
        combined: first !== null && second !== null ? first + second : null, privateA: a - n, privateB: b + n };
}
const ledgerNote = (p, t, zh) => {
    const a = ledger(p, t);
    if (t < 1)
        return zh ? '每次查询都在同一个只读事务里。' : 'Both queries belong to one read-only transaction.';
    if (t < 2)
        return zh ? '第 1 次查询只读 A。' : 'Query one reads only A.';
    if (t < 3)
        return zh ? '写入者两边都已改好，提交之前别人还看不到。' : 'The writer changed both rows. Others cannot see them before commit.';
    if (Math.floor(t) === a.commit)
        return zh ? '两行一起提交。已经读到手里的数不会自动更新。' : 'The two rows commit together. Earlier query results do not update themselves.';
    return a.after ? (zh ? '第 2 条语句用了新快照。两次读数拼在一起跨了两个时刻。' : 'Query two uses a new snapshot. The combined result crosses versions.') :
        (zh ? '这两次都读到了同一个版本。' : 'Both queries saw the same version.');
};
export const models = {
    dnscache: lab({
        inline: ['a', 'b', 'time', 'left', 'requests'],
        cue: /\bDNS\b|DNS(?:解析|缓存|查询)|域名解析|递归域名|domain name system|dns lookup/i,
        title: ['DNS 查询与缓存', 'DNS lookup and caching'],
        why: ['刚把域名指向新地址，两个人同时查询会拿到相同结果吗？', 'Right after a DNS change, will two simultaneous lookups agree?'],
        controls: [...['ttl', 'change', 'wait'].map((k, i) => domain(ctl(k, ['缓存 TTL', '何时改记录', '改后等多久'][i], ['TTL', 'Change at', 'Wait after change'][i], 0, 120, [60, 10, 20][i], 1, 's', true), 0, 2147483647)),
            ctl('old', '原地址末字节', 'Old octet', 1, 254, 8, 1, '', true), ctl('fresh', '新地址末字节', 'New octet', 1, 254, 19, 1, '', true)],
        duration: 5, compare: ['ttl', 0, 60],
        fields: [['a', '解析器 A', 'Resolver A'], ['b', '解析器 B', 'Resolver B'], ['time', '时刻', 'Time', 's'], ['left', 'A 剩余 TTL', 'TTL left', 's'], ['requests', 'A 此次向外查询', 'A upstream queries'], ['next', '下一站', 'Next query']],
        data: (p, t, zh) => {
            const a = resolveDemo(p, t);
            const next = t < 1 ? (zh ? '根服务器' : 'Root') : t < 2 ? (zh ? '顶级域服务器' : 'TLD server') : t < 3 ? (zh ? '权威服务器' : 'Authoritative server') : '—';
            return [t >= 4 && t < 5 && a.expired ? '—' : a.warm, a.cold, a.age, a.remain, a.queries, next];
        },
        marks: () => [stop('root', '根', 'Root', 1), stop('tld', '顶级域', 'TLD', 2), stop('answer', '第一次答复', 'First answer', 3), stop('change', '权威更改', 'Change', 4), stop('again', '再次查询', 'Query again', 5)],
        hint: ['把改后等待时间拖过到期点，看 A 和 B 何时一致。', 'Move the wait past expiry and compare the answers.'],
        note: dnsNote, feedback: dnsNote,
        assume: ['虚构的 .example 层次。只缓存 A 记录，TTL 以秒计。A 先查，B 冷启动。无预取、过期服务、委派缓存和网络延时。', 'Fictional .example hierarchy. Cache only the A record. A queries first and B starts cold. No prefetch, stale serving, cached referrals or network delays.'],
        caption: ['前 3 步展示查询次序，收到第一次答复记为 0 秒。', 'The first three steps show order. Time zero is the initial reply.'],
        source: 'RFC 1034 5.3.3, RFC 1035 3.2.1 · Cache and TTL',
    }),
    rowjoin: lab({
        inline: ['rows'],
        cue: /(?:SQL|关系代数|数据库).{0,6}等值连接|左(?:外)?连接|内连接|关系代数|(?:left|inner|outer|SQL)\s*(?:outer )?join|^(?:explain |讲讲)?join(?: please|怎么回事)?$|relational algebra/i,
        title: ['关系代数与 LEFT JOIN', 'SQL left join'],
        why: ['左表有 3 行，做完 LEFT JOIN 也只有 3 行吗？', 'Three rows on the left. Will a LEFT JOIN return just three?'],
        controls: [pick('outer', '连接', 'Join', [['INNER', 'INNER'], ['LEFT', 'LEFT']], 1),
            ...[1, 2, 1, 1, 3].map((v, i) => keyInput('abrsu'[i], '键 ' + 'ABXYZ'[i], 'Key ' + 'ABXYZ'[i], v)),
            pick('nullable', 'Z 的键', 'Z key', [['使用数值', 'Number'], ['NULL', 'NULL']])],
        duration: 12, compare: ['outer', 0, 1],
        fields: [['rows', '输出行数', 'Output rows'], ['distinct', '不同的左行', 'Distinct left rows'], ['pair', '当前比较', 'Current pair']],
        data: (p, t) => { const a = joinRows(p, t); return [a.out.length, a.distinct, a.last && a.last.j >= 0 ? 'ABC'[a.last.i] + ' × ' + 'XYZ'[a.last.j] : '—']; },
        marks: () => [stop('first', '第一行', 'First row', 4), stop('second', '第二行', 'Second row', 8), stop('end', '完成', 'Result', 12)],
        forecast: { direct: true, at: 'end', label: '结果行数', en: 'Rows', digits: 0, unit: '',
            scale: () => ({ min: 0, max: 7, start: 3, step: 1 }), read: p => joinRows(p).out.length,
            explain: (p, _, zh) => p.outer ? (zh ? '每次配对各占一行。完全配不上的左行也各留一行。' : 'Every match contributes a row. Each unmatched left row contributes one too.') :
                (zh ? '只保留配对成功的行。' : 'Only matching pairs remain.') },
        given: (_, zh) => zh ? '按键相等配对。左表 A、B、C，右表 X、Y、Z。' : 'Join on key equality. Left rows A, B, C and right rows X, Y, Z.',
        hint: ['点一个表格行看它的配对结果，或切换 INNER 和 LEFT。', 'Pick a left row to see its matches or switch the join.'],
        note: joinNote, feedback: joinNote,
        assume: ['SQL 多重集等值连接。逐对比较，未知不匹配。结果保留行标识，未去重。显示顺序是演示次序。', 'SQL bag semantics. Equality join, unknown is not true. Keep row identities. No DISTINCT or order guarantee.'],
        source: 'PostgreSQL 7.2.1.1 · Joined Tables, 9.2 · Comparison',
    }),
    bplus: lab({
        inline: ['split', 'visited', 'found', 'touched'],
        cue: /B\s*(?:\+|加|plus)\s*(?:树|tree)|索引页分裂|数据库索引|范围扫描|index range scan/i,
        title: ['B+ 树索引与范围扫描', 'B+ tree index range scan'],
        why: ['叶页满了，把中间的键放进根之后，叶子里还能找到它吗？', 'After a leaf splits, does the key copied into the root still occur in the leaves?'],
        controls: [ctl('order', '阶数 d', 'Order d', 2, 4, 2, 1, '', true), ...listControls([2, 4, 6, 8, 5, 10, 12, 14, 16]), keyInput('lo', '下界', 'Lower bound', 5), keyInput('hi', '上界', 'Upper bound', 12)],
        compare: ['order', 3, 2], duration: p => btree(p).end,
        fields: [['touched', '累计改写页次', 'Page edits'], ['split', '分裂次数', 'Leaf splits'], ['visited', '扫描的叶页', 'Leaves read'], ['found', '区间结果', 'Keys found']],
        data: (p, t) => { const a = btree(p, t); return [a.writes, a.splits, a.visits, a.matches.join(' · ') || '—']; },
        marks: (p, e) => [stop('fifth', '第 5 个键', 'Fifth key', 5), stop('built', '建好', 'Built', 9), ...(e > 10 ? [stop('seek', '查起点', 'Seek', 10)] : []), stop('end', '查完', 'End', e)],
        hint: ['点叶子里的键改区间下界。把阶数改到 3，看插入时少改几页。', 'Tap a key for the lower bound. Try order 3 and compare index maintenance.'],
        note: treeNote, feedback: treeNote,
        assume: ['9 次唯一键插入，每页至多 2d 个键。重复键拒绝。叶分裂左 d 右 d+1，右首键复制到根。改写页次数计逻辑修改，未模拟磁盘缓存。', 'Nine unique-key attempts. At most 2d keys per page. Ignore duplicates. Split d and d+1, copy first right key to root. Count logical page edits, not disk I/O.'],
        source: 'UC Berkeley CS 186 · B+ trees, insertion and range scan',
    }),
    snapshot: lab({
        inline: ['first', 'second', 'sum', 'total'],
        cue: /事务隔离|隔离级别|不可重复读|可重复读|读已提交|数据库事务|transaction isolation|read committed|repeatable read|database transactions?/i,
        title: ['事务隔离与不可重复读', 'Transaction isolation and snapshots'],
        why: ['两次查询在同一事务里，分别读 A 和 B，加起来一定等于账上总数吗？', 'A and B are read separately inside one transaction. Must the sum equal a committed total?'],
        controls: [keyInput('a', '原 A', 'Initial A', 100), keyInput('b', '原 B', 'Initial B', 60), keyInput('amount', 'A 转给 B', 'Transfer', 20),
            pick('isolation', '隔离级别', 'Isolation', [['读已提交', 'Read committed'], ['可重复读', 'Repeatable read']]),
            pick('late', '写入者提交时机', 'Writer commit', [['在第 2 次读之前', 'Before second read'], ['在第 2 次读之后', 'After second read']])],
        compare: ['isolation', 1, 0], duration: 5,
        fields: [['sum', '两次查询相加', 'Sum of reads'], ['total', '已提交总数', 'Committed total'], ['first', '查询 1', 'Query 1'], ['second', '查询 2', 'Query 2']],
        data: (p, t) => { const a = ledger(p, t); return [a.combined ?? '—', a.actualA + a.actualB, a.first ?? '—', a.second ?? '—']; },
        marks: p => [stop('one', '读 A', 'Read A', 1), stop('private', '尚未提交', 'Uncommitted', 2), stop('commit', '写入者提交', 'Commit', p.late ? 4 : 3), stop('end', '对账', 'Check', 5)],
        hint: ['点提交标记，交换提交和第 2 次查询的顺序。再换隔离级别。', 'Tap commit to swap it with query two. Then switch isolation.'],
        note: ledgerNote, feedback: ledgerNote,
        assume: ['PostgreSQL 的普通只读 SELECT。转账用有符号整数单位，允许负数。读已提交按语句取快照，可重复读按第一次查询的快照。无行锁或写冲突。', 'PostgreSQL plain SELECTs. Signed integer balances. Per-statement snapshots at read committed. First-query snapshot at repeatable read. No locking reads or write conflicts.'],
        math: [tex `(A-d)+(B+d)=A+B`], source: 'PostgreSQL 13.2 · Transaction isolation',
    }),
};
//# sourceMappingURL=database.js.map