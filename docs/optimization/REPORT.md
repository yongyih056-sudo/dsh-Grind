# DSH-Grind 全面优化报告

日期：2026-12-28 · 基线提交：`ba0d429`（上游 `main`，0.3.4）· 工作分支：`optimize/comprehensive-2026-12`

## 0. 先说结论

- 仓库已经是一个**完整历史的本地 Git 仓库**（493 个提交，非浅克隆），可以直接加 remote 推送到自己的 GitHub。
- **可复现的实测提升**（同一台机器、同一基准脚本，预热后的平均每次耗时）：
  - 白板表图对账 `checkNumbers`，40 段历史板书：**26.59 ms → 约 2.1–3.3 ms（约 9.6–12.8×）**；同场景 `checkSteps` 21.5 ms → 约 2.6–4.2 ms。
  - 课程提示词 `learning-course:state`：**14.29 ms → 约 3.5–5.2 ms（约 2.8–4.0×，多次运行有波动）**；每次重建课程视图次数 **4 → 1**，门面 `lecture.tellings` 调用 **160 → 0 + 1 次批量**。**更正（2026-12-28 审计）**：`aheadIn` 的 `lectures.view` 与 `courseSummary` 的 `lectures.best` 仍会逐节触发全表扫描，实测一次 context 仍有 **79 次** `segments.entries()`；详见 [AUDIT-2026-12-28.md](AUDIT-2026-12-28.md) 第 1 条。
  - 协议段 `learning-course:protocol`：**3.35 ms → 0.065 ms（约 51×）**。
- **没有达到“全项目 100×/10000×”**。JS 侧真实热点只找到上述几处；用户等的主要是 LLM、网络和发音服务。报告只给出测到的数字，不外推。
- 已把 4 类平台/构建 bug 与 2 个真实逻辑 bug 修好；新增 **9 个属性测试文件、15 条 fast-check 属性**，覆盖历史上多类修复；发现并记录了 6 个隐式不变量反例，其中 2 个已修、4 个在当前宿主前提之外（见 [INVARIANTS.md](INVARIANTS.md)）。
- “删掉一半代码而不破坏任何东西”：**没有做到，也不应该假装做到**。审计证据见第 6 节；仓库是内容密集型（实验/课程内容约占源码 44%），不是死代码密集型。

最终验证（本机，Windows 11 / PowerShell 5.1 / Node v24.13.1 / pnpm 10.26.2 / DSH 0.4.0-rc.1）：

```
pnpm typecheck   → 通过
pnpm test        → 263 个测试文件，3341 条测试全部通过（含 build）
pnpm build       → 通过（356 experiments, 2562 regions）
```

## 1. 基线状态与跨平台修复

之前仓库在 Windows 上无法跑通自身的验证，这是最先修掉的一类“优化”：

| 问题 | 根因 | 修复 |
|---|---|---|
| `pnpm build` / `pnpm test` 在 Windows 直接失败 | `package.json` 的 build 用 Unix 的 `rm -rf lib`，cmd.exe 不认识 | 新增 [tools/clean.mjs](../../tools/clean.mjs)（Node `rmSync`），build 改为 `node tools/clean.mjs && …` |
| 4 条测试失败 | 测试只认 LF（`skills/*.md` 的 CRLF 不匹配）、`readdir` 的反斜杠路径不匹配断言正则、`chmod(0o500)` 在 Windows 不能禁止目录写入 | 读取时统一 `\r\n → \n`；测试路径统一 `/`；把 chmod 失败注入改为“把 sessions 目录换成同名普通文件”，所有平台都确定性失败 |
| `tests/mock-model.test.mjs` 整个 suite 加载失败 | e2e mock 文件首行 shebang 被 Vitest 的模块加载器拒绝（Node 直接 import 正常） | 去掉这个 `.mjs` 首行的 `#!/usr/bin/env node`；用 `node script.mjs` 启动不依赖它 |
| Windows 上重建的 `lib/` 产生 11 个文件的大 diff | 源文件被 CRLF 检出，模板字符串里的换行原样进入编译产物 | `.gitattributes` 新增 `* text=auto eol=lf`，强制所有文本文件 LF |
| Windows 上 `lib/share.js` 膨胀到 6.9 MB | `onlyFaces` 插件用 `/ui/art/...` 匹配模块 id，Windows 模块 id 是反斜杠，规则没生效，多余的插画被内联进离线播放器 | `id.replaceAll('\\','/')` 后再匹配；产物恢复到 **4,159,366 字节**（与提交版本一致） |

