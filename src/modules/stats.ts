import { $$ } from './gsap';
import { site } from '../config';

type Stats = { followers: number; posts: number | null; source: string };
const KEY = 'arp:ig';
const TTL = 30 * 60 * 1000;

const thousands = (n: number) => Math.floor(n / 1000);

function apply(s: Stats) {
  const f = thousands(s.followers);
  if (f < 1) return;
  $$('[data-followers]').forEach((el) => (el.textContent = String(f)));
  $$('[data-count-followers]').forEach((el) => {
    el.dataset.count = String(f);
    if (el.dataset.counted === '1') el.textContent = String(f);
  });
  if (s.posts && s.posts >= 1000) {
    const p = thousands(s.posts);
    $$('[data-posts]').forEach((el) => (el.textContent = String(p)));
    $$('[data-count-posts]').forEach((el) => {
      el.dataset.count = String(p);
      if (el.dataset.counted === '1') el.textContent = String(p);
    });
  }
}

/**
 * Seguidores ao vivo: /api/instagram (Instagram Graph API, cache de 6 h na Vercel).
 * Sem token configurado, fica o número do config (379 mil).
 */
export async function initStats(): Promise<void> {
  try {
    const cached = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { at: number; s: Stats } | null;
    if (cached && Date.now() - cached.at < TTL) return apply(cached.s);
  } catch {
    /* sem cache */
  }
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch('/api/instagram', { signal: ctrl.signal });
    if (!res.ok) return;
    const s = (await res.json()) as Stats;
    // sanidade: ignora respostas absurdas (ex.: conta errada no token)
    if (typeof s.followers !== 'number' || s.followers < site.stats.followers * 500) return;
    apply(s);
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), s }));
    } catch {
      /* ok */
    }
  } catch {
    /* mantém o número do config */
  } finally {
    window.clearTimeout(timer);
  }
}
