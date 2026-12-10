import './styles/main.css';

import { site } from './config';
import { ScrollTrigger, reduceMotion, finePointer } from './modules/gsap';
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

const animate = !reduceMotion;

const fontsReady = () =>
  Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 2500))]);

async function boot() {
  // o bundle carregou: cancela o fallback de segurança do <head>
  window.clearTimeout(window.__arpFallback);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  const scroller = initSmoothScroll(animate);
  const intro = document.documentElement.classList.contains('is-intro');
  if (intro) scroller.stop();

  const menu = initMenu(scroller);
  initAnchors(scroller, menu.close);
  initHeader();
  initBriefing();
  initAccordion();
  void initWeather();

  const hero = prepareHero(animate);
  await fontsReady();

  if (animate) {
    initReveals();
    initParallax();
    heroScroll();
    initMarquee();
    initCounters();
    initStack();
    initSteps();
    initPhone();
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

  ScrollTrigger.refresh();
  // imagens tardias/fontes podem mudar alturas: recalcula quando tudo terminar de carregar
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });

  // abre direto numa seção se a URL tiver #hash
  if (location.hash && location.hash !== '#inicio') {
    const target = document.querySelector<HTMLElement>(location.hash);
    if (target) requestAnimationFrame(() => scroller.to(target, { immediate: true }));
  }
}

void boot();
