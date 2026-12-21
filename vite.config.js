import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Absolute site URL for Open Graph tags. Vercel provides the production domain.
const site =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'site-url',
      transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', site),
    },
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 20 },
            { name: 'r3f', test: /node_modules[\\/](@react-three|three-stdlib|camera-controls|maath|troika|zustand|its-fine|suspend-react|@monogrid|three-mesh-bvh)/, priority: 10 },
          ],
        },
      },
    },
  },
})
