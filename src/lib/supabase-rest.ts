/**
 * Cliente mínimo (sem dependências) para a API REST do Supabase, usado nas páginas públicas.
 * Só lê dados públicos: o RLS do banco garante que rascunhos e agendadas nunca saem daqui.
 */
export const SUPABASE_URL = __SUPABASE_URL__;
export const SUPABASE_KEY = __SUPABASE_KEY__;
export const supabaseReady = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Chaves novas (sb_publishable_…) vão só no apikey; as antigas (JWT) também no Authorization. */
export const authHeaders = (key: string): Record<string, string> =>
  key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };

export class RestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function rest<T>(
  path: string,
  opts: { signal?: AbortSignal; count?: boolean; timeout?: number } = {},
): Promise<{ data: T; total: number | null }> {
  if (!supabaseReady) throw new RestError('Supabase não configurado', 0);
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), opts.timeout ?? 8000);
  opts.signal?.addEventListener('abort', () => ctrl.abort());
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { ...authHeaders(SUPABASE_KEY), Accept: 'application/json', ...(opts.count ? { Prefer: 'count=exact' } : {}) },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new RestError(`HTTP ${res.status}`, res.status);
    const total = Number(res.headers.get('content-range')?.split('/')[1]);
    return { data: (await res.json()) as T, total: Number.isFinite(total) ? total : null };
  } finally {
    window.clearTimeout(timer);
  }
}

/** Valor seguro para filtros PostgREST (aspas e vírgulas quebram a sintaxe). */
export const pgValue = (v: string) => encodeURIComponent(v.replace(/[(),"]/g, ' ').trim());
