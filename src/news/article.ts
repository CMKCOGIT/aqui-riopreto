import { $, gsap, reduceMotion, ScrollTrigger } from '../modules/gsap';
import { site } from '../config';
import { fetchPost, supabaseReady } from './api';
import { articleUrl, fullDate, readingLabel } from './format';
import { renderBlocks } from './render';
import { loadRelated } from './feed';
import { safeUrl } from '../lib/sanitize';
import type { Post } from './types';

export const slugFromLocation = () => {
  const q = new URLSearchParams(location.search).get('slug');
  if (q) return q;
  const m = location.pathname.match(/^\/acontece\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
  return m && m[1] !== 'materia' ? m[1]! : null;
};

const setMeta = (sel: string, attr: string, value: string) => {
  const m = document.querySelector<HTMLMetaElement | HTMLLinkElement>(sel);
  if (m) m.setAttribute(attr, value);
};

function applyMeta(post: Post) {
  const url = `${location.origin}${articleUrl(post.slug)}`;
  const desc = post.subtitle || post.excerpt || site.description;
  document.title = `${post.title} — Aqui é Rio Preto`;
  setMeta('meta[name="description"]', 'content', desc);
  setMeta('[data-canonical]', 'href', url);
  setMeta('[data-og="title"]', 'content', post.title);
  setMeta('[data-og="description"]', 'content', desc);
  setMeta('[data-og="url"]', 'content', url);
  const cover = safeUrl(post.cover_url, false);
  if (cover) setMeta('[data-og="image"]', 'content', cover);
  // URL bonita mesmo quando caiu no template direto (?slug=)
  if (location.pathname.endsWith('materia.html')) history.replaceState(null, '', articleUrl(post.slug) + location.hash);
}

function initShare(post: Post) {
  const box = $('[data-share]');
  if (!box) return;
  const url = `${location.origin}${articleUrl(post.slug)}`;
  const text = `${post.title} — Aqui é Rio Preto`;
  $<HTMLAnchorElement>('[data-share-wa]', box)!.href = `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
  $<HTMLAnchorElement>('[data-share-fb]', box)!.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  $<HTMLAnchorElement>('[data-share-x]', box)!.href = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  const copy = $<HTMLButtonElement>('[data-share-copy]', box)!;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      copy.classList.add('is-done');
      copy.setAttribute('aria-label', 'Link copiado!');
      window.setTimeout(() => {
        copy.classList.remove('is-done');
        copy.setAttribute('aria-label', 'Copiar link');
      }, 2200);
    } catch {
      window.prompt('Copie o link:', url);
    }
  });
  const native = $<HTMLButtonElement>('[data-share-native]', box);
  if (native && 'share' in navigator) {
    native.hidden = false;
    native.addEventListener('click', () => void navigator.share({ title: post.title, text, url }).catch(() => {}));
  }
  box.hidden = false;
}

function showState(kind: 'missing' | 'error' | 'soon') {
  const state = $('[data-article-state]');
  const body = $('[data-article-body]');
  const title = $('[data-article-title]');
  body?.replaceChildren();
  if (title)
    title.textContent = kind === 'missing' ? 'Matéria não encontrada' : kind === 'soon' ? 'Notícias em breve' : 'Não deu para carregar a matéria';
  if (!state) return;
  state.hidden = false;
  state.innerHTML = '';
  const p = document.createElement('p');
  p.textContent =
    kind === 'missing'
      ? 'Ela pode ter sido removida ou o endereço está errado. Veja as notícias mais recentes:'
      : kind === 'soon'
        ? 'As notícias do Aqui é Rio Preto vão aparecer aqui em breve.'
        : 'Verifique a conexão e tente de novo em instantes.';
  const a = document.createElement('a');
  a.className = 'btn btn--ink';
  a.href = '/acontece/';
  a.innerHTML = '<span>Ver todas as notícias</span><svg class="icon btn__arrow" aria-hidden="true"><use href="#i-arrow" /></svg>';
  state.append(p, a);
  if (kind === 'missing') {
    const robots = document.querySelector('meta[name="robots"]');
    robots?.setAttribute('content', 'noindex');
  }
}

function render(post: Post) {
  applyMeta(post);
  const title = $('[data-article-title]')!;
  title.textContent = post.title;
  const sub = $('[data-article-subtitle]');
  if (sub) {
    sub.textContent = post.subtitle ?? '';
    sub.hidden = !post.subtitle;
  }
  $('[data-article-urgent]')?.toggleAttribute('hidden', !post.urgent_now);
  const cat = $<HTMLAnchorElement>('[data-article-cat]');
  if (cat && post.category_slug && post.category_name) {
    cat.textContent = post.category_name;
    cat.href = `/acontece/?categoria=${post.category_slug}`;
    cat.hidden = false;
    $('[data-article-cat-sep]')?.removeAttribute('hidden');
  }
  const meta = $('[data-article-meta]');
  if (meta) {
    meta.replaceChildren();
    const by = document.createElement('span');
    by.className = 'article__by';
    by.textContent = post.author_name || 'Redação Aqui é Rio Preto';
    const time = document.createElement('time');
    time.dateTime = post.published_at;
    time.textContent = fullDate(post.published_at);
    const read = document.createElement('span');
    read.textContent = readingLabel(post.reading_minutes);
    meta.append(by, time, read);
  }

  const cover = safeUrl(post.cover_url, false);
  const fig = $('[data-article-cover]');
  if (fig && cover) {
    const img = $<HTMLImageElement>('[data-article-cover-img]', fig)!;
    img.src = cover;
    img.alt = post.cover_alt ?? '';
    img.decoding = 'async';
    img.fetchPriority = 'high';
    const cap = $('[data-article-cover-cap]', fig)!;
    cap.textContent = post.cover_credit ? `Foto: ${post.cover_credit}` : '';
    cap.hidden = !post.cover_credit;
    fig.hidden = false;
    img.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  }

  const body = $('[data-article-body]');
  if (body) renderBlocks(post.body, body);
  $('[data-article-foot]')?.removeAttribute('hidden');
  initShare(post);

  if (!reduceMotion) {
    gsap.from(['[data-article-title]', '[data-article-subtitle]', '.article__meta-row'], { y: 30, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.08 });
    gsap.from('.article__sheet', { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', delay: 0.15, clearProps: 'transform,opacity' });
  }
  ScrollTrigger.refresh();
  void loadRelated(post.category_slug, post.id);
}

export async function initArticle() {
  if (!$('[data-article]')) return;
  const slug = slugFromLocation();
  let post: Post | null = null;
  try {
    post = JSON.parse($('#post-data')?.textContent?.trim() || 'null') as Post | null;
  } catch {
    post = null;
  }
  if (post && post.slug === slug) return render(post);
  if (!slug) return showState('missing');
  if (!supabaseReady) return showState('soon');
  try {
    post = await fetchPost(slug);
    if (post) render(post);
    else showState('missing');
  } catch {
    showState('error');
  }
}
