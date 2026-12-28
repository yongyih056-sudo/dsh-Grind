/**
 * Cross-platform build cleanup.
 *
 * Replaces the Unix-only `rm -rf lib` that broke `pnpm build` on Windows
 * (cmd.exe: "'rm' is not recognized"). Node's rmSync is recursive and
 * force-deletes, matching the original behavior on every platform.
 */
import { rmSync } from 'node:fs'

rmSync(new URL('../lib/', import.meta.url), { recursive: true, force: true })
