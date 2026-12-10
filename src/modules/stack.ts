import { $$, gsap } from './gsap';

/**
 * "A tela sobe": a seção marcada com [data-stack] fica presa quando seu fim
 * chega ao fim da tela, e a próxima sobe por cima dela, enquanto ela recua e escurece.
 */
export function initStack() {
  const mm = gsap.matchMedia();
  mm.add('(min-width: 768px) and (min-height: 560px)', () => {
    $$('[data-stack]').forEach((panel) => {
      const content = panel.querySelector<HTMLElement>(':scope > .container');
      const shade = document.createElement('div');
      shade.className = 'panel__shade';
      shade.setAttribute('aria-hidden', 'true');
      panel.append(shade);

      const start = () => (panel.offsetHeight > window.innerHeight ? 'bottom bottom' : 'top top');
      const end = () => `+=${window.innerHeight}`;

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: panel,
          start,
          end,
          pin: true,
          pinSpacing: false,
          scrub: true,
          invalidateOnRefresh: true,
        },
      });
      tl.to(shade, { opacity: 0.4, ease: 'none' }, 0);
      if (content) tl.to(content, { scale: 0.94, yPercent: 2, transformOrigin: '50% 100%', ease: 'none' }, 0);

      return () => shade.remove();
    });
  });
}
