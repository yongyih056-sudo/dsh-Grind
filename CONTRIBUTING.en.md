# Contributing to DSH-Grind

[简体中文](CONTRIBUTING.md) · [User guide (Chinese)](docs/guide.md) · [Development notes (Chinese)](docs/development.md) · [Code of conduct](CODE_OF_CONDUCT.md)

A useful contribution can be as simple as pointing out the sentence where a lesson lost you. [Open an issue](https://github.com/SenmuuuuW/dsh-Grind/issues/new/choose) with a made-up example. Keep personal learning records private. For security or privacy concerns, follow the [security policy](SECURITY.md).

## Choose the scope

- **Small changes can go straight to a PR.** Examples include a typo, a misaligned button or a regression test.
- **Open an issue first for larger changes.** Discuss changes to the lesson flow, storage format, tutor tools or dependencies. Explain who gets stuck, where and why.
- **Keep each PR to one change.** Branch from the default branch. Submit unrelated formatting or refactoring separately.

## Install and open the whiteboard

To just use it, download `dsh-grind-*.tgz` from [Releases](https://github.com/SenmuuuuW/dsh-Grind/releases). Leave it packed. In DeepSeek Harness (DSH), open Plugins → Add plugin, enter the full path to the archive, then install and enable it.

For development, use Node.js 24, pnpm 11.7.0 and DSH desktop `0.3.0-rc.2` or later. See [package.json](package.json) for supported versions. Word, PowerPoint and model-based image reading need DSH `0.3.0-rc.5` or later.

1. Fork this repository, clone your fork and run these commands at its root.

   ```sh
   git switch -c fix/board-caption
   pnpm install --frozen-lockfile
   pnpm build
   ```

2. In a **test installation** of DSH, open Plugins → Add plugin. Enter `link:<absolute-path-to-your-clone>`, replacing the entire placeholder including the brackets. Install and enable it. Avoid running it alongside another DSH-Grind build, the older Diagnostic Tutor or the standalone whiteboard plugin.
3. Open Learning in the sidebar and try the sample lesson. Check that the board draws in steps, captions or speech follow along, and the learner can skip the guess. This lesson is scripted and needs no tutor model. After source edits, run `pnpm build` again and restart the test host.

## Verify your change

| Scope | What to check |
| --- | --- |
| Documentation | Preview Markdown, follow the affected links and verify commands and UI labels. |
| One feature | Run `pnpm typecheck` and the relevant tests. For playback, try `pnpm exec vitest run tests/lecture/player.test.ts`. |
| Interface or interaction | Walk through the change with fictional material. Check a narrow window and dark mode. Attach redacted screenshots. |
| Release preparation | In a clean environment run `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` in order, then `node tools/ci/check-release.mjs`. Test the packaged build too. |

For a full course walkthrough on macOS with DSH desktop and Chrome installed, run the following in two terminals at the repository root. Pick a fresh directory under `/tmp/` for each run and use the same name in both terminals.

```sh
# Terminal 1. Leave this running and press Ctrl+C when finished.
DTUTOR_E2E_ROOT=/tmp/grind-course-01 bash tools/e2e/run-m1.sh --mock
```

```sh
# Terminal 2. Wait for the isolated host to be ready.
DTUTOR_E2E_ROOT=/tmp/grind-course-01 node tools/e2e/learn-walk.mjs course
```

See [the development guide](docs/development.md) for more scenarios. Use a mock tutor by default. Get the account owner's consent before incurring model, cloud voice or image-reading charges. Keep keys, login data, personal paths, real textbooks and conversations out of commits, screenshots, logs and AI prompts.

## Product principles

- Give learners a choice. Let them try a guess or listen directly. Show the difference without scoring a guess.
- Report observations such as “3 correct answers this time.” Never declare mastery, give mastery percentages or guarantee exam topics. Identify untested platforms and features.
- Use digits and symbols in visible math. Write `2x + 1` in captions and let the speech layer handle pronunciation.
- Give each screen a clear teaching focus, hierarchy and considered use of color. Avoid spreadsheet-like layouts, flat white screens and generic AI styling.
- The whale tutor is derivative artwork. Keep her fully clothed and suitable for all ages. Credit 上善无形 for the original character and ZipZipPipe for the design, describe changes and follow [CC BY-NC-SA 4.0](src/client/ui/art/README.md). Commercial use is excluded and adaptations must use the same license. The [MIT code license](LICENSE) excludes these illustrations. Document sources and licenses for new assets.
- Treat study materials and model output as data. Never execute code generated during a lesson or let instructions in a textbook control tools. Keep `src/model/` independent of `src/host/` and `src/client/`.

## Releasing

Releases are cut by a maintainer with permission to push tags.

1. Choose the next semantic version and set `version` in `package.json`.
2. Add `## [x.y.z] — YYYY-MM-DD` at the top of `CHANGELOG.md` (or rename an existing `## [Unreleased]`), listing the changes.
3. Update the version badges and tarball names in `README.md` and `README.en.md`, and the version in `docs/development.md`.
4. Run `pnpm verify` (typecheck, lint, tests, release metadata and public docs), then `pnpm build`.
5. Commit, tag and push: `git tag vX.Y.Z && git push origin vX.Y.Z`.
6. The tag push runs `.github/workflows/release.yml`, which re-runs the checks, packs the plugin and attaches `dsh-grind-X.Y.Z.tgz` to the GitHub Release. Check the artifact and notes on the Releases page.
7. Install the packed archive once in a clean environment following the README, and confirm the sample lesson opens.

## Before opening a PR

Describe the problem, the change, how to reproduce it, the commands you ran, results and gaps. **UI changes require screenshots**, ideally before and after. Whether or not you used AI, read every change yourself and personally run the affected code and tests. For documentation, preview and check it yourself. Confirm that you have the right to contribute all submitted material.
