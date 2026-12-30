# 优化记录

按轮次记录：发现了什么、依据是什么、改了什么、怎么验证的、还剩下什么。

## 2026-12-30 · 第 1 轮（基于官方 0.4.2 + edge-tts，起点 `0fa1e24`）

### 基线

- `main` = 官方 0.4.2（`12cff0b`）+ edge-tts（`0fa1e24`）。
- 改动前全量测试：4366 条，4362 通过、4 失败：
  - `tests/remove.test.ts` 两条 chmod 断言（Windows 上官方基线本来就挂）；
  - `tests/obsidian/http.test.ts` 两条：按系统语言排序，测试写死了英文环境的顺序，zh-CN 机器上相反。
- `pnpm typecheck` 通过，`pnpm build` 通过（426 个实验）。

### 发现与改动

#### 1. 曲线上写了 y 的点被当成「离开曲线的点」（交互 / 教学）
- **依据**：`src/client/lecture/views/plot-dot.tsx` 里 `isFree` 只看最后一步有没有写 `y`。协议允许线上点也写 `y`（`protocol.ts` 的 `point` 说明：写了 y 可以「on the curve or off it」），模型常顺手写上；结果线上点拖动时上下乱走、不能带切线、提示写成「上下左右都行」。
- **改动**：新增 `onCurve(plot, {x, y})`（`plot-dot.tsx`）：没写 `y` 的在线上；写了 `y` 但与 `fn(x)` 在图上差不到 2 像素的也在线上。`isFree(plot, track)` 改为 `!onCurve`；吸附停点 `stops`、动画是否沿线滑（`along`）、标签引线都改用它。
- **验证**：`tests/lecture/figures.test.tsx`（`onCurve` 5 例）、`tests/repair-engineering-plot.test.tsx`（键盘右移沿线走 `1,1 → 1.08,1.1664`，上下键不动；真离开线的点仍能上下拖、提示文案不同）。61 条通过。

#### 2. 科学计数法在算式里是语法错误（模型写曲线被误拒）
- **依据**：`src/model/lecture/expr.ts` 的数字正则不认指数，`1e3*x` 报 `write "*" between 1 and "e"`，还误导模型写成 `1 * e3`（e 是常数）。
- **改动**：数字正则加上 `(?:e[+-]?\d+)?`；`2e`、`2e+`、`2e-x` 仍报错。
- **验证**：`tests/lecture/model.test.ts` 新增 `1e3*x`、`2.5e-4*x^2`、`3E2 + 1` 与 3 个拒绝样例。

#### 3. 表格里的科学计数法被悄悄跳过（对账漏检）
- **依据**：`src/model/lecture/check-numbers.ts` 的 `amountOf` 把 `3.0e1` 读成 `3.0` 加残余 `e1`，残余不合法 → 整格丢掉 → 这一行不参与表图对账，写错的数直接放过（`30` 会报，`3.0e1` 不报）。
- **改动**：`amountOf` 认指数；`decimals` 按「尾数小数位 − 指数」算（`3.0e1` → 0 位，容差 ±0.5；`6.0e0` → 1 位），舍入容差仍按有效数字走。
- **验证**：`tests/lecture/numbers.test.ts` 新增用例：`30`、`3.0e1`、`3e1` 都报；`9.0e0` 不报。
- **边界**：`3×10^1`、上标写法仍按「认不出就放过」处理，没动。

#### 4. 先猜模式留白把上下限算成 NaN（整张图空白）
- **依据**：`layoutPlot(..., room=true)` 里 `fn(xMin)` 不是有限数时（如 `sqrt(x)` 从 −1 开始），`Math.min` 把 NaN 带进 `min`/`max`，所有点变 NaN。正常校验过的模型输出走不到（`checkGuess` 要求 41 个点都有限），但 `layoutPlot` 自己的契约破了。
- **改动**：`start` 不有限就不留白；`floor` 计算时跳过非有限采样点。
- **验证**：`tests/lecture/figures.test.tsx` 新增 `sqrt(x)` 从 −1 开始的用例：上下限有限、有点可画。

