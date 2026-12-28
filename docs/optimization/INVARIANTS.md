# 隐式不变量目录（2026-12-28）

本文件记录审查 `src/model/**` 与 `src/host/**` 后找到的隐式不变量。**状态口径**：

- **构造性论证**：从代码路径和写入前提直接推出，人工核对过；不是机器证明。
- **property-tested**：有可复现的 fast-check 属性测试（`tests/property/`）。
- **有界穷举**：在有限输入空间里逐个检查过，不代表任意规模成立。
- **反例（未修）**：当前代码仍可构造，通常需要超出宿主实际约束的输入；已写明前提。
- **已修复**：本次优化修掉了，并有回归测试。

> 没有使用 Coq/Lean/TLA+ 等证明助手。这里的“证明”都是构造性论证加测试证据，二者在表中分开标注。

| # | 不变量 | 位置 | 状态与说明 |
|---:|---|---|---|
| 1 | 对按日期排好的路线和宿主的合法加课请求，`addLessons` 返回的 `day` 非递减，与 `started` 是否是前缀无关。 | `src/model/course/add.ts` | **已修复 / property-tested**。旧实现只压住紧邻的下一节旧课，非前缀的已学课会被越过（反例见下）。现用“后面最近一节挪不动的课”作为上界；`tests/property/course-add.test.ts` 150 次生成，含已开始/已替换/固定考试日。 |
| 2 | `turnAfter(step,…)` 的结果必须落在 `RecallSchema` 的 `step ∈ [0, GAPS.length]` 内：答对进一档，答错回 0，最后一档之后 `due = null`。 | `src/model/recall.ts` | **已修复 / property-tested**。`turnAfter(5,true,…)` 旧版返回 `step:6`，越出 `max(5)`；现用 `Math.min(step+1, GAPS.length)`。宿主目前不会对终止卡再调用，但函数本身现在闭合。`tests/property/recall-transition.test.ts`。 |
| 3 | `recallId(sessionId,lessonId,no,index)` 对所有 `QuizSchema` 合法字段落在 `SAFE_KEY`（≤128 字符）内并保持单射。 | `src/model/recall.ts:60`、`src/model/schema.ts` | **单射：构造性论证**（`lessonId` 不含 `-`，可从右侧切分）。**长度：反例（未修）**：`sessionId = "a".repeat(128), lessonId = "l1", no = 1, index = 0` → 137 字符。DSH 实际会话 id 远短于此，故当前不可达；改格式会破坏已有回顾记录，本次未动。 |
| 4 | `splitKey(lessonKey(s,l)) = (s,l)` 对所有合法对成立；`splitKey(s) = (s, undefined)` 对每个“纯会话 id”成立。 | `src/model/course/types.ts:253-257` | **第一条：构造性论证**。**第二条：反例（未修）**：裸 id 结尾若形如 `--l1` 会被解析成 `{sessionId, lessonId:"l1"}`，与另一门课的第一次课键撞车。宿主生成的会话 id 不含此形态；本次未改编码。 |
| 5 | 在合法公历日期上，`dayDate(s, dayNumber(s,d)) = d` 且 `dayNumber(s, dayDate(s,n)) = n`；`DaySchema` 只接受真实存在的日期。 | `src/model/course/types.ts:259-265`、`src/model/course/schema.ts` | **正常现代日期：构造性论证 + 现有测试**。**边界反例（未修）**：`dayDate("0099-01-01",1)` 得到 `1999-01-01`（`Date.UTC` 对 0–99 年的映射）；`dayDate("2026-02-30",1)` 得到 `2026-03-02`，而 `DaySchema` 只查正则，宿主确认端点会接受不存在的日期。 |
| 6 | `unitsOf` 按出现顺序把课程划分成连续单元，`from` 正确；显式同名单元不会被拆开；`tidyUnits` 幂等。 | `src/model/course/units.ts` | **构造性论证 + 有界穷举**（至多 5 位的显式单元名序列全枚举，未发现违反）；现有 `course.test.ts` / `course-add.test.ts` 覆盖。 |
| 7 | `scheduleOf`：总分钟数等于各节之和；周分布长度为 `ceil(lastDay/7)` 且总和守恒；`exam.late` 等于超考试日的节数；`lastDay = max(1, days)`。 | `src/model/course/schedule.ts` | **构造性论证**（只依赖 `PlanLesson` 的字段范围）。现有测试覆盖。 |
| 8 | `CourseStore` 写入的小测满足：`answers` 是 `questions` 的前缀；每个答案合法或 `null`；`right` 在选项范围内；`answeredAt` 存在当且仅当全答完；`(lessonId,no)` 唯一；挂起引用都指向存在对象。 | `src/host/course/asked.ts`、`src/host/course/store.ts:327-374`、`src/model/course/guide.ts:32-40` | **构造性论证（靠宿主写路径）**，不是 `QuizSchema` 保证；schema 允许不满足这些约束的记录。 |
| 9 | 课程路线 lesson id 互异、形如 `l<数字>`，且数字均不超过 `lastLesson`；`lastLesson` 只增不减。 | `src/model/course/schema.ts:14,101-102`、`src/host/course/store.ts:254-291` | **构造性论证（靠宿主写路径）**；单看 schema 不保证。 |
| 10 | 无环知识点图上，`checkBlueprint` 报告重复 id 当且仅当两个模块/课 id 相同；报告先修顺序问题当且仅当某条传递先修的首次排课不早于依赖它的课。 | `src/model/blueprint.ts:54-124`、`src/model/graph.ts:94-107` | 重复规则：**构造性论证**。先修顺序：**有界穷举**（4 节点 64 种边集 × 149 种排课）；任意 n 未证明。 |
| 11 | `fallbackBlueprint` 确定性；对 ≤40 个 active 概念产生 1..8 个模块、≤40 节课且通过导师校验。 | `src/model/blueprint.ts:134-195`、`src/host/store-ops.ts:184-186` | 确定性：**测试过**。上界：**宿主限制 40 个 active 概念**；直接调用 `fallbackBlueprint` 给 41 个无依赖概念会产生 1 个模块 41 节课（`checkBlueprint` 报 `too_big`）——**超出宿主前提的反例**，本次未在函数内加裁剪。 |
| 12 | `normalizeJudgment` 幂等；自评/选择题评分降级只影响允许的状态；真实误解在后续真实证据出现前保持为当前派生状态；自评不会产生 `shown`。 | `src/model/schema.ts:140-145`、`src/model/derive.ts:71-113` | 幂等：**构造性论证**；其余：**测试覆盖的指定序列**，未做任意序列证明。 |
| 13 | `applyLearnerOps` 保留（除删除外的）id 集合，每个 id 恰好一个对象，不凭空引用概念，不修改入参，结果满足 schema。 | `src/model/blueprint.ts:198-235` | **测试过 + 结构上由构造保证**（前提：输入 id 已唯一、合法）。`tests/blueprint.test.ts:299-337`。 |
| 14 | 对宿主已拒绝环的 DAG，`topologicalOrder` 满足每条边（先修在依赖前）；`hasCycle` 当且仅当 active 引用子图有环。 | `src/model/graph.ts:7-72`、`src/host/store-ops.ts:164-186` | DAG 顺序：**构造性论证 + 有界测试**；环输入下 `topologicalOrder` 明确不保证拓扑序。 |
| 15 | 对合法区间（`from≤to`），`mergeSpans` 输出有序、互不相交、不相邻且恰覆盖原并集；幂等；`countPages` 等于并集大小。 | `src/model/book/types.ts:119-130` | **构造性论证 + 有界穷举**（`[1,4]` 内 10 个区间的 1024 个子集）。`CourseBook.picks` schema 本身不保证 `from≤to`，前提来自宿主写入。 |

