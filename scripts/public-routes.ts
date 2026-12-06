import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LandingPage } from '../src/components/ui/LandingPage';
import { GuidePage } from '../src/components/ui/GuidePage';
import { publicGuides } from '../src/content/public-guides';

// Register every indexable page here. Both HTML and sitemap use this registry.
// Build-only imports deliberately avoid bundling the private app's UI barrel.
type PublicRoute = {
  path: string;
  title: string;
  description: string;
  component: React.ComponentType;
};
export const publicOrigin = 'https://franco-dsh.pages.dev';
export const publicRoutes: PublicRoute[] = [{
  path: '/',
  title: 'franco — Make French part of your life',
  description: 'Learn French with franco: CEFR A1–C2 lessons, everyday practice, and practice-grade DELF and DALF exam-style practice. Create your free account.',
  component: LandingPage,
}, ...publicGuides.map(guide => ({
  path: guide.path,
  title: guide.title,
  description: guide.description,
  component: () => React.createElement(GuidePage, {
    guide,
    related: publicGuides.filter(other => other.path !== guide.path).map(other => ({ href: other.path, label: other.heading })),
  }),
}))];
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
export const routeFile = (path: string) => path === '/' ? 'index.html' : `${path.slice(1)}.html`;

export function validatePublicRoutes(routes: PublicRoute[]) {
  const keys: ('path' | 'title' | 'description')[] = ['path', 'title', 'description'];
  for (const key of keys) {
    const values = routes.map(route => route[key].trim().toLowerCase());
    if (values.some(value => !value) || new Set(values).size !== values.length) throw new Error(`Public routes require unique, nonempty ${key}`);
  }
  for (const route of routes) {
    if (route.path !== '/' && (!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(route.path) || /^\/(?:app|assets|404)(?:\/|$)/.test(route.path))) {
      throw new Error(`Unsupported public path: ${route.path}; reserve /app for the SPA`);
    }
  }
}

export function renderPublicRoute(route: PublicRoute, homeTemplate: string, css: string) {
  const body = renderToStaticMarkup(React.createElement(route.component));
  if (route.path === '/') return homeTemplate.replace('<!--landing-css-->', `<style>${css}</style>`).replace('<!--landing-->', body);
  const canonical = publicOrigin + route.path;
  const data = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', '@id': canonical, url: canonical, name: route.title, description: route.description }).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(route.title)}</title><meta name="description" content="${escapeHtml(route.description)}"><link rel="canonical" href="${canonical}"><script type="application/ld+json">${data}</script><style>${css}</style></head><body>${body}</body></html>`;
}

export function renderSitemap(routes: PublicRoute[]) {
  validatePublicRoutes(routes);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map(route => `  <url><loc>${publicOrigin}${route.path}</loc></url>`).join('\n')}\n</urlset>\n`;
}
