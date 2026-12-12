import { $ } from './gsap';
import { site } from '../config';

type Current = { temperature_2m: number; weather_code: number; is_day: number };

const CACHE_KEY = 'arp:weather';
const TTL = 15 * 60 * 1000;

const describe = (code: number, day: boolean) => {
  if (code === 0) return { icon: day ? 'i-sun' : 'i-moon', label: 'céu limpo' };
  if (code <= 2) return { icon: day ? 'i-sun' : 'i-moon', label: 'poucas nuvens' };
  if (code === 3 || code === 45 || code === 48) return { icon: 'i-cloud', label: 'nublado' };
  if (code >= 95) return { icon: 'i-storm', label: 'tempestade' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { icon: 'i-rain', label: 'chuva' };
  return { icon: 'i-cloud', label: 'nublado' };
};

const mood = (t: number) => {
  if (t >= 36) return 'Rio Preto sendo Rio Preto';
  if (t >= 31) return 'calorzinho básico';
  if (t >= 25) return 'agradável (pra Rio Preto)';
  if (t >= 19) return 'fresquinho';
  return 'frio raro, aproveita';
};

const withTimeout = async (url: string, ms = 5000) => {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    return res.ok ? ((await res.json()) as { current?: Current }) : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
};

/** 1º: nossa função /api/clima (cache de 15 min na Vercel; a chave opcional fica no servidor). */
const fromProxy = async () => (await withTimeout('/api/clima', 4000))?.current ?? null;

/** Plano B: Open-Meteo direto do navegador (gratuito, sem chave). */
const fromOpenMeteo = async () => {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(site.city.lat),
    longitude: String(site.city.lon),
    current: 'temperature_2m,weather_code,is_day',
    timezone: site.city.tz,
  }).toString();
  return (await withTimeout(url.toString()))?.current ?? null;
};

/**
 * Temperatura ao vivo de Rio Preto (Open-Meteo).
 * Falhou ou demorou? O selo simplesmente não aparece.
 */
export async function initWeather() {
  const chip = $('[data-weather]');
  if (!chip) return;

  let data: Current | null = null;
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? 'null') as { at: number; data: Current } | null;
    if (cached && Date.now() - cached.at < TTL) data = cached.data;
  } catch {
    /* sem cache */
  }

  if (!data) {
    data = (await fromProxy()) ?? (await fromOpenMeteo());
    if (data) {
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }));
      } catch {
        /* ok */
      }
    }
  }
  if (!data || typeof data.temperature_2m !== 'number') return;

  const t = Math.round(data.temperature_2m);
  const { icon, label } = describe(data.weather_code, data.is_day === 1);
  $('[data-weather-temp]', chip)!.textContent = `${t}°C`;
  $('[data-weather-note]', chip)!.textContent = mood(t);
  $('[data-weather-icon]', chip)?.setAttribute('href', `#${icon}`);
  chip.setAttribute('aria-label', `Rio Preto agora: ${t} graus, ${label}`);
  chip.title = label;
  chip.hidden = false;
}
