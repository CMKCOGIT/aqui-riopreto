import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { site, waLink } from './src/config.ts';

const root = dirname(fileURLToPath(import.meta.url));
const partialsDir = resolve(root, 'src/partials');

/** Lê um caminho "a.b.c" dentro do objeto de config. */
const lookup = (path: string): unknown =>
  path.split('.').reduce<unknown>((acc, key) => (acc as Record<string, unknown> | undefined)?.[key], { site });

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * HTML partials + tokens, sem dependências:
 *   <!-- @include sections/hero.html -->   → injeta o arquivo de src/partials
 *   {{site.whatsapp.display}}              → valor do config
 *   {{wa:Mensagem pré-preenchida}}         → link wa.me com texto codificado
 *   {{year}}                               → ano corrente
 *   {{credit:open}} / {{credit:close}}     → <a> ou <span> conforme site.credit.url
 */
function htmlPartials(): Plugin {
  const include = (html: string, depth = 0): string => {
    if (depth > 8) throw new Error('[partials] profundidade máxima de include atingida');
    return html.replace(/<!--\s*@include\s+([\w./-]+)\s*-->/g, (_, file: string) =>
      include(readFileSync(resolve(partialsDir, file), 'utf8'), depth + 1),
    );
  };
  const tokens = (html: string) =>
    html.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (match, expr: string) => {
      if (expr === 'year') return String(new Date().getFullYear());
      if (expr.startsWith('wa:')) return escapeAttr(waLink(expr.slice(3).trim()));
      if (expr === 'wa') return waLink();
      // Crédito do rodapé: vira link só quando houver URL configurada.
      if (expr === 'credit:open')
        return site.credit.url
          ? `<a class="credit__link" href="${escapeAttr(site.credit.url)}" target="_blank" rel="noopener">`
          : '<span class="credit__link">';
      if (expr === 'credit:close') return site.credit.url ? '</a>' : '</span>';
      const value = lookup(expr);
      if (value === undefined) throw new Error(`[partials] token desconhecido: ${match}`);
      return String(value);
    });

  return {
    name: 'html-partials',
    transformIndexHtml: { order: 'pre', handler: (html) => tokens(include(html)) },
    configureServer(server) {
      server.watcher.add(partialsDir);
      server.watcher.on('change', (file) => {
        if (file.startsWith(partialsDir)) server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

export default defineConfig({
  plugins: [htmlPartials()],
  build: {
    target: 'es2020',
    cssMinify: true,
    assetsInlineLimit: 0,
  },
});
