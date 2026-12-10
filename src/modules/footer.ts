import { $, $$, gsap } from './gsap';

/** O rodapé é revelado por baixo da página; o letreiro sobe enquanto isso. */
export function initFooter() {
  const page = $('.page');
  const footer = $('.footer');
  const word = $('[data-footer-word]');
  if (!page || !footer || !word) return;

  const evs = $$('.ev', word);
  const span = () => Math.min(footer.offsetHeight, window.innerHeight);

  gsap
    .timeline({
      scrollTrigger: {
        trigger: page,
        start: 'bottom bottom',
        end: () => `+=${span()}`,
        scrub: true,
        invalidateOnRefresh: true,
      },
    })
    .fromTo('.footer__inner', { yPercent: -18 }, { yPercent: 0, ease: 'none' }, 0)
    .fromTo(word.children, { yPercent: 70 }, { yPercent: 0, ease: 'none', stagger: 0.05 }, 0)
    .fromTo(evs, { '--ev-x': '0%' }, { '--ev-x': '18%', ease: 'none' }, 0.3);
}
