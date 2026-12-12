import { $, $$, gsap, reduceMotion, ScrollTrigger } from '../modules/gsap';
import { fetchCategories, fetchFeed, supabaseReady } from './api';
import { newsCard, newsMessage } from './cards';
import type { FeedItem } from './types';

type Layout = 'home' | 'list' | 'related';

const pickLead = (items: FeedItem[]) => items.find((i) => i.urgent_now) ?? items.find((i) => i.is_featured) ?? items[0];

const animateIn = (els: Element[]) => {
  if (reduceMotion || !els.length) return;
  gsap.fromTo(els, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, ease: 'expo.out', stagger: 0.06, clearProps: 'transform,opacity' });
};

const refresh = () => requestAnimationFrame(() => ScrollTrigger.refresh());

function render(root: HTMLElement, items: FeedItem[], layout: Layout, append = false) {
  let grid = $('.news__grid', root);
  if (!grid || !append) {
    grid = document.createElement('div');
    grid.className = `news__grid news__grid--${layout}`;
    root.replaceChildren(grid);
  }
  const ordered = [...items];
  if (!append && layout !== 'related' && ordered.length > 2) {
    const lead = pickLead(ordered)!;
    ordered.splice(ordered.indexOf(lead), 1);
    ordered.unshift(lead);
  }
  const cards = ordered.map((item, i) =>
    newsCard(item, { lead: !append && i === 0 && layout !== 'related' && items.length > 2, eager: !append && i < 2 && layout === 'home' }),
  );
  grid.append(...cards);
  root.setAttribute('aria-busy', 'false');
  animateIn(cards);
  refresh();
}

const showMessage = (root: HTMLElement, kind: Parameters<typeof newsMessage>[0], extra?: string) => {
  root.replaceChildren(newsMessage(kind, extra));
  root.setAttribute('aria-busy', 'false');
  refresh();
};

/** Chips de categoria: na home viram links para /acontece; na listagem, filtros. */
async function renderChips(box: HTMLElement, mode: 'link' | 'filter', active: string | null, onPick?: (slug: string | null) => void) {
  let cats;
  try {
    cats = await fetchCategories();
  } catch {
    return;
  }
  if (!cats.length) return;
  const make = (slug: string | null, label: string, count?: number) => {
    const el = document.createElement(mode === 'link' ? 'a' : 'button');
    el.className = 'nchip';
    el.textContent = label;
    if (count !== undefined) {
      const n = document.createElement('span');
      n.className = 'nchip__n';
      n.textContent = String(count);
      el.append(n);
    }
    if (el instanceof HTMLAnchorElement) el.href = slug ? `/acontece/?categoria=${slug}` : '/acontece/';
    else {
      el.type = 'button';
      el.setAttribute('aria-pressed', String(slug === active));
      el.addEventListener('click', () => {
        $$('.nchip', box).forEach((c) => c.setAttribute('aria-pressed', String(c === el)));
        onPick?.(slug);
      });
    }
    return el;
  };
  const total = cats.reduce((s, c) => s + c.published_count, 0);
  box.replaceChildren(
    ...(mode === 'filter' ? [make(null, 'Todas', total)] : []),
    ...cats.map((c) => make(c.slug, c.name, mode === 'filter' ? c.published_count : undefined)),
  );
  box.hidden = false;
  animateIn(Array.from(box.children));
}

/** Home: as últimas notícias logo abaixo do hero. */
async function initHome(root: HTMLElement) {
  if (!supabaseReady) return showMessage(root, 'soon');
  const limit = Number(root.dataset.newsLimit) || 7;
  const load = async () => {
    try {
      const { data } = await fetchFeed({ limit });
      if (!data.length) return showMessage(root, 'soon');
      render(root, data, 'home');
    } catch {
      showMessage(root, 'error');
    }
  };
  root.addEventListener('click', (e) => (e.target as Element).closest('[data-news-retry]') && void load());
  await load();
  const chips = $('[data-news-chips]');
  if (chips) void renderChips(chips, 'link', null);
}

