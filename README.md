# Aqui é Rio Preto · site institucional

Site institucional da página **[@aquieriopreto](https://www.instagram.com/aquieriopreto/)**: humor, fatos e informação de São José do Rio Preto (SP), 379 mil seguidores.

Página única, estática, com foco em três coisas: apresentar a marca, vender publicidade (o WhatsApp é a conversão principal) e receber sugestões de pauta pelo Direct.

Desenvolvido por **CMK Cogit**.

## Stack

| | |
|---|---|
| Build | [Vite 8](https://vite.dev) + TypeScript (strict) |
| Animação | [GSAP 3](https://gsap.com) (ScrollTrigger + SplitText) |
| Rolagem suave | [Lenis](https://lenis.darkroom.engineering), sincronizado com o ticker do GSAP |
| Fontes | Bricolage Grotesque (títulos, auto-hospedada e recortada) + Inter Variable (texto) |
| Clima ao vivo | [Open-Meteo](https://open-meteo.com) (sem chave) |

Sem framework de UI: HTML em parciais, CSS puro com tokens e módulos TS pequenos, um por comportamento.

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
index.html                 casca da página: <head>, SEO, JSON-LD e a ordem das seções
src/
  config.ts                dados da marca (fonte única)
  main.ts                  ordem de inicialização
  partials/                header, menu, preloader, footer, ícones (sprite SVG)
    sections/              hero, marquee, sobre, conteudo, anuncie, processo, instagram, sugestoes, faq, cta
  modules/                 um comportamento por arquivo (hero, intro, stack, pillars, briefing, weather…)
  styles/                  tokens, base, chrome (header/menu), hero, sections, footer, motion
public/
  brand/                   logo, capivara recortada, máscara das lentes, textura de grão
  fonts/                   Bricolage recortada + licença OFL
  icons/, og.jpg, …        favicons, imagem de compartilhamento, manifest, robots, sitemap
scripts/
  build-display-font.sh    regenera a fonte de títulos
```

## O que tem na página

1. **Preloader** (só na primeira visita da sessão): capivara, letreiro e contador até 379 mil; a cortina sobe com a borda curva.
2. **Hero**: letreiro gigante que se ajusta à largura e à altura da tela, capivara com anel de texto girando e reflexo nos óculos, clima de Rio Preto ao vivo.
3. **Marquee** de duas faixas (lugares da cidade e editorias), com velocidade que reage à rolagem.
4. **Sobre**: manifesto que acende palavra por palavra, capivara em parallax e contadores.
5. **O que rola por aqui**: 7 editorias em rolagem horizontal fixada no desktop e carrossel com snap no celular.
6. **Anuncie**: formatos + **montador de pedido**: a pessoa escolhe objetivo e formatos e o site monta a mensagem do WhatsApp (com prévia).
7. **Como funciona**: 4 passos em cartões que empilham.
8. **No Instagram**: celular com o perfil reproduzido em HTML/CSS (sem prints).
9. **Sugestões** (Direct), **Dúvidas** (accordion nativo `<details>`), **CTA** final e rodapé que se revela por baixo da página.

### "Tela que sobe"

As seções `[data-stack]` ficam presas enquanto a próxima sobe por cima (com sombra e leve redução de escala), os passos empilham por `position: sticky` e o rodapé aparece por baixo do conteúdo. No celular e em telas baixas o empilhamento vira rolagem normal com revelações.

### Assinatura "E em V"

O traço vertical do **E** ganha um corte em V lateral. Não existe fonte gratuita com esse desenho que desse para usar com segurança de licença, então ele é uma assinatura da marca feita em CSS (`.ev` em `src/styles/base.css`): um `clip-path` controlado pela variável `--ev-x`. Por isso ele anima (o V "abre" quando o título entra) e funciona com qualquer fonte. Para usar: `<span class="ev">E</span>`.

## Qualidade

- **Acessibilidade**: axe-core sem violações (WCAG 2 A/AA + boas práticas) em 390, 820 e 1440 px. Link de pular para o conteúdo, menu com `inert`/Escape/gestão de foco, contraste AA na paleta.
- **Movimento reduzido**: com `prefers-reduced-motion` não há preloader, pin nem scrub; o conteúdo aparece direto.
- **Sem JavaScript**: todo o conteúdo fica visível; há um fallback de 4 s caso o script falhe.
- **Peso**: JS ~60 KB gzip (GSAP incluso), CSS ~12 KB gzip, fonte de títulos 65 KB (era 131 KB antes do recorte).
- **Responsivo**: validado de 360 px a 1920 px, sem rolagem horizontal.

## Deploy

É um site estático: qualquer hospedagem serve o `dist/` (Vercel, Netlify, Cloudflare Pages, S3…). Na Vercel/Netlify: comando `npm run build`, pasta `dist`.

Se o domínio final não for `www.aquieriopreto.com.br`, troque em `src/config.ts` (`url`), `public/robots.txt` e `public/sitemap.xml`.

## A confirmar com o cliente

- **Crédito do rodapé**: `credit.url` em `src/config.ts` está vazio; com a URL da CMK Cogit preenchida, o crédito vira link.
- **Números**: "18 mil publicações" e "2.023 seguindo" foram lidos de um print do perfil; vale conferir. Os 480 mil habitantes são do Censo IBGE 2022.
- **Textos**: formatos de anúncio, passos e respostas do FAQ são propostas de texto, não condições comerciais. Ajustar com o time antes de publicar.
- **Logo**: a logo foi ampliada (super-resolução) a partir da foto de perfil de 150 px. O arquivo original em alta (ou vetor) melhora logo, favicons e a imagem de compartilhamento.
- **Clima**: o plano gratuito do Open-Meteo é para uso não comercial. Em produção comercial, usar o plano pago ou remover o chip (`[data-weather]` no hero). Se a API falhar, o chip simplesmente não aparece.

## Licenças

- Bricolage Grotesque: SIL Open Font License 1.1 (`public/fonts/OFL-Bricolage-Grotesque.txt`). A versão em `public/fonts` é um recorte (tamanho óptico de display, pesos 600–800, latim); para regenerar, veja `scripts/build-display-font.sh`.
- Inter: SIL Open Font License 1.1 (via `@fontsource-variable/inter`).
- GSAP: licença padrão "no charge" da GreenSock/Webflow, incluindo os plugins.
- Marca, logo e capivara: propriedade do Aqui é Rio Preto.
