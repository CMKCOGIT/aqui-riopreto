/**
 * /acontece/:slug  →  (rewrite no vercel.json)  →  GET /api/materia?slug=:slug
 *
 * Devolve o template da matéria já com título, descrição, imagem (Open Graph) e JSON-LD
 * preenchidos no servidor: é isso que o WhatsApp, Facebook e o Google leem ao compartilhar.
 * O texto da matéria vai junto em <script id="post-data"> e o navegador só desenha.
 * Fica 60 s no cache da Vercel (edição aparece em até 1 min).
 */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const env = (...names: string[]) => names.map((n) => process.env[n]?.trim()).find(Boolean) ?? '';
/** Endereço público: SITE_URL → domínio de produção da Vercel → padrão. */
const SITE = (
  env('SITE_URL') ||
  (env('VERCEL_PROJECT_PRODUCTION_URL') ? `https://${env('VERCEL_PROJECT_PRODUCTION_URL')}` : '') ||
  'https://www.aquieriopreto.com.br'
).replace(/\/+$/, '');
const auth = (key: string): Record<string, string> => (key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key });

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** JSON seguro dentro de <script>: nada de "</script>" nem "<!--". */
const safeJson = (v: unknown) =>
  JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);

type Row = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  excerpt: string | null;
  cover_url: string | null;
  cover_alt: string | null;
  cover_credit: string | null;
  published_at: string;
  updated_at: string;
  is_featured: boolean;
  is_urgent: boolean;
  urgent_until: string | null;
  reading_minutes: number;
  author_name: string | null;
  category_id: number | null;
  body: unknown[];
  categories: { name: string; slug: string } | null;
};

async function fetchPost(slug: string) {
  const base = env('VITE_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
  const key = env('VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
  if (!base || !key) return { configured: false as const };
  const select =
    'id,slug,title,subtitle,excerpt,cover_url,cover_alt,cover_credit,published_at,updated_at,is_featured,is_urgent,urgent_until,reading_minutes,author_name,category_id,body,categories(name,slug)';
  const res = await fetch(`${base}/rest/v1/posts?select=${select}&slug=eq.${slug}&limit=1`, {
    headers: auth(key),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`supabase ${res.status}`);
  const row = ((await res.json()) as Row[])[0];
  if (!row) return { configured: true as const, post: null };
  const { categories, is_urgent, urgent_until, ...rest } = row;
  const post = {
    ...rest,
    urgent_now: is_urgent && (!urgent_until || new Date(urgent_until) > new Date()),
    category_slug: categories?.slug ?? null,
    category_name: categories?.name ?? null,
  };
  return { configured: true as const, post };
}

/** Troca o atributo content/href da tag que tem o marcador indicado. */
const setAttr = (html: string, marker: string, attr: 'content' | 'href', value: string) =>
  html.replace(new RegExp(`<(meta|link)\\b[^>]*${marker}[^>]*>`), (tag) =>
    tag.replace(new RegExp(`${attr}="[^"]*"`), `${attr}="${esc(value)}"`),
  );
const slot = (html: string, name: string, value: string) =>
  html.replace(new RegExp(`<!--ssr:${name}-->[\\s\\S]*?<!--/ssr:${name}-->`), `<!--ssr:${name}-->${value}<!--/ssr:${name}-->`);

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') ?? '').toLowerCase();
  const fallback = () => Response.redirect(new URL(`/acontece/materia.html?slug=${encodeURIComponent(slug)}`, url.origin), 307);

  // template estático (mesmo deploy). Repassa cookies/bypass para funcionar em previews protegidos.
  const headers: Record<string, string> = {};
  const cookie = request.headers.get('cookie');
  if (cookie) headers.cookie = cookie;
  const bypass = env('VERCEL_AUTOMATION_BYPASS_SECRET');
  if (bypass) headers['x-vercel-protection-bypass'] = bypass;
  let html: string;
  try {
    const t = await fetch(new URL('/acontece/materia.html', url.origin), { headers, signal: AbortSignal.timeout(4000) });
    if (!t.ok) return fallback();
    html = await t.text();
  } catch {
    return fallback();
  }

  let result: Awaited<ReturnType<typeof fetchPost>>;
  try {
    result = SLUG.test(slug) ? await fetchPost(slug) : { configured: true, post: null };
  } catch {
    return fallback();
  }

  const respond = (body: string, status: number, sMaxAge: number) =>
    new Response(body, {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=300`,
      },
    });

  if (!result.configured) return respond(html, 200, 60);
  const post = result.post;
  if (!post) {
    html = html.replace(/<meta name="robots" content="[^"]*"/, '<meta name="robots" content="noindex"');
    return respond(slot(html, 'title', 'Matéria não encontrada'), 404, 30);
  }

  const pageUrl = `${SITE}/acontece/${post.slug}/`;
  const title = `${post.title} — Aqui é Rio Preto`;
  const desc = (post.subtitle || post.excerpt || 'Notícias de São José do Rio Preto pelo Aqui é Rio Preto.').slice(0, 300);
  const image = post.cover_url && /^https?:\/\//.test(post.cover_url) ? post.cover_url : `${SITE}/og.jpg`;

  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  html = html.replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(desc)}"`);
  html = setAttr(html, 'data-canonical', 'href', pageUrl);
  html = setAttr(html, 'data-og="title"', 'content', post.title);
  html = setAttr(html, 'data-og="description"', 'content', desc);
  html = setAttr(html, 'data-og="url"', 'content', pageUrl);
  html = setAttr(html, 'data-og="image"', 'content', image);
  html = setAttr(html, 'data-og="image:alt"', 'content', post.cover_alt || post.title);

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: post.title.slice(0, 110),
    description: desc,
    image: [image],
    datePublished: post.published_at,
    dateModified: post.updated_at,
    mainEntityOfPage: pageUrl,
    articleSection: post.category_name ?? undefined,
    author: { '@type': 'Organization', name: post.author_name || 'Redação Aqui é Rio Preto', url: SITE },
    publisher: { '@type': 'NewsMediaOrganization', name: 'Aqui é Rio Preto', logo: { '@type': 'ImageObject', url: `${SITE}/brand/logo-512.png` } },
  };
  const head = [
    `<meta property="article:published_time" content="${esc(post.published_at)}" />`,
    `<meta property="article:modified_time" content="${esc(post.updated_at)}" />`,
    post.category_name ? `<meta property="article:section" content="${esc(post.category_name)}" />` : '',
    `<script type="application/ld+json">${safeJson(ld)}</script>`,
  ].join('');
  html = slot(html, 'head', head);
  html = slot(html, 'title', esc(post.title));
  html = slot(html, 'subtitle', esc(post.subtitle ?? ''));
  html = slot(html, 'data', safeJson(post));
  return respond(html, 200, 60);
}
