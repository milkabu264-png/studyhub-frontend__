import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const { STUDYHUB_API_PROXY } = loadEnv(mode, process.cwd(), 'STUDYHUB_')
  return {
    plugins: [react()],
    server: { proxy: { '/api': STUDYHUB_API_PROXY || 'http://127.0.0.1:8080' } },
  }
})
