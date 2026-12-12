import { $, $$, gsap, finePointer, ScrollTrigger } from './gsap';
import { fetchFeed, supabaseReady } from '../news/api';
import { articleUrl } from '../news/format';
import { safeUrl } from '../lib/sanitize';

/** Os primeiros quadradinhos do feed do celular viram as capas das últimas matérias. */
async function fillTiles(list: HTMLElement) {
  if (!supabaseReady) return;
  try {
    const { data } = await fetchFeed({ limit: 8 });
    const withCover = data.filter((i) => safeUrl(i.cover_url, false)).slice(0, 5);
    const tiles = $$('.tile:not(.tile--brand)', list);
    withCover.forEach((item, i) => {
      const tile = tiles[i];
      if (!tile) return;
      const img = document.createElement('img');
      img.src = safeUrl(item.cover_url, false)!;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('load', () => tile.classList.add('tile--photo'), { once: true });
      tile.querySelector('b')!.textContent = item.title;
      tile.prepend(img);
      tile.dataset.href = articleUrl(item.slug);
    });
  } catch {
    /* mantém os quadradinhos ilustrativos */
  }
}

/** "Falta você": no meio da seção, o botão vira "Seguindo", corações sobem e chega a notificação. */
function followMoment(section: HTMLElement) {
  const follow = $('[data-phone-follow]', section);
  const toast = $('[data-phone-toast]', section);
  const hearts = $$('[data-phone-hearts] i', section);
  if (!follow || !toast) return;
  gsap.set(toast, { yPercent: -140, opacity: 0 });
  let hideTimer: number | undefined;
  const on = () => {
    follow.classList.add('is-following');
    gsap.fromTo(follow, { scale: 0.9 }, { scale: 1, duration: 0.6, ease: 'back.out(4)' });
    gsap.to(toast, { yPercent: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => gsap.to(toast, { yPercent: -140, opacity: 0, duration: 0.6, ease: 'power2.in' }), 2800);
    hearts.forEach((h, i) =>
      gsap.fromTo(
        h,
        { y: 0, x: 0, scale: 0.4, opacity: 0 },
        {
          y: -gsap.utils.random(140, 260),
          x: gsap.utils.random(-40, 40),
          rotate: gsap.utils.random(-30, 30),
          scale: gsap.utils.random(0.8, 1.3),
          opacity: 1,
          duration: 1.6,
          delay: i * 0.08,
          ease: 'power2.out',
          onComplete: () => void gsap.to(h, { opacity: 0, duration: 0.4 }),
        },
      ),
    );
  };
  const off = () => {
    follow.classList.remove('is-following');
    window.clearTimeout(hideTimer);
    gsap.to(toast, { yPercent: -140, opacity: 0, duration: 0.3 });
  };
  ScrollTrigger.create({ trigger: section, start: 'top 30%', onEnter: on, onLeaveBack: off });
}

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

  followMoment(section);
  const tiles = $('[data-phone-tiles]', section);
  if (tiles) ScrollTrigger.create({ trigger: section, start: 'top bottom+=600', once: true, onEnter: () => void fillTiles(tiles) });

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
