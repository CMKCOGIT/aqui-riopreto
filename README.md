# Aqui é Rio Preto · site + notícias

Site da página **[@aquieriopreto](https://www.instagram.com/aquieriopreto/)**: humor, fatos e informação de São José do Rio Preto (SP).

São três frentes: apresentar a marca, vender publicidade (o WhatsApp é a conversão principal) e publicar as notícias da cidade na seção **Acontece**, que é alimentada por um painel próprio (`/painel`) com banco no Supabase.

Desenvolvido por **CMK Cogit**.

## Stack

| | |
|---|---|
| Build | [Vite 8](https://vite.dev) (várias páginas) + TypeScript (strict) |
| Animação | [GSAP 3](https://gsap.com) (ScrollTrigger + SplitText), View Transitions entre páginas |
| Rolagem suave | [Lenis](https://lenis.darkroom.engineering), sincronizado com o ticker do GSAP |
| Banco, login e imagens | [Supabase](https://supabase.com) (Postgres com RLS, Auth, Storage) |
| Funções | Vercel Functions em `api/` (matéria com SEO, sitemap, clima, seguidores) |
| Fontes | Bricolage Grotesque (títulos, auto-hospedada e recortada) + Inter Variable (texto) |

Sem framework de UI: HTML em parciais, CSS puro com tokens e módulos TS pequenos, um por comportamento.

## Páginas

| Endereço | O que é |
|---|---|
| `/` | Home: hero compacto e, já na primeira tela, o painel "O que rola em Rio Preto hoje" com as últimas notícias |
| `/acontece/` | Todas as notícias: busca, filtro por categoria, "carregar mais" |
| `/acontece/<slug>/` | Matéria. A função `api/materia.ts` injeta título, descrição, imagem e JSON-LD no HTML, então o link compartilhado no WhatsApp/Facebook mostra a prévia certa |
| `/sobre/`, `/conteudo/`, `/anuncie/`, `/como-funciona/`, `/sugestoes/` | Páginas institucionais com paginação entre elas (01/06 … 06/06) |
| `/painel/` | Painel da redação (fora do Google: `noindex`) |
| `/sitemap.xml` | Gerado na hora com as matérias publicadas |

A **faixa vermelha "Agora"** aparece no topo de todas as páginas quando há uma matéria marcada como urgente no painel (pode ter hora para sair sozinha).

## Rodando

Requer Node 20.19+ (ou 22.12+).

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm run preview
```

`npm run build` roda `tsc --noEmit` antes do `vite build`; a saída vai para `dist/`.

## Onde mexer

**Dados da marca: `src/config.ts`.** Nome, @, WhatsApp, números, coordenadas da cidade e o crédito do rodapé ficam num lugar só. O plugin em `vite.config.ts` injeta esses valores no HTML durante o build:

| Token no HTML | Vira |
|---|---|
| `{{site.whatsapp.display}}` | `(17) 99237-8244` |
| `{{wa:Texto da mensagem}}` | link `wa.me` com a mensagem pronta |
| `{{year}}` | ano atual |
| `{{credit:open}}…{{credit:close}}` | link do crédito (ou `<span>` se `credit.url` estiver vazio) |

Um token desconhecido derruba o build de propósito, para nenhum `{{…}}` vazar para produção.

```
index.html, sobre/, conteudo/, anuncie/,     cascas das páginas (<head>, SEO e ordem das seções)
  como-funciona/, sugestoes/, acontece/, 404.html, painel/
api/                       funções da Vercel: materia, sitemap, clima, instagram, cron/instagram-refresh
supabase/
  schema.sql               banco completo (tabelas, RLS, storage, categorias, editor inicial)
  tests/                   stub do Supabase + testes de RLS
src/
  config.ts                dados da marca (fonte única)
  main.ts                  ordem de inicialização do site
  partials/                header, menu, preloader, footer, ícones (sprite SVG)
    layout/                head, topo (faixa "Agora" + header), hero das páginas, paginação
    sections/              hero, agora (notícias da home), explore, sobre, conteudo, anuncie, processo, instagram…
  news/                    Acontece: busca no Supabase, cards, lista, matéria, faixa "Agora"
  painel/                  painel da redação (login, editor, lista, categorias, importar, ajustes)
  lib/                     acesso REST ao Supabase e sanitização de HTML
  modules/                 um comportamento por arquivo (hero, intro, stack, briefing, weather, stats…)
  styles/                  tokens, base, chrome, hero, sections, pages (páginas, notícias, matéria), footer, motion
public/                    logo, capivara, favicons, og.jpg, manifest, robots, fontes
```

## O que tem no site

1. **Preloader** (só na primeira visita da sessão): capivara, letreiro e contador de seguidores; a cortina sobe com a borda curva.
2. **Hero compacto**: letreiro que se ajusta à tela, capivara com anel de texto, seguidores e clima ao vivo. Logo abaixo, o painel de notícias já aparece na primeira tela, convidando a rolar.
3. **Acontece**: notícias do painel, com destaque, categorias, busca e matérias relacionadas. Sem notícias publicadas, aparece um aviso (o site nunca inventa conteúdo).
4. **Páginas institucionais** com paginação animada entre elas e transição de página "tela que sobe".
5. **Anuncie**: formatos + **montador de pedido** com 6 perguntas (objetivo, formatos, quando, material, ramo, contato). Toda opção "Outro" abre uma caixa de texto, e a mensagem do WhatsApp pode ser editada à mão antes de enviar.
6. **No Instagram**: celular com o perfil em HTML/CSS, capas das últimas matérias, botão "Seguir" que vira "Seguindo" com coraçõezinhos e contador de seguidores.
7. **Sugestões** (Direct), **Dúvidas** (accordion nativo `<details>`), **CTA** final e rodapé que se revela por baixo da página.

### "Tela que sobe"

As seções `[data-stack]` ficam presas enquanto a próxima sobe por cima (com sombra e leve redução de escala), os passos empilham por `position: sticky` e o rodapé aparece por baixo do conteúdo. No celular e em telas baixas o empilhamento vira rolagem normal com revelações.

### Assinatura "E em V"

O traço vertical do **E** ganha um corte em V lateral. Não existe fonte gratuita com esse desenho que desse para usar com segurança de licença, então ele é uma assinatura da marca feita em CSS (`.ev` em `src/styles/base.css`): um `clip-path` controlado pela variável `--ev-x`. Por isso ele anima (o V "abre" quando o título entra) e funciona com qualquer fonte. Para usar: `<span class="ev">E</span>`.

## Qualidade

- **Acessibilidade**: axe-core sem problemas sérios ou críticos (WCAG 2 A/AA) em todas as páginas, no celular e no desktop. Link de pular para o conteúdo, menu com `inert`/Escape/gestão de foco, contraste AA.
- **Movimento reduzido**: com `prefers-reduced-motion` não há preloader, pin nem scrub; o conteúdo aparece direto.
- **Sem JavaScript**: todo o conteúdo institucional fica visível; há um fallback de 4 s caso o script falhe.
- **Responsivo**: validado em 360, 390, 768, 1024, 1366 e 1920 px em todas as páginas, sem rolagem horizontal. O painel vira app com barra inferior no celular.
- **Segurança**: o banco só mostra matérias publicadas (rascunho e agendada não abrem nem pelo endereço); gravar exige usuário da lista de editores; HTML das matérias passa por sanitização; cabeçalhos de segurança no `vercel.json`.

## Supabase: configuração (uma vez só)

1. **Banco**: no Supabase, abra **SQL Editor**, cole todo o `supabase/schema.sql` e rode. Ele cria tabelas, regras de acesso (RLS), o bucket de imagens `midia` e as categorias iniciais. Pode rodar de novo sem perder nada.
2. **Usuário da redação**: em **Authentication → Users → Add user**, crie `dev.aquiriopreto@gmail.com` com uma senha e marque **Auto Confirm User**. Depois rode **de novo** o `schema.sql` (o final do arquivo libera esse e-mail como editor). Para liberar outra pessoa:
   ```sql
   insert into public.editors (user_id, email, name)
   select id, email, 'Nome' from auth.users where email = 'pessoa@exemplo.com';
   ```
3. **Endereços**: em **Authentication → URL Configuration**, coloque o domínio do site em *Site URL* e adicione `https://SEU-DOMINIO/painel/` em *Redirect URLs* (é para onde vai o link de "Esqueci minha senha").
4. **Cadastro fechado**: em **Authentication → Sign In / Providers**, desligue *Allow new users to sign up*. Só entra quem vocês criarem.

## Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Variável | Obrigatória | Para quê |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | sim | Endereço do projeto Supabase. A integração Supabase ↔ Vercel já cria |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | Chave **pública** (`sb_publishable_…` ou a anon antiga). A integração já cria |
| `SUPABASE_SECRET_KEY` (ou `SUPABASE_SERVICE_ROLE_KEY`) | para seguidores automáticos | Só as funções do servidor usam, para guardar o token do Instagram. Nunca vai para o navegador |
| `IG_ACCESS_TOKEN` | para seguidores automáticos | Token do Instagram (ver abaixo). Só precisa na primeira vez |
| `CRON_SECRET` | para seguidores automáticos | Qualquer texto longo e aleatório. Protege a renovação semanal do token |
| `OPEN_METEO_API_KEY` | não | Só se contratarem o plano comercial do Open-Meteo |
| `SITE_URL` | não | Endereço público do site (ex.: `https://www.aquieriopreto.com.br`). Sem ela, o site usa o domínio de produção que a própria Vercel informa (`VERCEL_PROJECT_PRODUCTION_URL`, com "Automatically expose System Environment Variables" ligado) |

Também valem os nomes `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`. **Depois de criar ou mudar variáveis, faça um novo deploy**: a URL e a chave pública entram no site na hora do build. O build recusa de propósito uma chave secreta no lugar da pública.

## Painel da redação (`/painel`)

- **Matérias**: lista com filtros (rascunhos, agendadas, publicadas, urgentes), busca, botão rápido de "Urgente", ver no site, editar, excluir.
- **Editor**: título, linha fina, capa (arrasta a foto ou envia; o painel reduz para WebP antes de subir), corpo em blocos (texto com negrito/itálico/intertítulos/listas/citação/link, imagem, vídeo do YouTube ou post do Instagram, botão de link), categoria, autor, endereço. Publicar agora, agendar ou deixar em preparo. Urgente (faixa vermelha) e Destaque (card grande na home). Prévia, Ctrl+S e rascunho salvo no navegador se a internet cair.
- **Categorias**: criar, renomear, reordenar (é a ordem dos filtros no site), excluir.
- **Importar**: traz matérias de uma base existente, sempre com revisão antes de gravar:
  - **WordPress**: Ferramentas → Exportar → Posts (arquivo `.xml`). Traz título, texto (parágrafos, imagens com legenda, vídeos do YouTube), resumo, data, categoria, autor e imagem destacada. Ignora páginas, anexos e lixeira.
  - **Planilha CSV** (`;` ou `,`), com modelo para baixar no próprio painel: `titulo;subtitulo;categoria;data;status;capa_url;autor;conteudo_html`.
  - **JSON**: lista de objetos com `title`, `subtitle`, `category`, `published_at`, `cover_url` e `html`.
  - Opções: importar tudo como rascunho (recomendado), criar categorias que faltam e copiar as capas para o Supabase. Reenviar o mesmo arquivo do WordPress não duplica nada.
- **Ajustes**: número de seguidores manual (usado enquanto o automático não estiver ligado), trocar senha, sair.

## Clima e seguidores

**Clima** (chip do hero): usa o [Open-Meteo](https://open-meteo.com), que não pede chave nem cadastro. O site chama `/api/clima`, que consulta o Open-Meteo pelo servidor com cache de 15 minutos, então milhares de visitas viram poucas consultas. O plano gratuito é para uso não comercial; se o site for tratado como comercial, contrate o plano pago e coloque a chave em `OPEN_METEO_API_KEY` (o código já muda de endpoint sozinho). Se a API falhar, o chip some.

**Seguidores** (hero, Sobre, Instagram): `/api/instagram` busca na **Instagram Graph API**, que é gratuita, com cache de 6 horas. Ordem de tentativa: Instagram → número digitado em *Painel → Ajustes* → número padrão de `src/config.ts`. Para ligar o automático (uma vez):

1. A conta @aquieriopreto precisa ser **Profissional** (Criador de conteúdo ou Empresa).
2. Em [developers.facebook.com](https://developers.facebook.com), crie um app do tipo *Business* e adicione o produto **Instagram → API setup with Instagram login**.
3. Em *Generate access tokens*, adicione a conta @aquieriopreto (quem tem a senha do Instagram autoriza) e gere o token.
4. Cole o token em `IG_ACCESS_TOKEN` na Vercel, crie `CRON_SECRET` e `SUPABASE_SECRET_KEY`, e faça o deploy.

O token vale 60 dias; a função `api/cron/instagram-refresh` renova toda segunda-feira e guarda o novo no Supabase (tabela `integrations`, que só a chave secreta lê).

## Deploy

Na Vercel o `vercel.json` já cuida de tudo: build `npm run build`, saída `dist`, funções em `api/`, endereços das matérias, sitemap, cron e cabeçalhos de segurança. Em outra hospedagem as páginas funcionam, mas a prévia de compartilhamento das matérias, o sitemap dinâmico e as funções dependem de equivalentes.

O endereço usado em canonical, imagem de compartilhamento, JSON-LD, sitemap e robots.txt vem da Vercel (domínio de produção do projeto) ou de `SITE_URL`. Ao trocar de domínio, basta marcar o novo como principal na Vercel e fazer um novo deploy.

## Testes

- `supabase/tests/`: stub do ambiente Supabase + testes de RLS em SQL (anônimo, editor, usuário logado sem cadastro, chave secreta). Rodam em qualquer Postgres 15+; as instruções estão no topo de cada arquivo.
- Na entrega, os fluxos foram testados de ponta a ponta num navegador real contra o banco com RLS: login (senha errada, usuário sem cadastro bloqueado também na API), categorias, upload de capa, publicar/agendar/rascunho, slug repetido, filtros, importação WordPress e CSV (sem duplicar no reenvio), ajustes, home/Acontece/busca/filtro, matéria com SEO no HTML, 404 de rascunho e de agendada, sitemap e montador de pedido.

## A confirmar com o cliente

- **Crédito do rodapé**: `credit.url` em `src/config.ts` está vazio; com a URL da CMK Cogit preenchida, o crédito vira link.
- **Números**: "18 mil publicações" foi lido de um print do perfil; vale conferir. Os 480 mil habitantes são do Censo IBGE 2022.
- **Textos**: formatos de anúncio, passos e respostas do FAQ são propostas de texto, não condições comerciais. Ajustar com o time antes de publicar.
- **Clima**: o plano gratuito do Open-Meteo é para uso não comercial (ver "Clima e seguidores").

## Licenças

- Bricolage Grotesque: SIL Open Font License 1.1 (`public/fonts/OFL-Bricolage-Grotesque.txt`). A versão em `public/fonts` é um recorte (tamanho óptico de display, pesos 600–800, latim); para regenerar, veja `scripts/build-display-font.sh`.
- Inter: SIL Open Font License 1.1 (via `@fontsource-variable/inter`).
- GSAP: licença padrão "no charge" da GreenSock/Webflow, incluindo os plugins.
- Marca, logo e capivara: propriedade do Aqui é Rio Preto.
