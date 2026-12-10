import { $$, gsap, reduceMotion } from './gsap';

/** <details> nativos (funcionam sem JS) com abertura/fechamento animados e exclusivos. */
export function initAccordion() {
  const items = $$<HTMLDetailsElement>('[data-accordion] details');

  const close = (d: HTMLDetailsElement) => {
    const body = d.querySelector<HTMLElement>('.qa__a');
    if (!body || reduceMotion) {
      d.open = false;
      return;
    }
    gsap.to(body, { height: 0, duration: 0.45, ease: 'power3.inOut', onComplete: () => {
      d.open = false;
      gsap.set(body, { clearProps: 'height' });
    } });
    d.classList.remove('is-open');
  };

  const open = (d: HTMLDetailsElement) => {
    d.open = true;
    const body = d.querySelector<HTMLElement>('.qa__a');
    if (!body || reduceMotion) return;
    gsap.fromTo(body, { height: 0 }, { height: 'auto', duration: 0.55, ease: 'power3.out', clearProps: 'height' });
  };

  items.forEach((d) => {
    d.querySelector('summary')?.addEventListener('click', (e) => {
      e.preventDefault();
      if (d.open) close(d);
      else {
        items.filter((o) => o !== d && o.open).forEach(close);
        open(d);
      }
    });
  });
}
