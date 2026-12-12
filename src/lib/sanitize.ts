/**
 * Sanitização por lista branca (DOMParser + reconstrução nó a nó).
 * Tudo que não está na lista vira texto ou é descartado: nada de script, style, on*, iframes soltos.
 */
const ALLOWED = new Set(['P', 'H2', 'H3', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'A', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'BR']);
const RENAME: Record<string, string> = { H1: 'H2', H4: 'H3', H5: 'H3', H6: 'H3', DEL: 'S', STRIKE: 'S', INS: 'U' };
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'IMG', 'VIDEO', 'AUDIO', 'PICTURE', 'SOURCE', 'HEAD', 'TITLE', 'META', 'LINK']);

export const safeUrl = (href: string | null | undefined, allowRelative = true): string | null => {
  if (!href) return null;
  const v = href.trim();
  if (allowRelative && /^\/(?!\/)/.test(v)) return v;
  try {
    const u = new URL(v);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
};

export function sanitizeFragment(html: string, doc: Document = document): DocumentFragment {
  const parsed = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html');
  const out = doc.createDocumentFragment();

  const walk = (src: Node, dst: Node) => {
    src.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        dst.appendChild(doc.createTextNode(node.textContent ?? ''));
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      const tag = RENAME[el.tagName] ?? el.tagName;
      if (DROP.has(tag)) return;
      if (!ALLOWED.has(tag)) {
        walk(el, dst); // desembrulha (div, span, font…) mantendo o conteúdo
        return;
      }
      const clean = doc.createElement(tag.toLowerCase());
      if (tag === 'A') {
        const href = safeUrl(el.getAttribute('href'));
        if (!href) {
          walk(el, dst);
          return;
        }
        clean.setAttribute('href', href);
        if (/^https?:/.test(href) && !href.startsWith(location.origin)) {
          clean.setAttribute('target', '_blank');
          clean.setAttribute('rel', 'noopener nofollow');
        }
      }
      walk(el, clean);
      dst.appendChild(clean);
    });
  };
  walk(parsed.body, out);
  return out;
}

export function sanitizeHtml(html: string): string {
  const box = document.createElement('div');
  box.append(sanitizeFragment(html));
  return box.innerHTML;
}

/** Texto puro a partir de HTML (para resumo, contagem de palavras). */
export const htmlToText = (html: string) =>
  (new DOMParser().parseFromString(`<body>${html}`, 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim();
