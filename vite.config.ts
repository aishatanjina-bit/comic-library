import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
// The website is served from the root of its own domain. Without a Supabase project the build stays portable.
export default defineConfig(({ mode }) => { const env = loadEnv(mode, process.cwd(), ['VITE_', 'VERCEL']), web = !!(env.VITE_SUPABASE_URL || env.VERCEL); return { base: web ? '/' : './', define: { __WEB__: JSON.stringify(web) }, plugins: [react(), tailwind()], build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 2600 } } })
