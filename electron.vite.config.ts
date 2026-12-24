import { resolve } from 'node:path'
import { loadEnv } from 'vite'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '')
const familyUrl = env.VRAL_SUPABASE_URL || process.env.VRAL_SUPABASE_URL || 'https://gradbvpxnsgsnzvzxfqh.supabase.co'
const familyPublishableKey = env.VRAL_SUPABASE_PUBLISHABLE_KEY || process.env.VRAL_SUPABASE_PUBLISHABLE_KEY || env.VRAL_SUPABASE_ANON_KEY || process.env.VRAL_SUPABASE_ANON_KEY || ''

export default defineConfig({
  main: {
    define: {
      'process.env.VRAL_SUPABASE_URL': JSON.stringify(familyUrl),
      'process.env.VRAL_SUPABASE_ANON_KEY': JSON.stringify(familyPublishableKey)
    },
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    },
    build: {
      rollupOptions: {
        output: {
          format: 'cjs',
          entryFileNames: '[name].cjs'
        }
      }
    }
  },
  renderer: {
    base: './',
    resolve: {
      alias: {
        '@': resolve('src/renderer/src'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react()]
  }
})
