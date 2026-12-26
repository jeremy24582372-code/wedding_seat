import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { env } from 'node:process'
import { offlineServiceWorkerPlugin } from './vite/offlineSwPlugin.js'

// GitHub Pages 預設使用 /wedding_seat/
// Cloudflare Pages 可透過環境變數 VITE_BASE_PATH 改成 /
const basePath = env.VITE_BASE_PATH || (env.CF_PAGES ? '/' : '/wedding_seat/')

export default defineConfig({
  plugins: [react(), offlineServiceWorkerPlugin()],
  base: basePath,
})
