import { $$, gsap } from './gsap';

export function initCounters() {
  const fmt = new Intl.NumberFormat('pt-BR');
  $$('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count);
    if (!Number.isFinite(target)) return;
    const state = { v: 0 };
    el.textContent = '0';
    gsap.to(state, {
      v: target,
      duration: 2,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      onUpdate: () => {
        el.textContent = fmt.format(Math.round(state.v));
      },
    });
  });
}
