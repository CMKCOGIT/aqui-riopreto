import { $$, gsap } from './gsap';

/** Botões que "puxam" levemente em direção ao cursor (só em mouse/trackpad). */
export function initMagnetic() {
  $$('[data-magnetic]').forEach((el) => {
    const strength = el.classList.contains('cta__button') ? 0.4 : 0.25;
    const x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' });
    const y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - (r.left + r.width / 2)) * strength);
      y((e.clientY - (r.top + r.height / 2)) * strength);
    });
    el.addEventListener('pointerleave', () => {
      gsap.to(el, { x: 0, y: 0, duration: 1, ease: 'elastic.out(1, 0.4)', overwrite: true });
    });
  });
}
