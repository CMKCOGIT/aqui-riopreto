import { sanitizeHtml, safeUrl, htmlToText } from '../lib/sanitize';
import { embedSrc } from '../news/render';
import type { Block } from '../news/types';
import { slugify } from './ui';

/** Matéria normalizada, pronta para revisar e importar. */
export type ImportItem = {
  title: string;
  subtitle: string | null;
  slug: string;
  category: string | null;
  cover_url: string | null;
  cover_alt: string | null;
  published_at: string | null;
  status: 'draft' | 'published';
  author_name: string | null;
  body: Block[];
  source_ref: string | null;
  warnings: string[];
};

/* ----------------------------------------------------------------------------
 * HTML (WordPress, sites antigos) → blocos do editor
 * -------------------------------------------------------------------------- */

const BLOCK = '(?:p|div|h[1-6]|ul|ol|li|dl|dt|dd|blockquote|figure|figcaption|img|iframe|table|thead|tbody|tfoot|tr|td|th|pre|hr|section|article|aside|header|footer|script|style|noscript)';
const OPEN_BLOCK = new RegExp(`(<${BLOCK}[\\s/>])`, 'gi');
const CLOSE_BLOCK = new RegExp(`(</${BLOCK}>)`, 'gi');
const STARTS_BLOCK = new RegExp(`^</?${BLOCK}[\\s/>]`, 'i');

/**
 * Parágrafos à moda do WordPress (wpautop): o editor antigo salva texto solto separado
 * por linhas em branco, misturado com tags de bloco. Cada trecho solto vira <p>.
 */
const autop = (html: string) =>
  html
    .replace(/\r\n?/g, '\n')
    .replace(OPEN_BLOCK, '\n\n$1')
    .replace(CLOSE_BLOCK, '$1\n\n')
    .split(/\n\s*\n/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => (STARTS_BLOCK.test(c) ? c : `<p>${c.replace(/\n/g, '<br>')}</p>`))
    .join('');

/** Shortcodes do WordPress: [caption] vira figura com legenda, [embed] vira link solto; o resto sai. */
const shortcodes = (html: string) =>
  html
    .replace(
      /\[caption[^\]]*\]\s*((?:<a\b[^>]*>)?\s*<img\b[^>]*>\s*(?:<\/a>)?)\s*([\s\S]*?)\[\/caption\]/gi,
      (_m, img: string, cap: string) => `<figure>${img}<figcaption>${cap.trim()}</figcaption></figure>`,
    )
    .replace(/\[embed[^\]]*\]\s*(\S+?)\s*\[\/embed\]/gi, '\n\n$1\n\n')
    .replace(/\[(\/?)[a-z_][\w-]*(?:\s[^\]]*)?\]/gi, '');

export function htmlToBlocks(raw: string): Block[] {
  const html = autop(shortcodes(raw ?? ''));
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html');
  const blocks: Block[] = [];
  let buffer = '';
  const flush = () => {
    const clean = sanitizeHtml(buffer).trim();
    if (htmlToText(clean)) blocks.push({ type: 'text', html: clean });
    buffer = '';
  };
  const pushImage = (img: HTMLImageElement, caption?: string) => {
    const src = safeUrl(img.getAttribute('data-src') || img.getAttribute('src'), false);
    if (!src) return;
    flush();
    blocks.push({ type: 'image', url: src, alt: img.getAttribute('alt') ?? '', caption: caption?.trim() || undefined });
  };
  const pushEmbed = (url: string) => {
    flush();
    blocks.push({ type: 'embed', url });
  };

  const visit = (node: Element) => {
    const tag = node.tagName;
    if (tag === 'FIGURE') {
      const img = node.querySelector('img');
      const frame = node.querySelector('iframe');
      const cap = node.querySelector('figcaption')?.textContent ?? '';
      if (img) return pushImage(img, cap);
      if (frame?.src && embedSrc(frame.src)) return pushEmbed(frame.src);
      const link = node.querySelector('a[href]')?.getAttribute('href');
      if (link && embedSrc(link)) return pushEmbed(link);
    }
    if (tag === 'IMG') return pushImage(node as HTMLImageElement);
    if (tag === 'IFRAME') {
      const src = (node as HTMLIFrameElement).src;
      if (src && embedSrc(src)) pushEmbed(src);
      return;
    }
    if (tag === 'BLOCKQUOTE' && /instagram-media/.test(node.className)) {
      const link = node.getAttribute('data-instgrm-permalink') || node.querySelector('a[href*="instagram.com"]')?.getAttribute('href');
      if (link) pushEmbed(link.split('?')[0]!);
      return;
    }
    if (tag === 'SCRIPT' || tag === 'STYLE') return;
    // parágrafo que é só um link do YouTube/Instagram (o WordPress transforma em embed)
    const onlyText = node.textContent?.trim() ?? '';
    if (/^https?:\/\/\S+$/.test(onlyText) && embedSrc(onlyText) && node.children.length <= 1) return pushEmbed(onlyText);
    // imagens dentro de parágrafos viram blocos próprios
    const imgs = node.querySelectorAll('img');
    if (imgs.length && tag !== 'UL' && tag !== 'OL') {
      const clone = node.cloneNode(true) as Element;
      clone.querySelectorAll('img').forEach((i) => i.remove());
      if (htmlToText(clone.innerHTML)) buffer += clone.outerHTML;
      imgs.forEach((i) => pushImage(i));
      return;
    }
    buffer += node.outerHTML;
  };

  doc.body.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) {
      if (n.textContent?.trim()) buffer += `<p>${n.textContent.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</p>`;
    } else if (n.nodeType === Node.ELEMENT_NODE) visit(n as Element);
  });
  flush();
  return blocks;
}

