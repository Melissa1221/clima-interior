import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// En desarrollo, /api/reflexion corre el mismo proxy que la función de Vercel (la clave sale de GROQ_API_KEY)
const proxyIA = () => ({
  name: 'proxy-ia',
  configureServer(server) {
    server.middlewares.use('/api/reflexion', async (req, res) => {
      const { responder } = await import('./server/reflexion.mjs')
      let crudo = ''
      for await (const parte of req) crudo += parte
      const cuerpo = (() => { try { return JSON.parse(crudo) } catch { return null } })()
      const env = { ...loadEnv(server.config.mode, process.cwd(), ''), ...process.env }
      const r = await responder({ metodo: req.method, cuerpo, ip: req.socket.remoteAddress, origen: req.headers.origin, host: req.headers.host }, env)
      res.statusCode = r.estado
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(r.cuerpo))
    })
  },
})

// PWA instalable y con caché offline (RF-19, RF-20, RNF-20)
export default defineConfig({
  plugins: [
    react(),
    proxyIA(),
    VitePWA({
      registerType: 'autoUpdate',
      // el registro del service worker no bloquea el primer pintado
      injectRegister: 'script-defer',
      includeAssets: ['icono.svg', 'demo/*.json'],
      manifest: {
        name: 'Clima Interior',
        short_name: 'Clima Interior',
        description: 'Cuenta cómo fue tu día y míralo convertido en un clima.',
        lang: 'es-PE',
        theme_color: '#2f4466',
        background_color: '#f4f1ea',
        display: 'standalone',
        icons: [{ src: 'icono.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,json,woff2}'] },
    }),
  ],
  // las pruebas unitarias viven en pruebas/; las e2e (Playwright) en e2e/
  test: { include: ['pruebas/**/*.test.js'] },
})
