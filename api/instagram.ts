/**
 * GET /api/instagram — seguidores e publicações do @aquieriopreto.
 *
 * Ordem de preferência:
 *   1) Instagram Graph API (gratuita) com o token salvo no Supabase (tabela integrations,
 *      renovado pelo cron) ou, na primeira vez, o da variável IG_ACCESS_TOKEN;
 *   2) número digitado no painel (Ajustes → tabela site_settings);
 *   3) número fixo do site (379 mil).
 * Cache de 6 h na Vercel: a API do Instagram é chamada no máximo 4x por dia.
 */
const FALLBACK = { followers: 379_000, posts: 18_000 };

const env = (...names: string[]) => names.map((n) => process.env[n]?.trim()).find(Boolean) ?? '';
const SUPABASE_URL = () => env('VITE_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
const PUBLIC_KEY = () =>
  env('VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SECRET_KEY = () => env('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY');
const auth = (key: string): Record<string, string> => (key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key });

async function supa<T>(path: string, key: string): Promise<T | null> {
  const base = SUPABASE_URL();
  if (!base || !key) return null;
  try {
    const res = await fetch(`${base}/rest/v1/${path}`, { headers: auth(key), signal: AbortSignal.timeout(3000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function storedToken() {
  const rows = await supa<{ value: { access_token?: string } }[]>('integrations?select=value&key=eq.instagram&limit=1', SECRET_KEY());
  return rows?.[0]?.value?.access_token || env('IG_ACCESS_TOKEN');
}

const json = (body: unknown, sMaxAge: number) =>
  Response.json(body, { headers: { 'Cache-Control': `public, max-age=600, s-maxage=${sMaxAge}, stale-while-revalidate=86400` } });

export async function GET(): Promise<Response> {
  const token = await storedToken();
  if (token) {
    try {
      const url = `https://graph.instagram.com/me?fields=username,followers_count,media_count&access_token=${encodeURIComponent(token)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      const data = (await res.json()) as { followers_count?: number; media_count?: number; username?: string };
      if (res.ok && typeof data.followers_count === 'number') {
        return json({ followers: data.followers_count, posts: data.media_count ?? null, source: 'instagram', username: data.username }, 21600);
      }
    } catch {
      /* cai para o número manual */
    }
  }
  const manual = await supa<{ value: { followers?: number; posts?: number } }[]>(
    'site_settings?select=value&key=eq.instagram_stats&limit=1',
    PUBLIC_KEY(),
  );
  const m = manual?.[0]?.value;
  if (m && typeof m.followers === 'number' && m.followers > 0) {
    return json({ followers: m.followers, posts: m.posts ?? null, source: 'manual' }, 3600);
  }
  return json({ ...FALLBACK, source: 'config' }, 3600);
}
