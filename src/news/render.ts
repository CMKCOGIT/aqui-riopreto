import { safeUrl, sanitizeFragment } from '../lib/sanitize';
import type { Block } from './types';

/** YouTube (watch, youtu.be, shorts) e Instagram (post, reel) viram iframes; o resto vira link. */
export function embedSrc(raw: string): { src: string; kind: 'youtube' | 'instagram' } | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1] ?? '';
  }
  if (id && /^[\w-]{6,20}$/.test(id)) return { src: `https://www.youtube-nocookie.com/embed/${id}`, kind: 'youtube' };
  if (host === 'instagram.com') {
    const m = u.pathname.match(/^\/(p|reel|tv)\/([\w-]{5,40})/);
    if (m) return { src: `https://www.instagram.com/${m[1]}/${m[2]}/embed/`, kind: 'instagram' };
  }
  return null;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export function renderBlocks(blocks: Block[], into: HTMLElement) {
  into.replaceChildren();
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'text' && typeof b.html === 'string') {
      const div = el('div', 'prose__text');
      div.append(sanitizeFragment(b.html));
      if (div.textContent?.trim()) into.append(div);
    } else if (b.type === 'image') {
      const src = safeUrl(b.url, false);
      if (!src) continue;
      const fig = el('figure', 'prose__figure');
      const img = el('img');
      img.src = src;
      img.alt = b.alt ?? '';
      img.loading = 'lazy';
      img.decoding = 'async';
      fig.append(img);
      if (b.caption || b.credit) {
        const cap = el('figcaption');
        if (b.caption) cap.append(b.caption);
        if (b.credit) cap.append(el('span', 'prose__credit', `Foto: ${b.credit}`));
        fig.append(cap);
      }
      into.append(fig);
    } else if (b.type === 'embed') {
      const url = safeUrl(b.url, false);
      if (!url) continue;
      const emb = embedSrc(url);
      if (emb) {
        const wrap = el('div', `prose__embed prose__embed--${emb.kind}`);
        const frame = el('iframe');
        frame.src = emb.src;
        frame.loading = 'lazy';
        frame.title = emb.kind === 'youtube' ? 'Vídeo do YouTube' : 'Publicação do Instagram';
        frame.allow = 'accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share';
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.allowFullscreen = true;
        wrap.append(frame);
        into.append(wrap);
      } else into.append(linkCard(url, url));
    } else if (b.type === 'link') {
      const url = safeUrl(b.url);
      if (url) into.append(linkCard(url, b.label || url));
    }
  }
}

function linkCard(url: string, label: string) {
  const a = el('a', 'prose__link');
  a.href = url;
  if (/^https?:/.test(url)) {
    a.target = '_blank';
    a.rel = 'noopener nofollow';
  }
  const text = el('span', 'prose__link-text');
  text.append(el('strong', '', label));
  try {
    text.append(el('small', '', new URL(url, location.href).hostname.replace(/^www\./, '')));
  } catch {
    /* ok */
  }
  a.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-link" /></svg>';
  a.append(text);
  const go = el('span', 'prose__link-go');
  go.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-arrow-up-right" /></svg>';
  a.append(go);
  return a;
}
