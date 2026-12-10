import { $, $$, gsap, reduceMotion } from './gsap';
import type { Scroller } from './smooth-scroll';

export function initMenu(scroller: Scroller) {
  const menu = $('[data-menu]');
  const toggle = $<HTMLButtonElement>('[data-menu-toggle]');
  if (!menu || !toggle) return { close: () => Promise.resolve() };

  const html = document.documentElement;
  const bg = $('.menu__bg', menu)!;
  const items = $$('.menu__t, .menu__n', menu);
  const foot = $$('.menu__foot > *, .menu__capy', menu);
  let open = false;

  const tl = gsap
    .timeline({ paused: true, defaults: { ease: 'expo.out' } })
    .set(menu, { visibility: 'visible' })
    .fromTo(bg, { clipPath: 'circle(0% at calc(100% - 3rem) 2.4rem)' }, { clipPath: 'circle(150% at calc(100% - 3rem) 2.4rem)', duration: 0.9, ease: 'expo.inOut' })
    .from(items, { yPercent: 110, opacity: 0, stagger: 0.035, duration: 0.9 }, '-=0.45')
    .from(foot, { y: 30, opacity: 0, stagger: 0.06, duration: 0.8 }, '-=0.7');

  const set = (state: boolean) => {
    open = state;
    html.classList.toggle('is-menu-open', state);
    toggle.setAttribute('aria-expanded', String(state));
    toggle.setAttribute('aria-label', state ? 'Fechar menu' : 'Abrir menu');
    menu.toggleAttribute('inert', !state);
    if (state) {
      scroller.stop();
      if (reduceMotion) tl.progress(1);
      else tl.timeScale(1).play();
      $<HTMLAnchorElement>('[data-menu-link]', menu)?.focus({ preventScroll: true });
      return Promise.resolve();
    }
    scroller.start();
    return new Promise<void>((resolve) => {
      if (reduceMotion) {
        tl.progress(0);
        resolve();
        return;
      }
      tl.timeScale(1.8).reverse();
      tl.eventCallback('onReverseComplete', () => {
        gsap.set(menu, { visibility: 'hidden' });
        resolve();
      });
    });
  };

  toggle.addEventListener('click', () => {
    void set(!open);
    if (open) return;
    toggle.focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) {
      void set(false);
      toggle.focus();
    }
  });
  window.matchMedia('(min-width: 1181px)').addEventListener('change', (e) => e.matches && open && void set(false));

  return { close: () => (open ? set(false) : Promise.resolve()), isOpen: () => open };
}
