import { readFile } from 'node:fs/promises';
import { publicRoutes, renderLlmsTxt, renderPublicRoute, renderSitemap, routeFile, validatePublicRoutes } from './scripts/public-routes';
import { defineConfig, transformWithEsbuild } from 'vite';
import { renderOgImage } from './scripts/render-og-image.mjs';
import { grammarCss, guideCss, landingCss } from './scripts/landing-css';
import react from '@vitejs/plugin-react';

validatePublicRoutes(publicRoutes);
async function publicHtml(path: string) {
  const route = publicRoutes.find(route => route.path === path);
  if (!route) throw new Error(`Unregistered public route: ${path}`);
  const source = await readFile(new URL('./src/styles.css', import.meta.url), 'utf8');
  // Each public page family inlines only its own subset of the shared stylesheet,
  // so crawlers and AI fetchers reach the article text within the first few KB.
  const subset = path === '/' ? landingCss : path === '/grammar' || path.startsWith('/grammar/') ? grammarCss : guideCss;
  const css = await transformWithEsbuild(subset(source), 'public.css', { loader: 'css', minify: true });
  return renderPublicRoute(route, await readFile(new URL('./index.html', import.meta.url), 'utf8'), css.code);
}

export default defineConfig({
  appType: 'mpa',
  plugins: [react(), {
    name: 'public-route-html',
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap(publicRoutes) });
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: renderLlmsTxt(publicRoutes) });
      for (const route of publicRoutes.filter(route => route.path !== '/')) {
        this.emitFile({ type: 'asset', fileName: routeFile(route.path), source: await publicHtml(route.path) });
      }
      this.emitFile({ type: 'asset', fileName: 'og-image.png', source: await renderOgImage() });
    },
    // Vite does not interpret Pages' _redirects; keep dev/preview app paths
    // on the SPA entry, leaving the static homepage untouched.
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0];
        if (path === '/sitemap.xml') {
          res.setHeader('Content-Type', 'application/xml');
          res.end(renderSitemap(publicRoutes));
          return;
        }
        if (path === '/llms.txt') {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(renderLlmsTxt(publicRoutes));
          return;
        }
        if (path && path !== '/' && publicRoutes.some(route => route.path === path)) {
          res.setHeader('Content-Type', 'text/html');
          res.end(await publicHtml(path));
          return;
        }
        if (path === '/og-image.png') {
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
      return publicHtml('/');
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
