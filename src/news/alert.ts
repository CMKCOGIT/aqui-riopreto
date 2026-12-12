import { $, gsap, reduceMotion, ScrollTrigger } from '../modules/gsap';
import { fetchUrgent, supabaseReady } from './api';
import { articleUrl } from './format';

const CACHE = 'arp:alert';
const OFF = 'arp:alert-off';
const TTL = 2 * 60 * 1000;

type Alert = { slug: string; title: string } | null;

const read = <T>(k: string): T | null => {
  try {
    return JSON.parse(sessionStorage.getItem(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const write = (k: string, v: unknown) => {
  try {
    sessionStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  } catch {
    /* modo privado */
  }
};

/**
 * Faixa vermelha "AGORA": aparece em todas as páginas quando há matéria marcada como urgente.
 * Fica em cache por 2 min na sessão (sem piscar entre páginas) e pode ser fechada.
 */
export async function initAlert() {
  const bar = $('[data-alert]');
  if (!bar || !supabaseReady) return;
  const html = document.documentElement;
  const link = $<HTMLAnchorElement>('[data-alert-link]', bar)!;
  const title = $('[data-alert-title]', bar)!;

  const show = (a: NonNullable<Alert>, animate: boolean) => {
    if (sessionStorage.getItem(OFF) === a.slug) return hide(false);
    link.href = articleUrl(a.slug);
    title.textContent = a.title;
    bar.hidden = false;
    if (location.pathname.startsWith(articleUrl(a.slug))) link.setAttribute('aria-current', 'page');
    const was = html.classList.contains('has-alert');
    html.classList.add('has-alert');
    if (animate && !was && !reduceMotion) gsap.from(bar, { yPercent: -100, duration: 0.7, ease: 'expo.out' });
    if (!was) ScrollTrigger.refresh();
  };
  const hide = (animate: boolean) => {
    const done = () => {
      bar.hidden = true;
      html.classList.remove('has-alert');
      ScrollTrigger.refresh();
    };
    if (animate && !reduceMotion && !bar.hidden) gsap.to(bar, { yPercent: -100, duration: 0.4, ease: 'power2.in', onComplete: done, clearProps: 'transform' });
    else done();
  };

  $('[data-alert-close]', bar)?.addEventListener('click', () => {
    const cached = read<{ at: number; alert: Alert }>(CACHE);
    if (cached?.alert) write(OFF, cached.alert.slug);
    hide(true);
  });

  const cached = read<{ at: number; alert: Alert }>(CACHE);
  if (cached?.alert) show(cached.alert, false);
  if (cached && Date.now() - cached.at < TTL) {
    if (!cached.alert) hide(false);
    return;
  }
  try {
    const alert = await fetchUrgent();
    write(CACHE, { at: Date.now(), alert, slug: alert?.slug });
    if (alert) show(alert, true);
    else hide(false);
  } catch {
    if (!cached?.alert) hide(false);
  }
}
