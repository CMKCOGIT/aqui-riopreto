/**
 * GET /api/cron/instagram-refresh — renova o token do Instagram (vale 60 dias).
 * Roda toda segunda (vercel.json → crons). A Vercel envia "Authorization: Bearer $CRON_SECRET".
 * O token novo é salvo no Supabase (tabela integrations, só a chave secreta acessa).
 */
const env = (...names: string[]) => names.map((n) => process.env[n]?.trim()).find(Boolean) ?? '';
const auth = (key: string): Record<string, string> => (key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key });

export async function GET(request: Request): Promise<Response> {
  const secret = env('CRON_SECRET');
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'não autorizado' }, { status: 401 });
  }
  const base = env('VITE_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
  const key = env('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY');
  if (!base || !key) return Response.json({ error: 'Supabase (URL e chave secreta) não configurado' }, { status: 500 });

  const rows = (await fetch(`${base}/rest/v1/integrations?select=value&key=eq.instagram&limit=1`, { headers: auth(key) })
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => [])) as { value: { access_token?: string } }[];
  const current = rows[0]?.value?.access_token || env('IG_ACCESS_TOKEN');
  if (!current) return Response.json({ ok: false, reason: 'sem token: configure IG_ACCESS_TOKEN' });

  const res = await fetch(
    `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(current)}`,
    { signal: AbortSignal.timeout(8000) },
  );
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: { message?: string } };
  if (!res.ok || !data.access_token) {
    return Response.json({ ok: false, reason: data.error?.message ?? `instagram ${res.status}` }, { status: 502 });
  }

  const save = await fetch(`${base}/rest/v1/integrations?on_conflict=key`, {
    method: 'POST',
    headers: { ...auth(key), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      key: 'instagram',
      value: {
        access_token: data.access_token,
        expires_at: new Date(Date.now() + (data.expires_in ?? 5_184_000) * 1000).toISOString(),
        refreshed_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    }),
  });
  if (!save.ok) return Response.json({ ok: false, reason: `não salvou no Supabase (${save.status})` }, { status: 500 });
  return Response.json({ ok: true, expires_in_days: Math.round((data.expires_in ?? 0) / 86400) });
}