#### 5. edge-tts 的 python 路径写死在某台机器上（可移植性）
- **依据**：`src/host/lecture/speech.ts` 原来只认 `DSH_TTS_PYTHON` 或 `C:\Users\Obz\.aside\...\python.exe`，别人装这个 fork 默认音色（`edge:xiaoxiao`）直接失败。另外实测 PATH 上的另一个 python（edge_tts 7.2.7）会 403，本机 aside 那个（3.15.3 / edge_tts 7.4.3）正常。
- **改动**：候选顺序 `DSH_TTS_PYTHON` → 本机装好的那个 → `python` / `python3` / `py`；每个候选探测 `import edge_tts`，找到的记住，没找到下次再试（装上不用重启）。
- **验证**：用编译后的 `lib/host/lecture/speech.js` 真合成一句：`ok 15120 bytes fff364 3977 ms`（MP3 帧头）。

#### 6. Obsidian 导入：大文件无上限读入、文件夹无上限遍历
- **依据**：`src/host/obsidian/http.ts` 的 `load()` 直接 `readFile`，20 MiB 上限要到 `textBook` 里才查（已经读进内存）；300 MiB 的 .md 实测 RSS 涨 2 GB。`notesIn` 先走完整棵树再比 200 篇上限，指到 `C:\Windows` 要 3 分钟。
- **改动**：
  - `load()` 逐篇先 `stat`，单篇和累计都卡 `MAX_BYTES.text`（超了 422 `heavy`）；
  - 给了 `picks` 就按名字直接解析（拒绝 `..` 和点开头的段），不再遍历；
  - 目录遍历找到 `MOST_NOTES + 1` 篇就停；读不了的子目录跳过，不让整次请求 500。
- **验证**：`tests/obsidian/http.test.ts` 新增：20 MiB + 1 字节的笔记 → `[422, 'heavy']`；`picks` 里带 `../outside.md` 不被读。

#### 7. 书架上并发写用同一个草稿名；book.json 坏了那本书再也放不回去
- **依据**：`src/host/book/shelf.ts` 的 `#put` 草稿名是 `${file}.${pid}.new`，两次写同一页会互相截断 / ENOENT（`scans.ts` 里 `draw` 与 `learn` 会并发写同一页）；`#store` 的草稿名带 `Date.now()`，同毫秒也会撞。`book.json` 解析失败后 `list()`/`get()` 都当它不存在，但目录还在，再传同一个文件时 `rename` 覆盖不了已存在目录（Windows EPERM）→ 永久卡死。
- **改动**：草稿名都加 `randomUUID()`；新增 `src/host/book/replace.ts` 的 `replaceBroken()`：换不过去时看旧 `book.json` 能不能解析，能就照原样报错，不能（坏了）就把旧目录改名为 `.{id}.broken-{时间戳}` 留着，再把新的换进去。
- **验证**：`tests/book/large.test.ts` 新增：把 `book.json` 截断后重开 `Books` → 看不到；重传同一份 → 放回去、名字对、旁边有 `.broken-` 目录。

#### 8. 其它写盘健壮性（小改）
- `src/host/lecture/speech.ts`：`trouble.log` 的读-改-写串行化（`#noting` 链），并发不再丢行；缓存 `.part` 改唯一名。
- `src/host/lecture/pictures.ts`、`src/host/own-model.ts`：`.part` 改唯一名。
- `src/host/move-in.ts`：搬课备份先写 `.part` 再改名，写一半断了不会留半截备份。
- `src/host/book/http.ts`：`POST /photos` 的上限取 `min(MAX_BYTES.photos, uploadBytes())`，尊重宿主的单次上传上限。

#### 9. Obsidian 列表排序跟系统语言走（测试在 zh-CN 上挂）
- **依据**：`byName` 用 `localeCompare(b, undefined, …)`，同一批笔记在 zh-CN 和 en 机器上顺序不同（实测 `数学笔记` 与 `数学教材`、`附录` 与 `数值计算` 相反）。
- **改动**：固定用 `'en'` 排序（与仓库现有测试的期望一致），跨机器一致。
- **验证**：`tests/obsidian/http.test.ts` 9/9 → 10/10（含新增用例）。

### 验证记录（本轮结束时）