## 2. 性能优化：表图对账 `checkNumbers`

**问题**：`checkNumbers(before, steps)` 每次调用重建整块板书的历史表/图，并让每张表与每张图两两对账（每对还要采样 61 点看曲线）。随着历史段数增加，一次 `checkSteps` 的有效校验成本近似二次增长。每次讲新课都会触发它。

**修复思路**（[src/model/lecture/check-numbers.ts](../../src/model/lecture/check-numbers.ts)）：

- 只有本段新画的图才需要检查轴名（`freshGraphs`）。
- 旧表只与“本段新画的非裸图”比较；旧图与新表的比较仍做；旧表与旧图的比较只在“可能抑制新图报错”时才做。
- 找到任意一张对得上的图就停止；不需要把历史旧对账结果全部重算。
- 输出顺序、issue 文案、`step` 编号保持完全一致。

**基准**（`node tools/bench/numbers.mjs`，历史每段=1 表+1 图+1 曲线+1 点+1 柱状图+1 段文字；数字为本机重复测量的代表值）：

| 历史段数 | checkNumbers 前 (ms) | checkNumbers 后 (ms) | checkSteps 前 (ms) | checkSteps 后 (ms) |
|---:|---:|---:|---:|---:|
| 0 | 0.165 | 0.166 | 0.875 | 0.855 |
| 5 | 1.017 | 0.332 | 1.847 | 0.554 |
| 10 | 2.637 | 0.502 | 2.919 | 1.195 |
| 20 | 8.992 | 1.139 | 9.298 | 1.363 |
| 40 | 26.588 | 2.457 | 21.524 | 3.716 |

40 段时 `checkNumbers` 重复跑为 3.327 / 2.069 / 2.770 / 2.991 ms；加速比约 8.9–12.8×（不是 100×）。原始输出与脚本：[baseline-numbers.txt](../../tools/bench/baseline-numbers.txt)、[optimized-numbers.txt](../../tools/bench/optimized-numbers.txt)、[numbers.mjs](../../tools/bench/numbers.mjs)。

**等价性证据**：把优化前的编译产物与优化后同时加载，对 600 组随机历史/步骤（含裸图、非裸图、新表、旧图、曲线、点标签）比较返回的 JSON，**全部逐字节一致**。差分脚本是一次性审计脚本，未纳入仓库；另有 `tests/lecture/numbers.test.ts`、`tests/repair-engineering-*.test.*` 共 74 条测试通过。

## 3. 性能优化：课程提示词只算一次视图 + 批量取讲课进度

**问题**：`learning-course:state` 一次生成里：

1. `registerCoursePrompt` 先 `store.view(id)`；
2. `openLecture` 内部再 `store.view(id)`；
3. `aheadOf` 内部第三次 `store.view(id)`，又调了一次 `openLecture`（第四次）；
4. `CourseStore.view` 又对每节计划课调用一次 `lectures.tellings`，每次 `tellings` 都遍历并排序**整张 segments 表**（截图基准里 2195 行）。

**修复**（[src/host/course/prompt.ts](../../src/host/course/prompt.ts)、[src/host/course/store.ts](../../src/host/course/store.ts)、[src/host/lecture/store.ts](../../src/host/lecture/store.ts)）：

- 新增内部 `openIn` / `aheadIn`，接收已经算好的 `CourseView`；导出的 `openLecture` / `aheadOf` 保留原签名，内部委托。
- `learning-course:protocol` 只需要 `books` / `exam` 标志，改用新增的轻量 `CourseStore.record()` 直接读原始课程记录，不再构造完整课程视图。
- `LectureStore.tellingsMany(ids)` 一次遍历 segments 表，按课程各节 id 分组并各自按 `seq` 排序；`CourseStore.view` 优先批量取，若注入的 lectures 对象没有该方法则回退到原来的逐节 `tellings`（兼容测试/其它注入实现）。

