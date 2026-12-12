import { $$, gsap } from './gsap';

export function initCounters() {
  const fmt = new Intl.NumberFormat('pt-BR');
  $$('[data-count]').forEach((el) => {
    if (!Number.isFinite(Number(el.dataset.count))) return;
    const state = { v: 0 };
    el.textContent = '0';
    gsap.to(state, {
      // lê na hora: o número pode ter sido atualizado pela API do Instagram
      v: () => Number(el.dataset.count),
      duration: 2,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      onUpdate: () => {
        el.textContent = fmt.format(Math.round(state.v));
      },
      onComplete: () => {
        el.dataset.counted = '1';
        el.textContent = fmt.format(Number(el.dataset.count));
      },
    });
  });
}