- `pnpm typecheck`：通过。
- `pnpm build`：通过（426 个实验，`edge-tts-bridge.py` 在 `lib/host/lecture/`）。
- 全量测试（`--testTimeout=20000 --maxWorkers=4`，机器上 DSH 开着）：350 个文件，349 通过；4378 条，4376 通过、2 失败——只剩 `tests/remove.test.ts` 的两条 chmod 断言（Windows 官方基线既有失败）。
- 说明：默认参数（5 s 超时、全部 worker）下全量跑会有几十条 UI 测试超时，单独重跑这些文件都通过（如 `tests/levels.test.tsx` + `tests/repair-teaching-target.test.ts` 25/25）；是机器负载下的超时，不是回归。
- 结构守卫 `tests/structure.test.ts` 9/9 通过（`shelf.ts`、`layout.ts` 都在 400 行上限内，新文件 `host/book/replace.ts` 通过分层检查）。

### 决策

- 改动只在本地提交，不推送（用户要求未经授权不远程发布）；DSH 里装的还是 `0fa1e24`，等用户点头再推并重装。
- 没动 `update.ts` 的更新检查（仍查 npm 官方 `dsh-grind`）：它涉及「与官方一致」的约定，等用户决定走哪条路。
- 没动协议文案和 `check.ts` 的生成期规则（`tangent` 仍要求不写 `y`），只在交互层按几何判断，旧课也生效。

### 仍未解决 / 下一轮方向

- `3×10^1`、上标数字（`3×10¹`）在表格对账里仍被跳过；要做得先定好「约数 vs 精确值」的容差。
- `books` 里坏掉的 `.broken-*` 目录没有清理入口（只是留着不删）。
- `POST /photos` 仍把整包读进内存再拆（只是加了上限）。
- `scans.ts` 里 `draw` 与 `learn` 并发写同一页只是改成不互相踩，没有串行化。
- 更新检查指向 npm 官方包的问题（fork 用户点「更新」会被换回官方版）待用户选方案。
- 教学效果层面还没做真实学习者验证（本轮只覆盖程序可计算的事实）。

## 2026-12-30 · 第 2 轮（起点 `6cd79cc`）

两个只读研究 agent 分别审计了「学习记录 / 课程存储」和「讲座播放与渲染」，我逐条复核后实现并补测试。

### 发现与改动

#### 1. 更新检查认识 fork：不会再把 fork 换回 npm 官方版（`src/host/update.ts`）
- **依据**：`update.ts` 只查 npm 的 `dsh-grind`，从 `github:yongyih056-sudo/dsh-Grind#<提交>` 装的人点「更新」会被 `removeBundle` + `installBundle('dsh-grind@新版')` 换成官方版，edge-tts 就丢了；自己的仓库发新版也收不到提示。
- **改动**：安装来源含 `yongyih056-sudo/dsh-Grind` 时改走 `askFork`：读 GitHub `commits/main` 拿完整 sha，再读那个提交的 `package.json` 拿版本号；点更新用 `updateBundle(NAME, version, { spec: 'github:yongyih056-sudo/dsh-Grind#<sha>' })` 按新提交升级。连不上当没有新版，不退回官方源；宿主没有 `updateBundle` 就不给更新按钮。官方源安装的路径不变。
- **注意**：版本号比大小还是看 `package.json#version`——fork 加了提交要把 version 往上抬，别人才能收到提示。
- **验证**：`tests/update.test.ts` 新增 3 条（fork 有新版 → 用 spec 升级、不碰 remove/install；fork 没新提交而 npm 有新版 → 不提示不动；缺 `updateBundle` → `able=false`），14/14 通过。

#### 2. 表格对账认 `3×10^4`、`3×10⁴`、`3·10^{4}`、`10⁴`、`$3\times10^{4}$`（`src/model/lecture/check-numbers.ts`）
- **依据**：第 1 轮只认 `3e4`；教科书里常见的乘 10 的写法仍被当成「认不出的数」整格跳过，写错的数漏检。
- **改动**：`flat()` 前加 `sci()`：先把 `10` 后的上标数字换成 `^n`，把 `a×10^n`、`a·10^n`、`a*10^n`、`10^n`（含 `{}` 和 TeX 的 `\times`/`\cdot`）换成 `aen`/`1en`。
- **验证**：`tests/lecture/numbers.test.ts` 新增 10 个写法（对/错各 5），33/33 通过。

