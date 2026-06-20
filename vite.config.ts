import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // Proxy /api/* to the local Express dev server (port 3000)
    // Run `node server.cjs` in one terminal, `npm run dev` in another
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  optimizeDeps: {
    // Pre-bundle pdfjs-dist so Vite handles the ESM worker URL correctly
    include: ['pdfjs-dist'],
    // Exclude server-only deps that shouldn't go into the browser bundle
    exclude: ['mammoth', 'pdf-parse'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Split pdfjs into its own chunk (it's ~3MB)
          pdfjs: ['pdfjs-dist'],
        },
      },
    },
  },
})