**基准**（`node tools/bench/state.mjs`；40 节课、39 节有讲课记录、2195 条段、578 条小测、另加 200 个噪声会话）：

| 指标 | 前 | 后 | 变化 |
|---|---:|---:|---:|
| `systemPrompt.context['learning-course:state']` | 14.291 ms | 3.538 ms（再次运行为 5.180 ms） | **约 2.8–4.0× 更快** |
| `systemPrompt.section['learning-course:protocol']` | 3.350 ms | 0.065 ms（再次运行为 0.056 ms） | **约 51–60× 更快** |
| 单次 context 内 `CourseStore.view` 调用次数 | 4 | 1 | 少算 3 次 |
| 单次 context 内门面 `lecture.tellings` 调用次数 | 160 | 0（1 次批量） | 消除了 `CourseStore.view` 的逐节扫描 |
| 单次 context 内 `segments.entries()` 全表扫描（审计实测） | 未测 | **79**（41 `view` + 39 `best`） | **未消除**，见审计报告第 1 条 |
| `CourseStore.view` 本身 | 2.206 ms | 1.824 ms | 约 1.2× |

原始输出：[baseline-state.txt](../../tools/bench/baseline-state.txt)、[optimized-state.txt](../../tools/bench/optimized-state.txt)、[state.mjs](../../tools/bench/state.mjs)。用 `pnpm bench` 可以一次重建并跑两个基准。

**其它已知热点（本次未改）**：`demosFor` 每次提示词重扫实验目录（约 1.3–3.3 ms，取决于课题）、`deriveGoalView` 的逐概念过滤（约 0.5 ms）、`courseView` 的逐课扫描（约 1.3 ms 基准值）。评估后收益/风险比不如上面三项，未动。

## 4. 正确性：属性测试（从历史修复反推性质）

新增依赖 `fast-check 5.0.1`，`tests/property/` 下 9 个文件共 **15 条属性**，种子固定、每条跑 80–200 次：

| 文件 | 属性数 | 编码的历史问题 / 不变量 |
|---|---:|---|
| `model-text.test.ts` | 3 | 转义代码块修复的守卫与幂等（历史 `caa818f`） |
| `book-runs.test.ts` | 3 | PDF 同行分栏间隔、`lineText` / `boxesFrom` / `findChars` 不跨列拼数字（历史 `39c3cd6`） |
| `book-exam-split.test.ts` | 1 | 试卷切题/墨迹裁剪不包含答案、不越过下一题（历史 `979eb6e`、`7649036`） |
| `circle-winding.test.ts` | 1 | 反复描圈/反向描圈不改变圈内区域（历史 `6f249ac`） |
| `course-add.test.ts` | 1 | 加课保留旧课/顺序/已学日期且日期单调（历史 `d2e0de7`；**本次找到真 bug**） |
| `course-carry.test.ts` | 2 | 未覆盖的知识点不带入总结；未解决小测去重、排序、截断（历史 `cc54239`） |
| `physics-domain.test.ts` | 2 | 量程包围合法值、题面合法值不被改写（历史 `aca919e`、`dca1b29`） |
| `lecture-player-resume.test.ts` | 1 | 暂停/续播/变速不重置到句首（历史 `6f249ac`） |
| `recall-transition.test.ts` | 1 | 回顾档位有限自动机闭合（本次不变量审计发现越界） |

另外新增 `tests/lecture/tellings-many.test.ts`，验证批量取数与逐节取数完全等价、与行顺序无关。

**没有做到“每个修过的 bug 都变成属性测试”**：仓库有 122 个 fix 提交（`git log --grep=fix` 统计），很多是 UI/资源/文案/平台特定问题，不能自然写成纯输入→输出属性。本轮覆盖的是可泛化的根因类别；其余用现有回归测试保留。现有测试数从 253 个文件 / 3325 条（含 mock-model 6 条）增加到 263 个文件 / 3341 条。

