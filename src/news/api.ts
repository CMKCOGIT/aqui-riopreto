import { rest, supabaseReady } from '../lib/supabase-rest';
import { FEED_COLUMNS, type CategoryStat, type FeedItem, type Post } from './types';

export { supabaseReady };

/** Termo de busca seguro para o PostgREST (aspas/parênteses/vírgulas quebram a sintaxe do filtro). */
const cleanTerm = (q: string) => q.replace(/["\\(),.:*%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

export async function fetchFeed(o: {
  limit: number;
  offset?: number;
  category?: string | null;
  q?: string | null;
  excludeId?: string | null;
  signal?: AbortSignal;
}) {
  const p = new URLSearchParams({
    select: FEED_COLUMNS,
    order: 'published_at.desc',
    limit: String(o.limit),
    offset: String(o.offset ?? 0),
  });
  if (o.category) p.set('category_slug', `eq.${o.category}`);
  if (o.excludeId) p.set('id', `neq.${o.excludeId}`);
  const term = o.q ? cleanTerm(o.q) : '';
  if (term) p.set('or', `(search.wfts(portuguese)."${term}",title.ilike."*${term}*",subtitle.ilike."*${term}*")`);
  return rest<FeedItem[]>(`post_feed?${p}`, { count: true, signal: o.signal });
}

export async function fetchCategories() {
  const { data } = await rest<CategoryStat[]>(
    'category_stats?select=id,name,slug,position,published_count&published_count=gt.0&order=position.asc,name.asc',
  );
  return data;
}

export async function fetchUrgent() {
  const { data } = await rest<Pick<FeedItem, 'slug' | 'title'>[]>(
    'post_feed?select=slug,title&urgent_now=is.true&order=published_at.desc&limit=1',
    { timeout: 5000 },
  );
  return data[0] ?? null;
}

export async function fetchPost(slug: string) {
  const p = new URLSearchParams({
    select: `${FEED_COLUMNS},cover_credit,author_name,updated_at,category_id`,
    slug: `eq.${slug}`,
    limit: '1',
  });
  const [{ data: feed }, { data: body }] = await Promise.all([
    rest<Post[]>(`post_feed?${p}`),
    rest<Pick<Post, 'body'>[]>(`posts?select=body&slug=eq.${encodeURIComponent(slug)}&limit=1`),
  ]);
  const post = feed[0];
  return post ? { ...post, body: body[0]?.body ?? [] } : null;
}
