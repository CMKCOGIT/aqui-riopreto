import { $$, gsap, ScrollTrigger } from './gsap';

/**
 * Faixas infinitas que aceleram com a velocidade do scroll e invertem
 * o sentido quando o usuário rola para cima.
 */
export function initMarquee() {
  const tweens = $$('[data-marquee]').map((band) => {
    const track = band.querySelector<HTMLElement>('.ticker__track')!;
    const dir = Number(band.dataset.marquee) || 1;
    const original = Array.from(track.children);
    // conjunto base precisa ser mais largo que a tela antes de duplicar (loop sem emenda)
    let guard = 0;
    while (track.scrollWidth < window.innerWidth * 1.25 && guard++ < 6) {
      original.forEach((n) => track.append(n.cloneNode(true)));
    }
    Array.from(track.children).forEach((n) => track.append(n.cloneNode(true)));

    const tween = gsap.fromTo(
      track,
      { xPercent: dir > 0 ? 0 : -50 },
      { xPercent: dir > 0 ? -50 : 0, duration: 40, ease: 'none', repeat: -1 },
    );
    // "folga" para poder tocar de trás pra frente sem bater no início
    tween.totalTime(tween.duration() * 500);
    return tween;
  });
  if (!tweens.length) return;

  const state = { speed: 1 };
  let settle: number | undefined;
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      const boost = gsap.utils.clamp(1, 5, 1 + Math.abs(self.getVelocity()) / 450);
      gsap.to(state, { speed: boost * self.direction, duration: 0.25, overwrite: true });
      window.clearTimeout(settle);
      settle = window.setTimeout(() => gsap.to(state, { speed: self.direction, duration: 1.4, ease: 'power2.out', overwrite: true }), 140);
    },
  });
  gsap.ticker.add(() => tweens.forEach((t) => t.timeScale(state.speed)));
}
