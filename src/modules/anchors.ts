import type { Scroller } from './smooth-scroll';

/** Links internos rolam com o Lenis (e fecham o menu antes). */
export function initAnchors(scroller: Scroller, closeMenu: () => Promise<void>) {
  document.addEventListener('click', async (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    const target = hash === '#inicio' ? 0 : document.querySelector<HTMLElement>(hash);
    if (target === null) return;
    e.preventDefault();
    await closeMenu();
    scroller.to(target, { offset: hash === '#briefing' ? -100 : 0 });
    history.replaceState(null, '', hash);
    // move o foco para a seção (acessibilidade), sem pular o scroll
    if (target instanceof HTMLElement) {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  });
}
