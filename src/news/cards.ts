import type { FeedItem } from './types';
import { articleUrl, readingLabel, relativeTime } from './format';
import { safeUrl } from '../lib/sanitize';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};

/** Card de notícia montado com DOM (nada de innerHTML com dado do banco). */
export function newsCard(item: FeedItem, opts: { lead?: boolean; headingLevel?: 'h3' | 'h4'; eager?: boolean } = {}) {
  const card = h('article', `ncard${opts.lead ? ' ncard--lead' : ''}${item.urgent_now ? ' is-urgent' : ''}`);
  const link = h('a', 'ncard__link');
  link.href = articleUrl(item.slug);

  const media = h('div', 'ncard__media');
  const cover = safeUrl(item.cover_url, false);
  if (cover) {
    const img = h('img');
    img.src = cover;
    img.alt = item.cover_alt ?? '';
    img.loading = opts.eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => media.classList.add('is-empty'), { once: true });
    media.append(img);
  } else {
    media.classList.add('is-empty');
  }
  const mark = h('span', 'ncard__mark');
  mark.setAttribute('aria-hidden', 'true');
  media.append(mark);

  const body = h('div', 'ncard__body');
  const meta = h('p', 'ncard__meta');
  if (item.urgent_now) {
    const tag = h('span', 'tag tag--urgent');
    tag.innerHTML = '<span class="live-dot" aria-hidden="true"></span>';
    tag.append('Agora');
    meta.append(tag);
  }
  if (item.category_name) meta.append(h('span', 'ncard__cat', item.category_name));
  const time = h('time', 'ncard__time', relativeTime(item.published_at));
  time.dateTime = item.published_at;
  meta.append(time);

  const title = h(opts.headingLevel ?? 'h3', 'ncard__title', item.title);
  body.append(meta, title);
  const sub = item.subtitle || item.excerpt;
  if (sub) body.append(h('p', 'ncard__sub', sub));
  const foot = h('p', 'ncard__foot');
  foot.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-clock" /></svg>';
  foot.append(readingLabel(item.reading_minutes));
  const go = h('span', 'ncard__go');
  go.setAttribute('aria-hidden', 'true');
  go.innerHTML = '<svg class="icon"><use href="#i-arrow-up-right" /></svg>';
  foot.append(go);
  body.append(foot);

  link.append(media, body);
  card.append(link);
  return card;
}

/** Estado vazio/erro sem inventar notícia. */
export function newsMessage(kind: 'empty' | 'soon' | 'error' | 'search', extra?: string) {
  const box = h('div', `news__msg news__msg--${kind}`);
  const img = h('img', 'news__msg-capy');
  img.src = '/brand/capivara-360.webp';
  img.alt = '';
  img.width = 360;
  img.height = 417;
  img.loading = 'lazy';
  const text = h('div', 'news__msg-text');
  const titles = {
    soon: 'As notícias do Aqui é Rio Preto chegam aqui em breve.',
    empty: 'Nada publicado nessa categoria ainda.',
    search: `Nenhuma notícia encontrada${extra ? ` para “${extra}”` : ''}.`,
    error: 'Não deu para carregar as notícias agora.',
  } as const;
  const leads = {
    soon: 'Enquanto isso, o que está acontecendo na cidade aparece primeiro no Instagram.',
    empty: 'Dá uma olhada nas outras categorias ou no Instagram.',
    search: 'Tente outra palavra ou veja todas as notícias.',
    error: 'Verifique a conexão e tente de novo em instantes.',
  } as const;
  text.append(h('p', 'news__msg-title', titles[kind]), h('p', 'news__msg-lead', leads[kind]));
  const actions = h('div', 'news__msg-actions');
  if (kind === 'error') {
    const retry = h('button', 'btn btn--sm btn--ink', 'Tentar de novo');
    retry.type = 'button';
    retry.dataset.newsRetry = '';
    actions.append(retry);
  } else {
    const ig = h('a', 'btn btn--sm btn--ink');
    ig.href = 'https://www.instagram.com/aquieriopreto/';
    ig.target = '_blank';
    ig.rel = 'noopener';
    ig.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-instagram" /></svg><span>Ver no Instagram</span>';
    actions.append(ig);
  }
  text.append(actions);
  box.append(img, text);
  return box;
}
