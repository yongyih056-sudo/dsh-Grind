# 参与开发

先看[首页的介绍](../README.md)，知道它是什么，再来这里。

## 开发状态

现在是 `0.3.10`。更早的包叫 `2.0.0-beta.N`，数字大，其实更旧。改动大的升中间的数（0.4.0），修毛病、加小功能升最后的数（0.3.10）。

- **诊断和路线**。从学习目标到自适应提问，再到带证据的白板和能自己改的课程路线，都在桌面版 DSH 上走通过。
- **课程**。摸底、排课、上课、小测、回看已经连起来，用假模型在隔离的 DSH 里从头走通过，也在日常用的 DSH 里请真的 DeepSeek 讲过几节。白板讲课原来是单独的插件 `dsh-whiteboard-lecture`，现在并在里面。

这个插件以前叫 `dsh-diagnostic-tutor`。npm 上的 `dsh-diagnostic-tutor@1.1.0` 是旧版 v1，和这里的代码不是一回事。

只换了包名和显示的名字。接口路径、存储的域和数据文件夹还叫 `diagnostic-tutor`，这样以前学过的课才接得上，不要改。两个名字的包不能同时装，先卸掉旧的。

## 本地开发安装

DSH 版本要求为 `>=0.3.0-rc.2`，以 [package.json](../package.json) 的 `engines.dsh` 为准。
本地构建需要 Node.js `^22.19.0 || >=24.0.0` 和 pnpm。

在仓库根目录安装依赖并构建插件。

```sh
pnpm install
pnpm build
```

在 DSH 的「插件」页用 `link:<本仓库路径>` 安装，把 `<本仓库路径>` 换成仓库根目录的绝对路径。
修改代码后，重新运行 `pnpm build`，再重启 DSH。

装过 `dsh-whiteboard-lecture` 的，先把它卸掉再装这个版本。两个插件用的是同一份讲课数据，不能同时装；卸掉以后，以前的课还在。

## 开发命令

| 命令 | 用途 |
| --- | --- |
| `pnpm typecheck` | 检查 TypeScript 类型 |
| `pnpm lint` | 用 oxlint 检查 `src`、`tests`、`tools` |
| `pnpm test` | 运行单元测试 |
| `pnpm test:node` | 只跑 Node 环境的测试（不含 jsdom 界面测试） |
| `pnpm test:jsdom` | 只跑 jsdom 环境的界面测试 |
| `pnpm build` | 构建宿主端和客户端，产物写入 `lib/` |
| `pnpm clean` | 清掉 `lib/`，不重新构建 |
| `pnpm test:properties` | 只跑 `tests/property/` 下的属性测试 |
| `pnpm verify` | 依次跑 typecheck、lint、test、版本一致性检查和公开文档检查 |
| `pnpm bench` | 构建后跑课程提示词、白板对账和提示词体积基准（`tools/bench/`） |
| `pnpm bench:tokens` | 只跑提示词字符/token 估算基准 |
| `pnpm bench:offers` | 只跑实验匹配缓存的冷/热基准 |
| `node tools/ci/check-release.mjs` | 检查版本号、徽章、安装包名、CHANGELOG 与 CI 的 pnpm 版本是否一致 |

`pnpm test` 会先构建；测试直接读 `src/`，不读 `lib/`。`lib/` 是仓库网址安装用的构建产物，改了源码要重新构建并一起提交；CI 会检查它和源码是否同步。

