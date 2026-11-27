import { configDefaults, defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  test: {
    globals: true,
    environment: 'happy-dom',
    // 排除 root 属主的旧依赖备份目录（无法删除，见 README 运维说明）
    exclude: [
      ...configDefaults.exclude,
      '**/node_modules.root-owned-backup/**'
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'dist/',
        '**/*.spec.js',
        '**/*.test.js'
      ]
    }
  }
})
