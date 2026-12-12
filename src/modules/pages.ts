import { $, $$, gsap, ScrollTrigger } from './gsap';
import { splitChars } from './hero';

/** Página atual: marca o link do menu/cabeçalho/paginação (aria-current). */
export function markCurrentNav() {
  const page = document.body.dataset.page === 'materia' ? 'acontece' : document.body.dataset.page;
  $$<HTMLAnchorElement>('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === page;
    a.classList.toggle('is-active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

/**
 * Cabeçalho das páginas internas: a palavra sobe letra a letra (como no hero da home),
 * a capivara entra girando e, no scroll, o bloco recua enquanto o conteúdo sobe por cima.
 */
export function preparePageHero(animate: boolean) {
  const hero = $('.phero');
  if (!hero) return { play: () => {} };
  const words = $$('[data-split-chars]', hero);
  const chars = words.flatMap(splitChars);
  const fades = $$('[data-hero-fade]', hero);
  const capy = $('[data-phero-capy]', hero);
  if (!animate) {
    gsap.set(fades, { opacity: 1 });
    return { play: () => {} };
  }
  gsap.set(words, { clipPath: 'inset(-0.6em -0.3em 0em -0.3em)' });
  gsap.set(chars, { yPercent: 115, rotate: 4 });
  gsap.set(capy, { scale: 0.4, rotate: -40, opacity: 0 });

  const play = () =>
    gsap
      .timeline({ defaults: { ease: 'expo.out' } })
      .to(chars, { yPercent: 0, rotate: 0, duration: 1.15, stagger: 0.04 })
      .set(words, { clipPath: 'none' })
      .to(fades, { opacity: 1, y: 0, duration: 0.9, stagger: 0.07, startAt: { y: 20 } }, 0.2)
      .to(capy, { scale: 1, rotate: -12, opacity: 1, duration: 1.3, ease: 'elastic.out(1, 0.6)' }, 0.3);
  return { play };
}

export function pageHeroScroll() {
  const hero = $('.phero');
  const inner = $('[data-phero]');
  if (!hero || !inner) return;
  gsap.to(inner, {
    scale: 0.92,
    yPercent: -8,
    opacity: 0.2,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
  });
  const capy = $('[data-phero-capy]', hero);
  if (capy)
    gsap.to(capy, {
      yPercent: -40,
      rotate: 18,
      ease: 'none',
      scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
    });
}

/** Rodapé de paginação: a palavra da próxima página "puxa" o leitor conforme o scroll. */
export function initPager() {
  const pager = $('[data-pager]');
  const word = $('[data-pager-word]', pager ?? undefined);
  if (!pager || !word) return;
  gsap.fromTo(
    word,
    { xPercent: 18, opacity: 0.25 },
    { xPercent: 0, opacity: 1, ease: 'none', scrollTrigger: { trigger: pager, start: 'top bottom', end: 'center 60%', scrub: true } },
  );
  ScrollTrigger.refresh();
}
