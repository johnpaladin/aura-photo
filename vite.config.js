import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages 會把站台掛在 https://<user>.github.io/<repo>/ 底下，
// 所以 build 時的 base 必須是 '/<repo>/'，否則部署後會是一片空白。
// 若 repo 不叫 aura-photo，改這裡（或用環境變數 VITE_BASE 覆寫）。
const REPO_NAME = 'aura-photo'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? process.env.VITE_BASE || `/${REPO_NAME}/` : '/',
  plugins: [react(), tailwindcss()],
  server: {
    // 手機實機測試用：同網段可直接連進來
    host: true,
  },
  build: {
    // MediaPipe 的 wasm 膠水碼本來就偏大，關掉沒意義的警告
    chunkSizeWarningLimit: 1200,
  },
}))