### 属性测试抓到的真实 bug：加课日期倒挂

[src/model/course/add.ts](../../src/model/course/add.ts) 原来只把新课/后移课压在“紧跟其后的那一节旧课”之前；如果那节旧课还没开始，而更后面的某节**已开始**（`started` 不必是前缀；直接跳着听是支持的），前面的课会被推过已开始的课。最小反例：

```
计划:   l0@1, l1@1, l2@1 (started = {l2})
新加:   n0@5, after = l0
旧结果: l0@1, n0@5, l1@5, l2@1   ← 日期倒挂
修复后: 新加/可挪旧课都受“后面最近一节挪不动的课”约束；属性测试通过
```

修复：从右往左预计算 `nextFixed[i]`（后面最近一节 `started` 或 `fixed` 课的日期），新课和可挪旧课都取 `min(想排的那天, nextFixed[i])`，同时保持 `last` 单调。新增的 property 与既有 `tests/course-add.test.ts` 全部通过。

### 第二个逻辑修复：回顾档位越界

`turnAfter(5, true, today)` 旧版返回 `step: 6`，而 `RecallSchema.step` 最大是 5（`GAPS.length`）。虽然宿主不会对 `due: null` 的终止卡再问，但这让导出的纯函数不闭合。现用 `Math.min(step + 1, GAPS.length)` 停在最后一步，并加了属性测试。

## 5. 隐式不变量

见 [INVARIANTS.md](INVARIANTS.md)：15 条不变量，分“构造性论证 / property-tested / 有界穷举 / 反例未修 / 已修复”。要点：

- **已修复并测试**：加课日期单调（#1）、回顾档位闭合（#2）。
- **构造性成立**：`splitKey(lessonKey(s,l))` 的第一条、`unitsOf` 分区、`scheduleOf` 守恒、`normalizeJudgment` 幂等、`mergeSpans`（合法区间前提）、DAG 上的 `topologicalOrder`。
- **只在宿主写路径成立、schema 不保证**：小测答案前缀与引用完整性、课程 id/`lastLesson`、`CourseBook.picks` 的 `from≤to`。
- **仍有反例（当前宿主前提之外）**：`recallId` 超长、裸会话 id 与 `--l<数字>` 形态冲突、`Date.UTC` 对 0099 年的映射与不存在的日期被接受、41 个 active 概念直接调用 `fallbackBlueprint` 超上限。为什么现在不修：修键/日期要迁移已有学习数据，超上限在宿主正常路径不可达；全部写明并保留测试入口。

**证明口径**：没有用 Coq/Lean/TLA+ 之类的机器证明；以上“构造性论证”是人工从代码路径推导，和 property test、有限穷举分开标注，不混称“已形式化证明”。

## 6. 代码规模与“删掉一半代码而不破坏任何东西”

用脚本对 tracked 文件做 LOC 与引用图审计（不含 node_modules）：

| 区域 | 文件 | 代码行 | 说明 |
|---|---:|---:|---|
| `src` | 881 | 91,977 | 手写产品代码 |
| `lib` | 914 | 60,361 | **构建产物但被 Git 跟踪**；是 GitHub 网址直接安装的关键 |
| `tests` | 266 | 35,205 | 其中 `tests/property` 新增 9 个文件 |
| `tools` | 161 | 13,107 | e2e、课程示例、生成脚本 |
| 手写合计（src+tests+tools+配置） | – | 140,411 | – |

- **没有任何可删的大块死代码**：import 图里除两个仅构建入口/环境声明和 tsdown 动态入口外，所有 `src` 文件都可达；真正的未用运行时导出只有 2 个（约 2–6 行）；未引用图片 3 张（约 163 KB）。
- **实验/课程内容占源码 44%**（`src/model/lecture/labs` + `src/client/lecture/labs` ≈ 40,555 行），这是产品本体，不是冗余。
- **不引用的 tools** 有 64 个文件 / 8,039 行（约占手写的 8.7%），但多数是文档里的人工 e2e 走查与课程生成器；删掉会失去验证/维护能力，未删。
- **`lib` 不能直接删**：README 明确记录“从仓库网址安装”依赖仓库里打包好的程序；`package.json` 的 `main`/`exports`/`types`/`dsh.client`/`dsh.bundle` 都指向 `lib` 或根文件。改走 npm/Release 安装并加 prepack 才可能不提交 `lib`，那是一个产品分发决策，不是“删死代码”。
- **测试不能删**：35k 行是安全网；属性测试正是靠它才有意义。

