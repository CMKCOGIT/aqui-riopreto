import { $, $$, gsap, finePointer } from './gsap';

/** O celular gira levemente e o feed rola junto com a página. */
export function initPhone() {
  const phone = $('[data-phone]');
  const feed = $('[data-phone-feed]');
  const section = $('#instagram');
  if (!phone || !feed || !section) return;

  gsap.set(phone, { transformPerspective: 1400 });
  gsap.fromTo(
    phone,
    { rotateY: -22, rotateX: 10, rotateZ: -3, y: 80 },
    {
      rotateY: 10,
      rotateX: -4,
      rotateZ: 2,
      y: -40,
      ease: 'none',
      scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: 1 },
    },
  );

  const screen = feed.closest<HTMLElement>('.phone__screen');
  gsap.to(feed, {
    y: () => -(feed.scrollHeight - (screen?.clientHeight ?? 600) * 0.82),
    ease: 'none',
    scrollTrigger: { trigger: section, start: 'top 70%', end: 'bottom 30%', scrub: 1.2, invalidateOnRefresh: true },
  });

  $$('.float-tag', section).forEach((tag, i) => {
    gsap.fromTo(
      tag,
      { y: 60 * (i + 1) },
      { y: -40 * (i + 1), ease: 'none', scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  });

  if (finePointer) {
    const stage = $('.insta__stage', section);
    const frame = $('.phone__frame', section);
    if (!stage || !frame) return;
    const rx = gsap.quickTo(frame, 'rotationX', { duration: 0.9 });
    const ry = gsap.quickTo(frame, 'rotationY', { duration: 0.9 });
    stage.addEventListener('pointermove', (e) => {
      const r = stage.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 14);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 10);
    });
    stage.addEventListener('pointerleave', () => {
      rx(0);
      ry(0);
    });
  }
}
