import { $, $$, gsap, finePointer } from './gsap';

/** Quebra o texto em .char, preservando os spans .ev (o E da marca vira um "char"). */
export function splitChars(el: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const walk = (node: Node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const ch of child.textContent ?? '') {
          if (!ch.trim()) {
            frag.append(ch);
            continue;
          }
          const span = document.createElement('span');
          span.className = 'char';
          span.textContent = ch;
          frag.append(span);
          out.push(span);
        }
        child.replaceWith(frag);
      } else if (child instanceof HTMLElement && child.classList.contains('ev')) {
        child.classList.add('char');
        out.push(child);
      } else {
        walk(child);
      }
    });
  };
  walk(el);
  return out;
}

export function prepareHero(animate: boolean) {
  const words = $$('.hero [data-split-chars]');
  const chars = words.flatMap(splitChars);
  const evs = $$('.hero__title .ev');
  const capy = $('[data-capy]');
  const figure = $('.capy__figure');
  const ring = $('.capy__ring');
  const fades = $$('.hero [data-hero-fade]');

  if (!animate) {
    gsap.set(fades, { opacity: 1 });
    return { play: () => gsap.timeline() };
  }

  // Estado inicial: letras abaixo da "linha de corte" de cada palavra
  gsap.set(words, { clipPath: 'inset(-0.6em -0.3em 0em -0.3em)' });
  gsap.set(chars, { yPercent: 115, rotate: 4 });
  gsap.set(evs, { '--ev-x': '0%' });
  gsap.set(figure, { scale: 0.3, rotate: -35, opacity: 0 });
  gsap.set(ring, { opacity: 0, scale: 0.6 });

  const play = () =>
    gsap
      .timeline({ defaults: { ease: 'expo.out' } })
      .to(chars, { yPercent: 0, rotate: 0, duration: 1.25, stagger: 0.045 })
      .set(words, { clipPath: 'none' })
      // a assinatura: a haste do E "entorta" em V
      .to(evs, { '--ev-x': '18%', duration: 0.9, ease: 'back.out(3)', stagger: 0.12 }, 0.75)
      .to(figure, { scale: 1, rotate: 0, opacity: 1, duration: 1.3, ease: 'elastic.out(1, 0.6)' }, 0.35)
      .to(ring, { opacity: 1, scale: 1, duration: 1.2 }, 0.6)
      .to(fades, { opacity: 1, y: 0, duration: 1, stagger: 0.08, startAt: { y: 24 } }, 0.55);

  // Inclinação da capivara seguindo o mouse
  if (capy && figure && finePointer) {
    const rx = gsap.quickTo(figure, 'rotationX', { duration: 0.8, ease: 'power3.out' });
    const ry = gsap.quickTo(figure, 'rotationY', { duration: 0.8, ease: 'power3.out' });
    const hero = $('.hero');
    gsap.set(figure, { transformPerspective: 600 });
    hero?.addEventListener('pointermove', (e) => {
      const r = capy.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / window.innerWidth;
      const dy = (e.clientY - (r.top + r.height / 2)) / window.innerHeight;
      ry(gsap.utils.clamp(-25, 25, dx * 40));
      rx(gsap.utils.clamp(-20, 20, -dy * 30));
    });
    hero?.addEventListener('pointerleave', () => {
      rx(0);
      ry(0);
    });
  }

  return { play };
}

/** Enquanto a próxima seção sobe por cima, o hero recua e escurece. */
export function heroScroll() {
  const inner = $('[data-hero]');
  const hero = $('.hero');
  if (!inner || !hero) return;
  gsap.to(inner, {
    scale: 0.9,
    yPercent: -6,
    opacity: 0.25,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
  });
  gsap.to('.capy__figure', {
    rotate: 25,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
  });
}
