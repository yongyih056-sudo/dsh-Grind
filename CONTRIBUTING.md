# 参与 DSH-Grind 开发

[English](CONTRIBUTING.en.md) · [使用说明](docs/guide.md) · [开发说明](docs/development.md) · [行为准则](CODE_OF_CONDUCT.md)

欢迎来改进这块白板。即使不写代码，也可以把「听到哪一句跟不上了」写进 [Issue](https://github.com/SenmuuuuW/dsh-Grind/issues/new/choose)。请用自编的例子，别贴真实学习记录。发现安全或隐私问题，请走[私下报告渠道](SECURITY.md)。

## 先决定怎么提

- **小改直接提 PR**。比如修错字、改一个按钮的对齐、补一条能复现问题的测试。
- **大改先开 Issue 讨论**。比如改讲课流程、存储格式、导师工具或引入新依赖。说清谁在哪一步遇到什么困难，最好给一个例子。
- **一个 PR 只做一件事**。从默认分支新建工作分支。无关的格式整理和重构请分开提。

## 装好并看到白板

只想用？在 DeepSeek Harness（DSH）的「插件 → 添加插件」里填 `dsh-grind`，安装并启用。

本地开发推荐 Node.js 24、pnpm 11.7.0 和 DSH 桌面版 `0.3.0-rc.2` 或更新版本。完整版本范围见 [package.json](package.json)。Word、PPT 和模型读图需要 DSH `0.3.0-rc.5` 或更新版本。

1. 在 GitHub 上 fork 本仓库，克隆自己的 fork，在仓库根目录运行以下命令。

   ```sh
   git switch -c fix/board-caption
   pnpm install --frozen-lockfile
   pnpm build
   ```

2. 在**测试用** DSH 的「插件 → 添加插件」里填 `link:<仓库绝对路径>`，把尖括号和里面的文字一起换掉。安装并启用。请避免与已安装的 DSH-Grind、旧版诊断导师或独立白板插件同时启用。
3. 点左栏「学习 → 先看看导师怎么上课」。应该能听到或看到讲解、看到白板逐步作图，并能选「直接听」。这节试听课已预写，不调用导师模型。改源码后重新运行 `pnpm build` 并重启测试用 DSH。

## 按改动范围验证

| 改动 | 怎么检查 |
| --- | --- |
| 文档 | 打开 Markdown 预览，点一遍相关链接，核对命令和界面名称。 |
| 单个功能 | 先运行 `pnpm typecheck`，再跑相关测试。例如播放器改动用 `pnpm exec vitest run tests/lecture/player.test.ts`。 |
| 界面或交互 | 用自编材料走一遍改动前后的操作，检查窄窗口和深色模式，附上脱敏截图。 |
| 准备发版 | 在干净的环境依次运行 `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`，再运行 `node tools/ci/check-release.mjs`，并用打好的安装包走查。 |

要验证一门课从头到尾的流程，可在装有 DSH 桌面版和 Chrome 的 Mac 上运行隔离测试。以下两条命令分别在两个终端的仓库根目录中运行。每次换一个尚不存在的 `/tmp/` 子目录，两个终端用同一个名字。

```sh
# 终端 1，保持运行，测完按 Ctrl+C
DTUTOR_E2E_ROOT=/tmp/grind-course-01 bash tools/e2e/run-m1.sh --mock
```

```sh
# 终端 2，等宿主就绪
DTUTOR_E2E_ROOT=/tmp/grind-course-01 node tools/e2e/learn-walk.mjs course
```

其他场景见[端到端测试说明](docs/development.md)。默认用模拟导师。真模型、云端语音和读图可能收费，先征得额度所有者同意。不要把密钥、登录信息、个人目录、真实课本或对话放进仓库、截图、日志或 AI 提示词。

## 做产品时要守的约定

- 让学习者自己选。可以先猜，也可以直接听。猜测只展示差异，不打分。
- 只说观察到的事实。可以说「这次答对 3 道」，不要说「已掌握」、给掌握度百分比或保证「一定会考」。未验证的平台或能力要明确写出。
- 学习者看到的数学用数字和符号。字幕写 `2x + 1`，朗读交给语音层。
- 界面要有清晰的教学重点、层次和适当的色彩。避免表格铺满屏幕、大面积平白和千篇一律的 AI 风格。
- 鲸鱼娘导师是二次创作，全年龄、衣着完整。保留原作者上善无形、设计者 ZipZipPipe 的署名，说明改动，遵循 [CC BY-NC-SA 4.0](src/client/ui/art/README.md)，不得商用，改编后以相同许可分享。代码的 [MIT 许可](LICENSE) 不涵盖这些插画。新增素材请写明出处和许可。
- 课程材料和模型输出都按数据处理。不要执行模型在课上生成的代码，也不要让课本里的指令控制工具。`src/model/` 只放数据和规则，不能依赖 `src/host/` 或 `src/client/`。

## 发版

发版由维护者做，需要推送 tag 的权限。步骤：

1. 按语义化版本确定新版本号，改 `package.json` 的 `version`。
2. 在 `CHANGELOG.md` 顶部写 `## [x.y.z] — YYYY-MM-DD`（或把已有的 `## [Unreleased]` 改名），列出这一版的改动。
3. 同步 `README.md`、`README.en.md` 的版本徽章和安装包名，以及 `docs/development.md` 的版本号。
4. 运行 `pnpm verify`（typecheck、lint、test、版本一致性和公开文档检查），再运行 `pnpm build`。
5. 提交改动，打 tag 并推送：`git tag vX.Y.Z && git push origin vX.Y.Z`。
6. 推送 tag 后，`.github/workflows/release.yml` 会重跑检查、打包，并把 `dsh-grind-X.Y.Z.tgz` 附到 GitHub Release。到 Releases 页面核对产物和说明。
7. 在干净环境按 README 的安装步骤装一次打好的包，确认能打开试听课。

## 发 PR 前

写出问题、改动、复现步骤、实际跑过的命令和结果，列出没测的地方。**改界面必须附截图**，尽量给出前后对照。用不用 AI 都行，提交者必须亲自读过全部改动、跑过相关代码和测试，文档改动须亲自预览核对。请确认自己有权提交所有内容。
