import React from 'react';
import { readFile } from 'node:fs/promises';
import { renderToStaticMarkup } from 'react-dom/server';
// Build-only import keeps the public HTML renderer independent of the app barrel.
import { LandingPage } from './src/components/ui/LandingPage';
import { defineConfig, transformWithEsbuild } from 'vite';
import { renderOgImage } from './scripts/render-og-image.mjs';
import { landingCss } from './scripts/landing-css';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), {
    name: 'public-landing-html',
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'og-image.png', source: await renderOgImage() });
    },
    // Vite does not interpret Pages' _redirects; keep dev/preview app paths
    // on the SPA entry, leaving the static homepage untouched.
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] === '/og-image.png') {
          res.setHeader('Content-Type', 'image/png');
          res.end(await renderOgImage());
          return;
        }
        if (req.url && /^\/app(?:\/|\?|$)/.test(req.url)) req.url = '/app.html' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url && /^\/app(?:\/|\?|$)/.test(req.url)) req.url = '/app.html' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
        next();
      });
    },
    async transformIndexHtml(html, context) {
      if (!context.filename.endsWith('/index.html')) return html;
      const source = await readFile(new URL('./src/styles.css', import.meta.url), 'utf8');
      const css = await transformWithEsbuild(landingCss(source), 'landing.css', { loader: 'css', minify: true });
      return html.replace('<!--landing-css-->', `<style>${css.code}</style>`)
        .replace('<!--landing-->', renderToStaticMarkup(React.createElement(LandingPage)));
    },
  }],
  build: { rollupOptions: { input: { app: 'app.html', marketing: 'index.html' } } },
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api': 'http://127.0.0.1:8787'
    }
  }
});
