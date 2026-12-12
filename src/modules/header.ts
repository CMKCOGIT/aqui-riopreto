import { $ } from './gsap';

/** Esconde ao descer, mostra ao subir (a faixa "Agora" acompanha o cabeçalho). */
export function initHeader() {
  const header = $('[data-header]');
  if (!header) return;
  const alert = $('[data-alert]');
  let lastY = window.scrollY;

  const setHidden = (on: boolean) => {
    header.classList.toggle('is-hidden', on);
    alert?.classList.toggle('is-hidden', on);
  };

  const onScroll = () => {
    const y = window.scrollY;
    const delta = y - lastY;
    header.classList.toggle('is-scrolled', y > 40);
    if (document.documentElement.classList.contains('is-menu-open')) return;
    if (y > 160 && delta > 4) setHidden(true);
    else if (delta < -4 || y < 160) setHidden(false);
    lastY = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Revela o header quando algo dentro dele recebe foco (navegação por teclado)
  header.addEventListener('focusin', () => setHidden(false));
  alert?.addEventListener('focusin', () => setHidden(false));
}