#### 3. 学习记录写盘串行化，写失败不再装作成功（`src/host/study.ts`、`src/host/http-study.ts`）
- **依据**：`Study` 没有写队列（`DtutorStore`、`CourseStore` 都有）。`during()` 不 await 的 `enter()` 和 `remove()` 交错时，后写的旧记录把 `deletedAt` 盖掉，删掉的主题重启后复活；`#save` 吞掉写盘错误，界面显示改了但重启就没了。
- **改动**：加 `#serial` 队列，`enter`/`arrange`/`remove`/`restore` 都在队列里按最新状态计算并写盘；`enter` 的「导师忙时这一轮照旧」仍在入队前同步记下，不改变当轮行为。`#save` 换成 `#write`：先改内存（马上生效），写失败回滚内存并抛错；`POST /open`、`POST /arrange` 失败回 500 `the change could not be saved`，`during()` 记 `onSaveError`。
- **验证**：`tests/carry.test.ts` 新增「删掉的同时还在记 / 置顶，重启后仍是删掉的」；`study.test.ts` 11/11 连跑 3 次稳定，`carry`/`recall` 一起 22/22。

#### 4. 回顾卡片：删/搬排进答题队列，换对话核对把卡片算进去（`src/host/recall.ts`、`src/host/study.ts`、`src/host/index.ts`）
- **依据**：`Recall.forget`/`carry` 绕过 `#queue`，和 `answer()` 交错时删掉的卡片会被答题后写回来成孤儿；`Study.carry` 的 `look()` 只比讲课、课程、诊断三样，卡片没抄齐也标 `carried: true` 然后删原课。
- **改动**：`forget`/`carry` 与 `answer` 共用一条队列；新增 `Recall.snapshot(sessionId)`（该对话的卡片按编号排），`StudySides.recallView` 接上，`look()` 把它一起比。

#### 5. 加课不会再让日子倒着走（`src/model/course/add.ts`）
- **依据**：新课插在「已上过的课」前面时，前面没上的课一直累加 shift，会排到后面那节已上过的课之后（复现：`l1@1 l2@3 l3@4 l4@5`，`l4` 已上，`l1` 后加一节 day 4 → `l3@6` 排在 `l4@5` 后面）。
- **改动**：往后挪时以「后面最近的那节已上过的课」的日子为上限。
- **验证**：`tests/course-add.test.ts` 新增一条（含单调性断言），9/9 通过。

#### 6. 讲座恢复：记录的那一步不在了，不再回到空板从头开始（`src/client/lecture/player.ts`）
- **依据**：`load()` 第一次带 `cursor` 时，`cursor` 的段落或步骤找不到（导师重排、段落删了）会让 `active = -1`、`shown = 0`，重开就是空板。
- **改动**：依次退到「那一段的最后一步」→「板子上最后一样东西」→「第 0 步」。
- **验证**：`tests/lecture/player.test.ts` 新增 2 条，37/37 通过。

#### 7. 电路工作台：电阻/电压的滑块能往上拖了（`src/client/circuit/workpad.tsx`）
- **依据**：滑块 `max = min(上限, max(2*base, value, 1e-5))`，当值已经比 `2*base` 大时 `max === value`，滑块卡在最右端只能往下拖；精确值只能用数字框改。
- **改动**：`max` 取 `max(2*base, 2*value, …)`。

#### 8. 无障碍：滑块公布合法的取值范围
- `views/ray.tsx` 瞄准（−88…178）、`views/molecule.tsx` 夹角（0…360）、`views/plane.tsx` 向量 x（−100…100）、`views/guess.tsx` 画线 y（图的下界…上界）补上 `aria-valuemin`/`aria-valuemax`，之前 `aria-valuenow` 会超出默认的 0–100。

#### 9. 小抄存进工作区：刚好撞名时换下一个编号，不整次失败（`src/host/course/save-notes.ts`）
- **依据**：先 `stat` 没有、再 `createIfAbsent` 写，中间被别人抢先建了同名文件时 `writeText` 抛 `FS_ALREADY_EXISTS`，外层 catch 直接 `SaveError('failed')`，不再试 `名字 2.md`。
- **改动**：循环里单独接住 `FS_ALREADY_EXISTS` 并 `continue`；别的错误照旧。
- **验证**：`tests/notes.test.ts` 新增「写的时候被抢先建了同名 → 存成 `极限 2.md`」，15/15 通过。

### 复核后驳回的两条报告