所以本轮**没有删除产品功能、没有删测试、没有删除生成物**；只做了可验证的加法和修复。要“删一半”，唯一诚实的路径是砍掉实验系统或整个客户端界面（约 44%–55% 源码），那会破坏用户核心学习功能，不符合“without breaking anything”。

## 7. 没有做/残留风险

- **没有跑真实浏览器/桌面 DSH 的端到端走查**（仓库的 `tools/e2e` 需要 macOS + Chrome + DSH 桌面版；本机是 Windows）。本次验证是 typecheck、build、Vitest（含 jsdom 测试）与 Node 微基准。
- 性能数字是**一台 Windows 机器的预热循环微基准**，会随 CPU、电源模式波动（40 段基准重复值 2.1–3.3 ms）。没有做真实课堂上的人类延迟测量。
- `pnpm` 本机 10.26.2，CONTRIBUTING 推荐 11.7.0；`pnpm install --frozen-lockfile`、build、test 在 10.26.2 下都成功，但仍未在 11.7.0 / macOS / Linux 复验。
- `checkNumbers` 优化只对“一段新步骤 + 大量历史”这一典型场景做了逐字节差分；没有做全量历史数据回放。
- 不变量 3–6 号的反例未修，已写清前提；不要把它们当成已消除的缺陷。
- “100×/10000×” 没有达成：局部最大实测约 51×（协议段），整体课程上下文约 4×，白板对账约 10×；整体体验主要仍受制于模型/网络。

## 8. 复现与推送到自己的 GitHub

```sh
cd D:\ARN\dsh-Grind

# 该目录现在有完整历史，不是浅克隆
git rev-list --count HEAD
git branch --show-current      # optimize/comprehensive-2026-12

# 验证
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test                       # 含 build 与 tests/property
pnpm bench                      # build + numbers.mjs + state.mjs

# 推送到自己的账号（先在 GitHub 建一个空仓库，或用已有仓库）
git remote add mine https://github.com/<你的用户名>/dsh-Grind.git
git push mine main
git push mine optimize/comprehensive-2026-12
```

`origin` 仍指向上游 `SenmuuuuW/dsh-Grind`，方便继续对比/同步；`mine` 是你自己的远端。原始基准输出在 `tools/bench/baseline-*.txt` 与 `optimized-*.txt`。

## 9. 2026-12-29 追加

工具链升级（vitest 4 / jsdom 29 / vite 7.3.8 / cordis 4.3.0）、发版自动化、状态模型测试与基准方法改进见 [AUDIT-2026-12-28.md](AUDIT-2026-12-28.md) 的「追加验证（2026-12-29）」。本报告的性能数字仍是 2026-12-28 的测量，未改写；基准脚本现在取 5 轮中位数并记录 CPU 时间。

## 10. 合并公开 0.3.8（2026-12-29）

公开仓库已从 0.3.4 走到 0.3.8（48 个提交）。本分支已合并 0.3.8，保留上游的功能与修复，同时保留本报告里的性能、安全、测试与工具链改进；合并后的版本是 0.3.9。冲突处理与合并后的验证见 [AUDIT-2026-12-28.md](AUDIT-2026-12-28.md) 的「合并公开 0.3.8（2026-12-29）」。

## 11. 第二轮：速度与 token（2026-12-29）

0.3.9 之后又做了一轮按模块的优化，版本升到 0.3.10：协议压缩、课程按阶段给协议、状态摘要压缩、实验匹配缓存、客户端可见性轮询，以及新的 token/缓存基准。实测与取舍见 [SPEED-TOKENS-2026-12-29.md](SPEED-TOKENS-2026-12-29.md)。
