/**
 * /robots.txt  →  (rewrite no vercel.json)  →  GET /api/robots
 * Aponta o sitemap para o domínio em que o site está publicado.
 */
const env = (...names: string[]) => names.map((n) => process.env[n]?.trim()).find(Boolean) ?? '';
const SITE = (
  env('SITE_URL') ||
  (env('VERCEL_PROJECT_PRODUCTION_URL') ? `https://${env('VERCEL_PROJECT_PRODUCTION_URL')}` : '') ||
  'https://www.aquieriopreto.com.br'
).replace(/\/+$/, '');

export function GET(): Response {
  const body = ['User-agent: *', 'Allow: /', 'Disallow: /painel/', 'Disallow: /api/', '', `Sitemap: ${SITE}/sitemap.xml`, ''].join('\n');
  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, s-maxage=3600' },
  });
}