- 「`plot-dot.tsx` 键盘吸附取最远的停点」：源码是 `right * (v - best) < 0`（取最近），现有 U21 测试覆盖，未改。
- 「`part-end` 时上一步按钮带 ← 提示但无效」：`controls.tsx` 的 `part-end` 分支不渲染那个按钮；`paused` + `yours` 时 ← 有效，未改。

### 验证记录（本轮结束时）

- `pnpm typecheck`：通过；`pnpm build`：通过（426 个实验）。
- 全量测试（`--testTimeout=20000 --maxWorkers=4`）：350 个文件 349 通过；4387 条 4385 通过、2 失败——仍是 `tests/remove.test.ts` 的两条 chmod 断言（Windows 官方基线既有）。
- `tests/structure.test.ts` 9/9（`player.ts` 压在 400 行内）。

### 仍未解决 / 下一轮方向

- `Study.carry` 自身的 `#put` 不在 `#serial` 队列里（搬迁由 `move-in` 串行发起，暂未发现交错路径）。
- `POST /photos` 仍整包读进内存；`scans` 里 `draw` 与 `learn` 并发写同一页只是不互相踩。
- 复习/排课算法里可能还有边界（时区、跨天）没系统测过。
- 教学效果层面仍无真实学习者验证。

## 2026-12-30 · 第 2 轮收尾（日子边界 + 推送安装验证）

- 补 `tests/day-boundary.test.ts`（8 条）：`dayDate` 跨闰日/跨月/跨年、`dayDate`↔`dayNumber` 800 天往返、`localDay` 午夜前后、`daysKept` 在 29 / 29.999 / 30 / 31 天的边界与坏时间、`turnAfter` 五档间隔、`dueToday`（含今天不含明天）与 `comingUp`（含第 7 天不含第 8 天）、同日到期答错优先。检查未发现这些函数有缺陷（日期运算统一按 UTC 解析，`localDay` 只取本机年月日）。
- 全量测试（含日子边界）：351 个文件 350 通过；4395 条 4393 通过、2 失败——仍是 `tests/remove.test.ts` 的两条 chmod 基线失败。
- 已推送 fork `main` 到 `7fde7e8`（含第 1 轮、第 2 轮、日子边界测试）。
- 已用 DSH 自带 pnpm 重装到 profile：`github:yongyih056-sudo/dsh-Grind#7fde7e8455237a4cbf86e2a1f24d0d794610dfe4`，`node_modules/dsh-grind` 0.4.2。
- 装好后的副本实测：`lib/host/book/replace.js`、`lib/host/lecture/edge-tts-bridge.py` 在；表格对账 `3×10^1`/`30` 报错、`9` 不报；`update.view()` 返回 `{current:'0.4.2', latest:null, able:true}`（fork 版本号没变所以不提示新版，也不再去问 npm）；edge-tts 从已装副本合成成功（9792 字节 MP3，约 3.1 秒）。DSH 已重启（5 个进程）。
- profile 备份：`package.json.bak-20261230-1140`、`pnpm-lock.yaml.bak-20261230-1140`。

## 2026-12-30 · 第 3 轮（剩余问题 + 侧栏入口 + 与上游彻底区分）

### ① 剩余问题

- **认字和画页写同一张图**（`src/host/book/shelf.ts`、`src/host/book/replace.ts`）：新增 `Writer`，同一个文件按调用顺序一份一份换（草稿名带 `randomUUID()`），`draw` 先排、`learn` 后写，后来认字时转正的图不会被先前的画页盖回去。
- **`POST /photos` 攒完再拼**（`src/host/book/http.ts`）：按 `sizes` 先开一块总大小的内存边收边填；收到的比说好的多或少于 `sizes` 之和都回 400 `invalid-input`（超过上限仍回 422 `too-big`）。
- **`Study.carry` 的写没进队列**（`src/host/study.ts`）：`carry` 整段进 `#serial`。
- **学习记录的写盘重新设计**（`src/host/study.ts`）：第 2 轮把「算新记录」也挪进队列，导致 `during()` 不 await 的 `enter()` 不再同步生效（`study.test.ts`「忙的时候切过去又切回来」间歇失败）。现在改成：内存状态照旧**同步**更新（马上生效），盘上的写排进 `#flush(sessionId)` 队列，执行时写**当下最新**的一条；写失败把内存改回去（没被别人改过的话）并抛错。`remove`/`restore`/`arrange` 都走这一套，「删掉的同时在记」仍不会复活（`carry.test.ts` 覆盖）。