/* ----------------------------------------------------------------------------
 * Datas: aceita ISO, "2025-03-10 14:30", "10/03/2025", "10/03/2025 14:30", RFC 822
 * -------------------------------------------------------------------------- */
export function parseDate(v: unknown): string | null {
  if (!v) return null;
  const s = String(v).trim();
  if (!s || s.startsWith('0000')) return null;
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (br) {
    const d = new Date(+br[3]!, +br[2]! - 1, +br[1]!, +(br[4] ?? 9), +(br[5] ?? 0));
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const sql = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (sql) {
    const d = new Date(+sql[1]!, +sql[2]! - 1, +sql[3]!, +sql[4]!, +sql[5]!, +(sql[6] ?? 0));
    return d.toISOString();
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v)).trim();
const pick = (o: Record<string, unknown>, ...keys: string[]) => {
  for (const k of keys) {
    const found = Object.keys(o).find((x) => x.toLowerCase() === k);
    if (found && str(o[found])) return str(o[found]);
  }
  return '';
};

const statusOf = (v: string, date: string | null): 'draft' | 'published' =>
  /^(draft|rascunho|pending|private|em preparo|false|0)$/i.test(v) ? 'draft' : /^(publish|published|publicada|publicado|true|1)$/i.test(v) || (!v && date) ? 'published' : 'draft';

/** Objeto qualquer (JSON/CSV) → ImportItem. */
export function normalize(o: Record<string, unknown>, index: number): ImportItem | null {
  const title = pick(o, 'title', 'titulo', 'título', 'headline', 'nome');
  if (!title) return null;
  const warnings: string[] = [];
  let body: Block[] = [];
  const rawBody = (o as { body?: unknown }).body ?? (o as { blocos?: unknown }).blocos;
  if (Array.isArray(rawBody)) {
    body = rawBody.filter((b): b is Block => Boolean(b && typeof b === 'object' && 'type' in (b as object)));
  } else {
    const html = pick(o, 'html', 'content', 'conteudo', 'conteúdo', 'conteudo_html', 'texto', 'body', 'corpo', 'content:encoded');
    body = htmlToBlocks(html);
  }
  if (!body.length) warnings.push('sem texto');
  const date = parseDate(pick(o, 'published_at', 'data', 'date', 'data_publicacao', 'pubdate', 'post_date', 'created_at'));
  if (!date) warnings.push('sem data (vai usar a data da importação)');
  const cover = safeUrl(pick(o, 'cover_url', 'capa', 'capa_url', 'imagem', 'image', 'thumbnail', 'featured_image'), false);
  const subtitle = pick(o, 'subtitle', 'subtitulo', 'subtítulo', 'linha_fina', 'resumo', 'excerpt', 'description', 'descricao');
  const slug = slugify(pick(o, 'slug', 'post_name', 'url_amigavel') || title);
  return {
    title: title.slice(0, 200),
    subtitle: subtitle ? htmlToText(subtitle).slice(0, 400) : null,
    slug: slug || `materia-${index + 1}`,
    category: pick(o, 'category', 'categoria', 'editoria', 'secao', 'seção') || null,
    cover_url: cover,
    cover_alt: pick(o, 'cover_alt', 'capa_alt', 'legenda_capa') || null,
    published_at: date,
    status: statusOf(pick(o, 'status', 'situacao', 'situação', 'publicado'), date),
    author_name: pick(o, 'author_name', 'autor', 'author', 'creator') || null,
    body,
    source_ref: pick(o, 'source_ref', 'id', 'guid', 'link', 'url') || null,
    warnings,
  };
}

/* ----------------------------------------------------------------------------
 * JSON
 * -------------------------------------------------------------------------- */
export function parseJson(text: string): ImportItem[] {
  const data = JSON.parse(text) as unknown;
  const list = Array.isArray(data)
    ? data
    : Array.isArray((data as { posts?: unknown[] }).posts)
      ? (data as { posts: unknown[] }).posts
      : Array.isArray((data as { materias?: unknown[] }).materias)
        ? (data as { materias: unknown[] }).materias
        : [data];
  return list
    .map((o, i) => (o && typeof o === 'object' ? normalize(o as Record<string, unknown>, i) : null))
    .filter((x): x is ImportItem => Boolean(x));
}

/* ----------------------------------------------------------------------------
 * CSV (RFC 4180: aspas, vírgulas e quebras de linha dentro de campos; ; ou , como separador)
 * -------------------------------------------------------------------------- */
export function parseCsvRows(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim()));
}

