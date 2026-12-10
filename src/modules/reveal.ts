import { $$, gsap, SplitText } from './gsap';

export function initReveals() {
  // Títulos: linhas sobem de dentro de uma máscara
  $$('[data-reveal="lines"]').forEach((el) => {
    SplitText.create(el, {
      type: 'lines',
      mask: 'lines',
      linesClass: 'split-line',
      autoSplit: true,
      onSplit: (self) =>
        gsap.from(self.lines, {
          yPercent: 110,
          duration: 1.15,
          ease: 'expo.out',
          stagger: 0.09,
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        }),
    });
  });

  $$('[data-reveal="up"]').forEach((el) => {
    gsap.fromTo(
      el,
      { y: 48, opacity: 0 },
      { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } },
    );
  });

  $$('[data-reveal="stagger"]').forEach((el) => {
    gsap.fromTo(
      el.children,
      { y: 40, opacity: 0 },
      { y: 0, opacity: 1, duration: 1, ease: 'expo.out', stagger: 0.07, scrollTrigger: { trigger: el, start: 'top 88%', once: true } },
    );
  });

  // Manifesto: as palavras "acendem" conforme o scroll
  $$('[data-scrub-words]').forEach((el) => {
    SplitText.create(el, {
      type: 'words',
      wordsClass: 'word',
      autoSplit: true,
      onSplit: (self) =>
        gsap.fromTo(
          self.words,
          { opacity: 0.14 },
          {
            opacity: 1,
            ease: 'none',
            stagger: 0.1,
            scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 48%', scrub: true },
          },
        ),
    });
  });
}

/** Parallax simples: data-parallax="velocidade" (negativo sobe mais rápido), data-rotate opcional. */
export function initParallax() {
  $$('[data-parallax]').forEach((el) => {
    const speed = Number(el.dataset.parallax) || 0.5;
    const rot = Number(el.dataset.rotate) || 0;
    gsap.fromTo(
      el,
      { y: () => speed * -120, rotate: rot },
      {
        y: () => speed * 120,
        rotate: -rot / 2,
        ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
      },
    );
  });
}

/** Sem animação: garante tudo visível. */
export function showAll() {
  gsap.set('[data-reveal="up"], [data-reveal="stagger"] > *, [data-hero-fade]', { opacity: 1, clearProps: 'transform' });
}