/** /acontece/: busca, filtro por categoria (na URL) e "carregar mais". */
async function initList(root: HTMLElement) {
  const more = $<HTMLButtonElement>('[data-news-more]');
  const status = $('[data-feed-status]');
  const form = $<HTMLFormElement>('[data-feed-search]');
  const input = form?.querySelector<HTMLInputElement>('input[name="q"]');
  const clear = $<HTMLButtonElement>('[data-feed-clear]');
  const limit = Number(root.dataset.newsLimit) || 13;
  const params = new URLSearchParams(location.search);
  const state = { category: params.get('categoria'), q: params.get('q') ?? '', offset: 0, total: 0 };
  if (input) input.value = state.q;
  if (clear) clear.hidden = !state.q;
  if (!supabaseReady) {
    form?.closest('.feed__tools')?.setAttribute('hidden', '');
    return showMessage(root, 'soon');
  }

  let ctrl: AbortController | null = null;
  const syncUrl = () => {
    const p = new URLSearchParams();
    if (state.category) p.set('categoria', state.category);
    if (state.q) p.set('q', state.q);
    history.replaceState(null, '', `${location.pathname}${p.size ? `?${p}` : ''}`);
  };
  const say = (msg: string) => status && (status.textContent = msg);

  const load = async (append = false) => {
    ctrl?.abort();
    ctrl = new AbortController();
    if (!append) {
      state.offset = 0;
      root.setAttribute('aria-busy', 'true');
      root.classList.add('is-loading');
    }
    if (more) more.disabled = true;
    try {
      const { data, total } = await fetchFeed({ limit, offset: state.offset, category: state.category, q: state.q, signal: ctrl.signal });
      state.total = total ?? data.length;
      state.offset += data.length;
      if (!append && !data.length) showMessage(root, state.q ? 'search' : state.category ? 'empty' : 'soon', state.q);
      else render(root, data, 'list', append);
      if (more) more.hidden = state.offset >= state.total;
      say(
        state.q
          ? `${state.total} ${state.total === 1 ? 'resultado' : 'resultados'} para “${state.q}”`
          : state.total
            ? `Mostrando ${state.offset} de ${state.total} notícias`
            : '',
      );
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (!append) showMessage(root, 'error');
    } finally {
      root.classList.remove('is-loading');
      if (more) more.disabled = false;
    }
  };

  let typing: number | undefined;
  const setQuery = (q: string) => {
    if (q === state.q) return;
    state.q = q;
    if (clear) clear.hidden = !q;
    syncUrl();
    void load();
  };
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.clearTimeout(typing);
    setQuery(input?.value.trim() ?? '');
    input?.blur();
  });
  input?.addEventListener('input', () => {
    window.clearTimeout(typing);
    typing = window.setTimeout(() => setQuery(input.value.trim()), 450);
  });
  clear?.addEventListener('click', () => {
    if (input) input.value = '';
    setQuery('');
    input?.focus();
  });
  more?.addEventListener('click', () => void load(true));
  root.addEventListener('click', (e) => (e.target as Element).closest('[data-news-retry]') && void load());

  const chips = $('[data-news-chips]');
  if (chips)
    void renderChips(chips, 'filter', state.category, (slug) => {
      state.category = slug;
      syncUrl();
      void load();
    });
  await load();
}

/** Página da matéria: "Continue lendo" (mesma categoria primeiro, depois as mais recentes). */
export async function loadRelated(category: string | null, excludeId: string) {
  const root = $('[data-news-layout="related"]');
  const section = root?.closest<HTMLElement>('[data-related]');
  if (!root || !section || !supabaseReady) return;
  const limit = Number(root.dataset.newsLimit) || 4;
  try {
    let items: FeedItem[] = [];
    if (category) items = (await fetchFeed({ limit, category, excludeId })).data;
    if (items.length < limit) {
      const extra = (await fetchFeed({ limit: limit + items.length, excludeId })).data;
      const seen = new Set(items.map((i) => i.id));
      items = [...items, ...extra.filter((i) => !seen.has(i.id))].slice(0, limit);
    }
    if (!items.length) return;
    section.hidden = false;
    render(root, items, 'related');
  } catch {
    /* sem relacionadas: a seção continua oculta */
  }
}

export function initNews() {
  const root = $('[data-news]');
  if (!root || root.hasAttribute('data-news-defer')) return;
  const layout = root.dataset.newsLayout as Layout;
  if (layout === 'home') void initHome(root);
  else if (layout === 'list') void initList(root);
}