export function parseCsv(text: string): ImportItem[] {
  const [head, ...rows] = parseCsvRows(text);
  if (!head) return [];
  const keys = head.map((k) => k.trim().toLowerCase());
  return rows
    .map((r, i) => normalize(Object.fromEntries(keys.map((k, j) => [k, r[j] ?? ''])), i))
    .filter((x): x is ImportItem => Boolean(x));
}

export const CSV_TEMPLATE =
  'titulo;subtitulo;categoria;data;status;capa_url;autor;conteudo_html\n' +
  '"Exemplo: Represa recebe mutirão de limpeza no sábado";"Voluntários se encontram às 8h na entrada principal";Cidade;10/03/2025 14:30;rascunho;https://exemplo.com/foto.jpg;Redação;"<p>Primeiro parágrafo.</p><p>Segundo parágrafo com <strong>destaque</strong>.</p>"\n';

/* ----------------------------------------------------------------------------
 * WordPress (Ferramentas → Exportar → arquivo WXR .xml)
 * -------------------------------------------------------------------------- */
export function parseWordPress(xml: string): ImportItem[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('XML inválido');
  const items = Array.from(doc.getElementsByTagName('item'));
  const tag = (el: Element, name: string) => el.getElementsByTagName(name)[0]?.textContent?.trim() ?? '';
  // anexos: id → URL (para achar a imagem destacada)
  const attachments = new Map<string, string>();
  items.forEach((it) => {
    if (tag(it, 'wp:post_type') === 'attachment') attachments.set(tag(it, 'wp:post_id'), tag(it, 'wp:attachment_url'));
  });
  const out: ImportItem[] = [];
  items.forEach((it, i) => {
    if (tag(it, 'wp:post_type') !== 'post') return;
    const wpStatus = tag(it, 'wp:status');
    if (wpStatus === 'trash' || wpStatus === 'auto-draft') return;
    const meta = Array.from(it.getElementsByTagName('wp:postmeta'));
    const thumbId = meta.find((m) => tag(m, 'wp:meta_key') === '_thumbnail_id');
    const cats = Array.from(it.getElementsByTagName('category')).filter((c) => c.getAttribute('domain') === 'category');
    const gmt = tag(it, 'wp:post_date_gmt');
    const item = normalize(
      {
        title: tag(it, 'title'),
        excerpt: tag(it, 'excerpt:encoded'),
        content: tag(it, 'content:encoded'),
        slug: decodeURIComponent(tag(it, 'wp:post_name') || ''),
        category: cats[0]?.textContent?.trim() ?? '',
        published_at: gmt && !gmt.startsWith('0000') ? `${gmt.replace(' ', 'T')}Z` : tag(it, 'wp:post_date') || tag(it, 'pubDate'),
        status: wpStatus,
        cover_url: thumbId ? attachments.get(tag(thumbId, 'wp:meta_value')) ?? '' : '',
        author: tag(it, 'dc:creator'),
        source_ref: `wp:${tag(it, 'wp:post_id') || tag(it, 'guid')}`,
      },
      i,
    );
    if (item) out.push(item);
  });
  return out;
}

/** Decide o formato pelo nome/conteúdo do arquivo. */
export function parseAny(name: string, text: string): ImportItem[] {
  const t = text.trim();
  if (/\.json$/i.test(name) || t.startsWith('[') || t.startsWith('{')) return parseJson(t);
  if (/\.xml$/i.test(name) || t.startsWith('<?xml') || t.startsWith('<rss')) return parseWordPress(t);
  return parseCsv(text);
}

export const readingMinutes = (blocks: Block[]) => {
  const words = blocks
    .filter((b): b is Extract<Block, { type: 'text' }> => b.type === 'text')
    .map((b) => htmlToText(b.html))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.min(240, Math.max(1, Math.round(words / 200)));
};

export const excerptOf = (blocks: Block[]) => {
  const first = blocks.find((b): b is Extract<Block, { type: 'text' }> => b.type === 'text');
  const text = first ? htmlToText(first.html) : '';
  return text.length > 280 ? `${text.slice(0, 277).replace(/\s+\S*$/, '')}…` : text || null;
};
