import { $, $$, ScrollTrigger } from './gsap';

/** Esconde ao descer, mostra ao subir; marca o link da seção ativa. */
export function initHeader() {
  const header = $('[data-header]');
  if (!header) return;
  let lastY = window.scrollY;

  const onScroll = () => {
    const y = window.scrollY;
    const delta = y - lastY;
    header.classList.toggle('is-scrolled', y > 40);
    if (document.documentElement.classList.contains('is-menu-open')) return;
    if (y > 160 && delta > 4) header.classList.add('is-hidden');
    else if (delta < -4 || y < 160) header.classList.remove('is-hidden');
    lastY = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Revela o header quando algo dentro dele recebe foco (navegação por teclado)
  header.addEventListener('focusin', () => header.classList.remove('is-hidden'));

  const links = $$<HTMLAnchorElement>('.nav__link');
  links.forEach((link) => {
    const id = link.getAttribute('href');
    const section = id ? $(id) : null;
    if (!section) return;
    ScrollTrigger.create({
      trigger: section,
      start: 'top 45%',
      end: 'bottom 45%',
      onToggle: ({ isActive }) => {
        link.classList.toggle('is-active', isActive);
        if (isActive) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      },
    });
  });
}
