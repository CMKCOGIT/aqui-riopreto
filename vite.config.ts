import { defineConfig, loadEnv, type Plugin, type ViteDevServer, type PreviewServer } from 'vite';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { site, waLink } from './src/config.ts';

const root = dirname(fileURLToPath(import.meta.url));
const partialsDir = resolve(root, 'src/partials');

/** Páginas do site (Vite multi-page). A chave vira o nome do chunk. */
export const pages = {
  home: 'index.html',
  acontece: 'acontece/index.html',
  materia: 'acontece/materia.html',
  sobre: 'sobre/index.html',
  conteudo: 'conteudo/index.html',
  anuncie: 'anuncie/index.html',
  comoFunciona: 'como-funciona/index.html',
  sugestoes: 'sugestoes/index.html',
  painel: 'painel/index.html',
  notFound: '404.html',
} as const;

/** Lê um caminho "a.b.c" dentro do objeto de config. */
let siteUrl: string = site.url;
const lookup = (path: string): unknown =>
  path.split('.').reduce<unknown>((acc, key) => (acc as Record<string, unknown> | undefined)?.[key], { site: { ...site, url: siteUrl } });

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * HTML partials + tokens, sem dependências:
 *   <!-- @include layout/head.html title="Sobre" -->  → injeta o arquivo; {{$title}} vira o parâmetro
 *   {{site.whatsapp.display}}              → valor do config
 *   {{wa:Mensagem pré-preenchida}}         → link wa.me com texto codificado
 *   {{year}}                               → ano corrente
 *   {{credit:open}} / {{credit:close}}     → <a> ou <span> conforme site.credit.url
 */
function htmlPartials(supabaseUrl = ''): Plugin {
  const include = (html: string, params: Record<string, string> = {}, depth = 0): string => {
    if (depth > 8) throw new Error('[partials] profundidade máxima de include atingida');
    const withParams = html.replace(/\{\{\s*\$([\w-]+)\s*\}\}/g, (_, key: string) => escapeAttr(params[key] ?? ''));
    return withParams.replace(
      /<!--\s*@include\s+([\w./-]+)((?:\s+[\w-]+="[^"]*")*)\s*-->/g,
      (_, file: string, rawParams: string) => {
        const own: Record<string, string> = { ...params };
        for (const m of rawParams.matchAll(/([\w-]+)="([^"]*)"/g)) own[m[1]!] = m[2]!;
        return include(readFileSync(resolve(partialsDir, file), 'utf8'), own, depth + 1);
      },
    );
  };
  const tokens = (html: string) =>
    html.replace(/\{\{\s*([^}$]+?)\s*\}\}/g, (match, expr: string) => {
      if (expr === 'year') return String(new Date().getFullYear());
      if (expr.startsWith('wa:')) return escapeAttr(waLink(expr.slice(3).trim()));
      if (expr === 'wa') return waLink();
      if (expr === 'supabase:preconnect')
        return supabaseUrl ? `<link rel="preconnect" href="${escapeAttr(supabaseUrl)}" crossorigin />` : '';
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

/* ------------------------------------------------------------------------------------------
 * Ambiente local igual à Vercel: /api/* roda as funções de api/ e /acontece/:slug
 * cai no template da matéria (em produção quem faz isso é o vercel.json).
 * ---------------------------------------------------------------------------------------- */
type Handler = (req: Request) => Promise<Response> | Response;

const toRequest = async (req: IncomingMessage, origin: string) => {
  const chunks: Buffer[] = [];
  if (req.method !== 'GET' && req.method !== 'HEAD') for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  return new Request(new URL(req.url ?? '/', origin), {
    method: req.method,
    headers,
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  });
};

const send = async (res: ServerResponse, response: Response) => {
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(Buffer.from(await response.arrayBuffer()));
};

function vercelEmulation(): Plugin {
  const articleRe = /^\/acontece\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?(\?.*)?$/;

  const middleware =
    (load: (file: string) => Promise<Record<string, unknown>>, mode: 'dev' | 'preview') =>
    async (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => {
      // rewrites do vercel.json que não são de matéria
      const bare = (req.url ?? '').split('?')[0];
      if (bare === '/sitemap.xml') req.url = '/api/sitemap';
      if (bare === '/robots.txt') req.url = '/api/robots';
      const url = req.url ?? '/';
      try {
        if (url.startsWith('/api/')) {
          const name = url.slice(5).split('?')[0]!.replace(/\/$/, '');
          const file = resolve(root, 'api', `${name}.ts`);
          if (!/^[\w/-]+$/.test(name) || !existsSync(file)) return next();
          const mod = await load(file);
          const fn = mod[req.method ?? 'GET'] as Handler | undefined;
          if (!fn) {
            res.statusCode = 405;
            return res.end('Method Not Allowed');
          }
          return send(res, await fn(await toRequest(req, `http://${req.headers.host}`)));
        }
        const m = url.match(articleRe);
        if (m && m[1] !== 'materia') {
          if (mode === 'preview') {
            // igual ao rewrite da Vercel: a função injeta as metatags no template
            const mod = await load(resolve(root, 'api', 'materia.ts'));
            const r = await toRequest(req, `http://${req.headers.host}`);
            const u = new URL(r.url);
            u.pathname = '/api/materia';
            u.searchParams.set('slug', m[1]!);
            return send(res, await (mod.GET as Handler)(new Request(u, { headers: r.headers })));
          }
          req.url = `/acontece/materia.html${m[2] ?? ''}`;
        }
      } catch (err) {
        return next(err);
      }
      next();
    };

  return {
    name: 'vercel-emulation',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(middleware((f) => server.ssrLoadModule(f), 'dev'));
    },
    configurePreviewServer(server: PreviewServer) {
      // Node 22+ executa TypeScript direto (type stripping)
      server.middlewares.use(middleware((f) => import(pathToFileURL(f).href), 'preview'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, root, ''), ...process.env };
  // Endereço público do site (canonical, og:image, JSON-LD). Ordem: SITE_URL manual →
  // domínio de produção que a Vercel informa → src/config.ts.
  siteUrl = (
    env.SITE_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
    site.url
  ).replace(/\/+$/, '');
  // Aceita os nomes manuais (VITE_*) ou os criados pela integração Supabase ↔ Vercel.
  // Só a URL e a chave pública vão para o navegador — nunca a chave secreta.
  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseKey =
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  const jwtRole = (() => {
    try {
      return JSON.parse(Buffer.from(supabaseKey.split('.')[1] ?? '', 'base64url').toString()).role as string;
    } catch {
      return '';
    }
  })();
  if (supabaseKey.startsWith('sb_secret_') || jwtRole === 'service_role')
    throw new Error('[supabase] a chave pública configurada é a chave SECRETA. Use a publishable/anon.');

  return {
    plugins: [htmlPartials(supabaseUrl.replace(/\/+$/, '')), vercelEmulation()],
    define: {
      __SUPABASE_URL__: JSON.stringify(supabaseUrl.replace(/\/+$/, '')),
      __SUPABASE_KEY__: JSON.stringify(supabaseKey),
    },
    build: {
      target: 'es2020',
      cssMinify: true,
      assetsInlineLimit: 0,
      rollupOptions: {
        input: Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, resolve(root, v)])),
      },
    },
  };
});
