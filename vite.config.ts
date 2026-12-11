import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { pwaPlugin } from './build/pwaPlugin.ts'

// 通常ビルド：npm run build（Cloudflare公開用。ホーム画面に追加・オフライン対応つき）
// 1ファイル試用版：SINGLE=1 npm run build（動作確認用のプレビューページ）
const single = process.env.SINGLE === '1'

// 版の表示名（src/core/constants.ts の APP_VERSION）と、ビルドごとの印
const version = /APP_VERSION = '([^']+)'/.exec(readFileSync('src/core/constants.ts', 'utf8'))?.[1] ?? '?'
const buildId = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)

export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  plugins: [react(), ...(single ? [viteSingleFile()] : [pwaPlugin({ buildId, version })])],
  build: { outDir: single ? 'dist-single' : 'dist' },
})
