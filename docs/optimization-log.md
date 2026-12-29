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
