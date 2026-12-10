import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './gsap';

export type Scroller = {
  lenis: Lenis | null;
  to: (target: string | HTMLElement | number, opts?: { offset?: number; immediate?: boolean }) => void;
  stop: () => void;
  start: () => void;
};

/** Lenis sincronizado com o ticker do GSAP (um único rAF para tudo). */
export function initSmoothScroll(enabled: boolean): Scroller {
  if (!enabled) {
    return {
      lenis: null,
      to: (target, opts) => {
        const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
        const y = typeof el === 'number' ? el : el ? el.getBoundingClientRect().top + window.scrollY + (opts?.offset ?? 0) : 0;
        window.scrollTo({ top: y, behavior: opts?.immediate ? 'auto' : 'smooth' });
      },
      stop: () => document.documentElement.style.setProperty('overflow', 'hidden'),
      start: () => document.documentElement.style.removeProperty('overflow'),
    };
  }

  const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  return {
    lenis,
    to: (target, opts) =>
      lenis.scrollTo(target, { offset: opts?.offset ?? 0, immediate: opts?.immediate, duration: 1.4, easing: (t) => 1 - Math.pow(1 - t, 4) }),
    stop: () => lenis.stop(),
    start: () => lenis.start(),
  };
}