`pnpm bench` 每项取 5 轮中位数，并同时记录 CPU 时间（`tools/bench/*.json`）；结构计数（如一次课程上下文 `segments.entries=1`）比毫秒数更可靠，毫秒数会随机器负载变化。`tokens.mjs` 的 token 列是粗略估算（CJK 字符按 1、其他字符按 4 字符 1 个），用于比较同一提示词的不同版本，不是计费口径。发版步骤见 [CONTRIBUTING](../CONTRIBUTING.md#发版)。

属性测试默认轮数写在 `tests/property/` 各文件里；`PROPERTY_RUNS=1000 pnpm test:properties` 可以加大轮数。夜间工作流（`.github/workflows/nightly.yml`）用 1000 轮跑属性测试，并检查全量 `pnpm audit` 与 `pnpm peers check`。

### 端到端测试

两个脚本都从本机安装的 DSH 桌面版提取宿主，默认读取 `/Applications/DeepSeek Harness.app`。
浏览器检查需要 Google Chrome。以下命令都在仓库根目录运行。

#### M0 宿主接口

先运行 `pnpm build`，再在第一个终端启动隔离宿主和本地模拟模型。

```sh
sh tools/e2e/run-m0.sh
```

另开终端执行检查，完成后回到第一个终端按 Ctrl+C 停止宿主。

```sh
node tools/e2e/check-m0.mjs --from-log /tmp/dtutor-m0/host.log --mock http://127.0.0.1:18739 --root /tmp/dtutor-m0
```

#### M1 诊断与 M2 学习路线

用模拟模型依次测试三种学习者的诊断、大纲修复、白板编辑、导师重排和确认流程。第二条命令单独检查程序生成的骨架草稿。

```sh
sh tools/e2e/run-m1.sh --mock --persona all
DTUTOR_E2E_ROOT=/tmp/dtutor-fallback sh tools/e2e/run-m1.sh --mock --persona novice --blueprint-fallback
```

每次需要一个尚不存在的隔离目录，默认为 `/tmp/dtutor-m1`。
再次运行时可用 `DTUTOR_E2E_ROOT` 指定 `/tmp` 下的新目录，详见 [M1 与 M2 测试说明](../tools/e2e/README-m1.md)。

#### 主页、一门课和从 DSH 过来学

先启动隔离宿主，再在另一个终端走一遍。分成 `course`（主页、一门课、小抄）、`old`（以前的两种模式）、`dsh`（从回答和文件过来学）三段，不写就都走；各配一个宿主可以同时跑。
照着课本学是单独一段，换成 `node tools/e2e/book-walk.mjs`，课本是脚本自己编的。启动宿主时加上 `DTUTOR_MOCK_SEES=1`，模拟模型就能看图；想试别的文件，把路径用冒号隔开写进 `DTUTOR_E2E_PAPERS`。往年卷子那一段换成 `node tools/e2e/exam-walk.mjs`；扫描件和照片换成 `node tools/e2e/scan-walk.mjs`，图是用 Mac 现做的，所以只能在 Mac 上走；启动宿主和走的时候都加上 `DTUTOR_E2E_NO_EYES=1`，就当自己是 Windows 或 Linux。
脚本也核对导师每次实际拿到的是哪套工具和规则。

```sh
DTUTOR_E2E_ROOT=/tmp/dtutor-learn sh tools/e2e/run-m1.sh --mock
DTUTOR_E2E_ROOT=/tmp/dtutor-learn node tools/e2e/learn-walk.mjs
```

## 主页上的模型日期

主页上 DeepSeek 模型的发布日期写在 `src/client/study/releases.tsx` 的 `RELEASES` 里，出了新模型要手动加一行。

## 数据

插件在 DSH 的存储里用这几个域：

| 域 | 内容 |
| --- | --- |
| `dtutor` | 学习目标、知识点地图、问答记录、各版学习蓝图 |
| `wblecture` | 白板课的每一段、讲到哪一步、你的提问和回答 |
| `dtstudy` | 每个对话现在是哪种模式、上次什么时候学的 |
| `dtcourse` | 课程：摸底的回答、路线、每节的小测 |
| `dtdays` | 每天学了几步、答了几题 |
| `dtrecall` | 每道回顾题答到第几轮、下次哪天问 |

白板上贴过的照片，和「能不能去网上找图」的开关，放在 DSH 数据目录下的 `diagnostic-tutor` 文件夹里。你放进来的教材在这里面的 `books` 文件夹。

v2 与 v1 的数据不兼容，也不会迁移 v1 数据。