### ② DSH 左栏「学习」入口

查了 DSH 0.4.x 的 `ui-sidebar`：侧栏入口的「未固定」列表只存在内存里（`createPanelPins()` 初始为空 → 所有入口默认固定），插件重载即重置、不读 localStorage。本插件注册在 `sidebar.panellist`（`id: diagnostic-tutor-board`，`order: 42`），装好启用后左栏直接显示「学习」，不会落进「更多」——默认就是固定状态，不需要改 DSH。本轮改名后重装实测入口正常。

### ③ 与上游彻底区分

- 包名：`dsh-grind` → **`@yongyih056/dsh-grind`**（`package.json`、`cordis.patch.yml`、`tsdown.config.ts` 客户端 bundle id、`dsh-plugin.naming.json` 的 namespace/coordinate/packageName、`src/host/update.ts` 的 `NAME` 与 `Symbol.for`、`src/client/study/update.ts` 的 sessionStorage key、更新失败提示文案、`src/host/web/deepseek.ts` 的 consumer 与 user-agent、相关测试）。
- 仓库链接：`package.json` 的 repository/homepage/bugs、`about.tsx`、分享页页脚、README（中英）、CONTRIBUTING（中英）、SECURITY、issue 模板 → `https://github.com/yongyih056-sudo/dsh-Grind`；README 的安装步骤改成填 `@yongyih056/dsh-grind` 或仓库地址。
- 保留不动的：`SHARED_FORMAT = 'dsh-grind-course'`（已分享的课程文件格式，改了旧文件读不了）、`NOTICE`/授权署名与插画出处（许可要求）、内部 id `diagnostic-tutor*`（路由与本地数据目录，改了旧数据找不到）。
- 效果：npm 上的官方 `dsh-grind` 与本包不是同一个名字，DSH 的更新按钮也只会去 `yongyih056-sudo/dsh-Grind` 的新提交；上游更新再也套不到这份上。
- 版本号仍是 `0.4.2`（fork 发新版时抬 `package.json` 的 version 即可触发更新提示）。

### 第 3 轮实测：DSH 0.4.0-rc.2 的侧栏入口与安装方式

- **侧栏入口默认固定**：读 DSH `ui-sidebar` 源码，`createPanelPins()` 初始 `unpinned: []`（全部固定），只在内存里、插件重载即重置。插件运行后左栏直接有「学习」（英文界面 Learn），行尾有「Unpin … from sidebar」。所以 ② 不需要改 DSH；入口缺失的原因是插件本身没在跑（见下）。
- **git-spec 安装的包在 DSH 里起不来**：用 `pnpm add github:yongyih056-sudo/dsh-Grind#<sha>` 装进 profile（无论包名是 `@yongyih056/dsh-grind` 还是改成不带 scope 的临时名），DSH 插件页里组件一直是 `Not running`（fiber 为 null，客户端的 `client.js` 也没进 `/plugins/??…` 合并请求），侧栏自然没有「学习」。同一份代码用 `pnpm pack` 打成 tgz、`pnpm add file:…tgz` 装 → 组件 `Running`，侧栏「学习」出现且已固定。结论：这台 DSH（0.4.0-rc.2）对 git spec 装的 bundle 加载有问题，分发改用 tgz。
- **DSH 插件页的 GitHub 地址安装**：填仓库地址后连接检查 5 秒超时（本机直连 github.com 不稳），本网络下走不通；tgz 安装可用。
- **最终状态**：profile 依赖 `@yongyih056/dsh-grind: file:D:/ARN/dist/yongyih056-dsh-grind-0.4.2.tgz`，`dsh.profile.bundles` 末位 `@yongyih056/dsh-grind`；插件页组件 `diagnostic-tutor @yongyih056/dsh-grind Running`，左栏「学习」已固定。profile 备份：`package.json.bak-20261230-1210` / `-1240`、`pnpm-lock.yaml.bak-20261230-1210`。
- 说明：tgz 由 `pnpm pack` 从 `main@08ef382` 打出，放在 `D:/ARN/dist/`；以后 fork 发版照这个流程：抬 version → `pnpm pack` → 装 tgz。
