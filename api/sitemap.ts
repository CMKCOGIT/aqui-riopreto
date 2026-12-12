/**
 * /sitemap.xml  →  (rewrite no vercel.json)  →  GET /api/sitemap
 * Páginas fixas + todas as matérias publicadas. Cache de 10 min na Vercel.
 */
const PAGES = ['/', '/acontece/', '/sobre/', '/conteudo/', '/anuncie/', '/como-funciona/', '/sugestoes/'];

const env = (...names: string[]) => names.map((n) => process.env[n]?.trim()).find(Boolean) ?? '';
/** Endereço público: SITE_URL → domínio de produção da Vercel → padrão. */
const SITE = (
  env('SITE_URL') ||
  (env('VERCEL_PROJECT_PRODUCTION_URL') ? `https://${env('VERCEL_PROJECT_PRODUCTION_URL')}` : '') ||
  'https://www.aquieriopreto.com.br'
).replace(/\/+$/, '');
const auth = (key: string): Record<string, string> => (key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key });
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export async function GET(): Promise<Response> {
  const base = env('VITE_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
  const key = env('VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
  let posts: { slug: string; updated_at: string }[] = [];
  if (base && key) {
    try {
      const res = await fetch(`${base}/rest/v1/post_feed?select=slug,updated_at&order=published_at.desc&limit=5000`, {
        headers: auth(key),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) posts = await res.json();
    } catch {
      /* só as páginas fixas */
    }
  }
  const urls = [
    ...PAGES.map((p) => `<url><loc>${SITE}${p}</loc><changefreq>${p === '/' || p === '/acontece/' ? 'hourly' : 'monthly'}</changefreq></url>`),
    ...posts.map((p) => `<url><loc>${SITE}/acontece/${esc(p.slug)}/</loc><lastmod>${esc(p.updated_at)}</lastmod></url>`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600' },
  });
}
