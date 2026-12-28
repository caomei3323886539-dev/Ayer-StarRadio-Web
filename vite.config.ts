import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base 使用相对路径，便于部署到 GitHub Pages 子路径
export default defineConfig({
  base: './',
  plugins: [vue()],
  server: { host: true, port: 5173 },
})