## 反例速查

1. **加课后日期倒挂（已修复）**：计划 `l0@1(U0), l1@1(U0), l2@1(U0)`，`started={l2}`，新加 `n0@5` 放在 `l0` 后。旧结果 `l0@1, n0@5, l1@5, l2@1`；修复后新加/可挪旧课都被 `l2@1` 压住，结果全在 day 1。属性测试种子 20261226。
2. **回顾档位越界（已修复）**：`turnAfter(5, true, "2026-12-24")` 旧结果 `{step:6,right:true,due:null}`，超出 `RecallSchema.step.max(5)`。
3. **回顾键超长（未修，不可达前提）**：见上表 #3。
4. **日期算术边界（未修）**：`dayDate("0099-01-01",1) === "1999-01-01"`；`dayDate("2026-02-30",1) === "2026-03-02"`；`dayNumber("2026-02-30","2026-03-02") === 1`。
5. **兜底蓝图超上限（未修，超出宿主前提）**：41 个 active、无依赖概念直接调用 `fallbackBlueprint` 得到单模块 41 节，`checkBlueprint` 报 `too_big`；宿主正常路径最多 40 个 active。
6. **复合键歧义（未修，超出 id 约定）**：`splitKey("a--l1")` 返回 `{sessionId:"a",lessonId:"l1"}`，与 `lessonKey("a","l1")` 同形；DSH 生成的会话 id 不含 `--l<数字>` 结尾。

## 测试与复现

```sh
pnpm typecheck
pnpm test                       # 全量；包含 tests/property
pnpm exec vitest run tests/property --reporter=dot
```

属性测试使用 fast-check 5.0.1，种子固定、运行次数 80–200，文件名与对应历史修复写在每个文件的注释里。
