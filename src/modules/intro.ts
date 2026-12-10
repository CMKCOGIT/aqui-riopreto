import { $, $$, gsap } from './gsap';

/**
 * Preloader curto (só na primeira visita da sessão): a capivara entra, o nome sobe,
 * o contador vai até 379 mil e o painel sobe revelando o site.
 * Resolve um pouco antes do fim, para o hero começar a animar por baixo da cortina.
 */
export function runIntro(followers: number): Promise<void> {
  const html = document.documentElement;
  const pre = $('.preloader');
  if (!pre || !html.classList.contains('is-intro')) return Promise.resolve();

  const panel = $('.preloader__panel', pre)!;
  const capy = $('.preloader__capy', pre);
  const words = $$('.preloader__line > span', pre);
  const evs = $$('.ev', pre);
  const count = $('[data-preload-count]', pre);
  const counter = { v: 0 };

  return new Promise((resolve) => {
    gsap.set(evs, { '--ev-x': '0%' });
    gsap
      .timeline({ defaults: { ease: 'expo.out' } })
      .from(capy, { scale: 0, rotate: -40, duration: 1, ease: 'back.out(2)' })
      .from(words, { yPercent: 120, duration: 0.9, stagger: 0.07 }, 0.15)
      .to(evs, { '--ev-x': '18%', duration: 0.6, ease: 'back.out(3)' }, 0.75)
      .to(
        counter,
        {
          v: followers,
          duration: 1.1,
          ease: 'power2.inOut',
          onUpdate: () => {
            if (count) count.textContent = String(Math.round(counter.v)).padStart(3, '0');
          },
        },
        0.1,
      )
      .to(panel, { yPercent: -100, borderBottomLeftRadius: '50% 14vh', borderBottomRightRadius: '50% 14vh', duration: 1.05, ease: 'expo.inOut' }, '+=0.15')
      .add(() => resolve(), '-=0.6')
      .add(() => {
        html.classList.remove('is-intro');
        try {
          sessionStorage.setItem('arp:intro', '1');
        } catch {
          /* modo privado */
        }
      });
  });
}
