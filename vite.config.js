import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { env } from 'node:process'

// GitHub Pages 預設使用 /wedding_seat/
// Cloudflare Pages 可透過環境變數 VITE_BASE_PATH 改成 /
export default defineConfig({
  plugins: [react()],
  base: env.VITE_BASE_PATH || '/wedding_seat/',
})