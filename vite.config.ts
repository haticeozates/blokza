import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react()
  ],
  test: {
    environment: 'jsdom',
    globals: true
  },
  build: {
    // firebase-firestore (511.75 kB raw) is strictly lazy-loaded (0 B on guest initial load).
    chunkSizeWarningLimit: 550,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/@firebase/firestore/') || id.includes('/node_modules/firebase/firestore')) {
            return 'firebase-firestore'
          }
          if (id.includes('/node_modules/@firebase/auth/') || id.includes('/node_modules/firebase/auth')) {
            return 'firebase-auth'
          }
          if (id.includes('/node_modules/@firebase/') || id.includes('/node_modules/firebase/')) {
            return 'firebase-core'
          }
          if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/')) {
            return 'react-vendor'
          }
        }
      }
    }
  }
})
