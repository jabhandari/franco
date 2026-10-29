import React from 'react';
import { readFile } from 'node:fs/promises';
import { renderToStaticMarkup } from 'react-dom/server';
// Build-only import keeps the public HTML renderer independent of the app barrel.
import { LandingPage } from './src/components/ui/LandingPage';
import { defineConfig, transformWithEsbuild } from 'vite';
import { landingCss } from './scripts/landing-css';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), {
    name: 'public-landing-html',
    configurePreviewServer(server) {
      // Preview only: Vite's HTML fallback maps a trailing-slash path to
      // welcome/index.html, which the build never emits, so /welcome/
      // would fall through to the app shell. Rewrite it to welcome.html
      // before the fallback runs; the query string is preserved.
      // Production routing is handled separately by public/_redirects.
      server.middlewares.use((req, _res, next) => {
        if (req.url) req.url = req.url.replace(/^\/welcome\/(?=\?|$)/, '/welcome.html');
        next();
      });
    },
    async transformIndexHtml(html, context) {
      if (!context.filename.endsWith('/welcome.html')) return html;
      const source = await readFile(new URL('./src/styles.css', import.meta.url), 'utf8');
      const css = await transformWithEsbuild(landingCss(source), 'landing.css', { loader: 'css', minify: true });
      return html.replace('<!--landing-css-->', `<style>${css.code}</style>`)
        .replace('<!--landing-->', renderToStaticMarkup(React.createElement(LandingPage)));
    },
  }],
  build: { rollupOptions: { input: { app: 'index.html', welcome: 'welcome.html' } } },
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api': 'http://127.0.0.1:8787'
    }
  }
});
