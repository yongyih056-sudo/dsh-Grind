import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // 全量套件在 CI/慢机器上会并行跑很多 jsdom 与文件扫描；默认 5 秒容易误报超时。
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
})
