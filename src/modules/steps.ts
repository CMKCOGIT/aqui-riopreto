import { $$, gsap } from './gsap';

/** Cards "sticky" que se empilham: o de trás encolhe quando o próximo chega. */
export function initSteps() {
  const steps = $$('[data-step]');
  steps.forEach((step, i) => {
    const next = steps[i + 1];
    const card = step.querySelector<HTMLElement>('.step__card');
    if (!next || !card) return;
    gsap.to(card, {
      scale: 0.9 + i * 0.025,
      '--dim': 0.5,
      ease: 'none',
      scrollTrigger: { trigger: next, start: 'top bottom', end: 'top 35%', scrub: true },
    });
  });
}
