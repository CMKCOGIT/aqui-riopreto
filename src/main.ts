import './styles/main.css';

import { site } from './config';
import { $, ScrollTrigger, reduceMotion, finePointer } from './modules/gsap';
import { initSmoothScroll } from './modules/smooth-scroll';
import { initHeader } from './modules/header';
import { initMenu } from './modules/menu';
import { initAnchors } from './modules/anchors';
import { prepareHero, heroScroll } from './modules/hero';
import { runIntro } from './modules/intro';
import { initReveals, initParallax, showAll } from './modules/reveal';
import { initMarquee } from './modules/marquee';
import { initCounters } from './modules/counters';
import { initPillars } from './modules/pillars';
import { initStack } from './modules/stack';
import { initSteps } from './modules/steps';
import { initPhone } from './modules/phone';
import { initMagnetic } from './modules/magnetic';
import { initBriefing } from './modules/briefing';
import { initWeather } from './modules/weather';
import { initAccordion } from './modules/accordion';
import { initFooter } from './modules/footer';
import { initStats } from './modules/stats';
import { markCurrentNav, preparePageHero, pageHeroScroll, initPager } from './modules/pages';
import { initAlert } from './news/alert';
import { initNews } from './news/feed';
import { initArticle } from './news/article';

const animate = !reduceMotion;

const fontsReady = () =>
  Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 2500))]);

/** Página pré-carregada (speculation rules) só anima quando o visitante realmente chega nela. */
const whenVisible = () =>
  new Promise<void>((resolve) => {
    const doc = document as Document & { prerendering?: boolean };
    if (doc.prerendering) doc.addEventListener('prerenderingchange', () => resolve(), { once: true });
    else resolve();
  });

async function boot() {
  // o bundle carregou: cancela o fallback de segurança do <head>
  window.clearTimeout(window.__arpFallback);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  const scroller = initSmoothScroll(animate);
  const intro = document.documentElement.classList.contains('is-intro');
  if (intro) scroller.stop();

  markCurrentNav();
  const menu = initMenu(scroller);
  initAnchors(scroller, menu.close);
  initHeader();
  initBriefing();
  initAccordion();
  void initAlert();
  void initWeather();
  void initStats();
  initNews();
  void initArticle();

  const hero = prepareHero(animate);
  const pageHero = preparePageHero(animate);
  await Promise.all([fontsReady(), whenVisible()]);

  if (animate) {
    initReveals();
    initParallax();
    if ($('.hero')) heroScroll();
    pageHeroScroll();
    initMarquee();
    initCounters();
    initStack();
    initSteps();
    initPhone();
    initPager();
    initFooter();
    if (finePointer) initMagnetic();
  } else {
    showAll();
  }
  initPillars(animate);
  // triggers criados fora da ordem do DOM: ordena para que pins acima sejam calculados primeiro
  ScrollTrigger.sort();

  await runIntro(site.stats.followers);
  scroller.start();
  hero.play();
  pageHero.play();

  ScrollTrigger.refresh();
  // imagens tardias/fontes podem mudar alturas: recalcula quando tudo terminar de carregar
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });

  // abre direto numa seção se a URL tiver #hash
  if (location.hash && location.hash !== '#topo') {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) requestAnimationFrame(() => scroller.to(target, { immediate: true, offset: location.hash === '#briefing' ? -100 : 0 }));
  }
}

void boot();
