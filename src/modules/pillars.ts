import { $, $$, gsap, ScrollTrigger } from './gsap';

/**
 * Desktop: a seção fica presa e o scroll vertical move os cards na horizontal.
 * Mobile/tablet (ou movimento reduzido): carrossel nativo com scroll-snap.
 */
export function initPillars(animate: boolean) {
  const section = $('[data-pillars]');
  const viewport = $('[data-pillars-viewport]');
  const track = $('[data-pillars-track]');
  const bar = $('[data-pillars-bar]');
  if (!section || !viewport || !track || !bar) return;

  const setBar = (p: number) => gsap.set(bar, { scaleX: 0.12 + p * 0.88 });
  const nativeProgress = () => {
    const max = viewport.scrollWidth - viewport.clientWidth;
    setBar(max > 0 ? viewport.scrollLeft / max : 1);
  };

  const mm = gsap.matchMedia();
  mm.add(
    { desktop: '(min-width: 1024px) and (min-height: 600px)', other: '(max-width: 1023px), (max-height: 599px)' },
    (ctx) => {
      const { desktop } = ctx.conditions as { desktop: boolean };
      if (desktop && animate) {
        section.classList.add('is-pinned-x');
        const distance = () => track.scrollWidth - viewport.clientWidth;
        const tween = gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.8,
            invalidateOnRefresh: true,
            anticipatePin: 1,
            onUpdate: (self) => setBar(self.progress),
          },
        });
        // cada card entra levemente girado e "assenta" ao chegar no centro
        $$('.pillar', track).forEach((card) => {
          gsap.fromTo(
            card,
            { rotate: 5, y: 60 },
            {
              rotate: 0,
              y: 0,
              ease: 'none',
              scrollTrigger: { trigger: card, containerAnimation: tween, start: 'left right', end: 'center center', scrub: true },
            },
          );
        });
        return () => section.classList.remove('is-pinned-x');
      }
      viewport.addEventListener('scroll', nativeProgress, { passive: true });
      nativeProgress();
      return () => viewport.removeEventListener('scroll', nativeProgress);
    },
  );

  // Teclado no carrossel nativo
  viewport.addEventListener('keydown', (e) => {
    if (section.classList.contains('is-pinned-x')) return;
    const step = (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? 300;
    if (e.key === 'ArrowRight') viewport.scrollBy({ left: step, behavior: 'smooth' });
    if (e.key === 'ArrowLeft') viewport.scrollBy({ left: -step, behavior: 'smooth' });
  });

  ScrollTrigger.addEventListener('refreshInit', () => gsap.set(track, { clearProps: 'x' }));
}
