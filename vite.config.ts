import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: { include: ['exceljs'] },
  server: { fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.local/**', '**/.venv/**', '**/*.pem'] } },
})
