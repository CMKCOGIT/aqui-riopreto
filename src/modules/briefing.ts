import { $, gsap, reduceMotion } from './gsap';
import { waLink } from '../config';

const listPt = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;

/** Monta a mensagem do WhatsApp em tempo real a partir das escolhas do anunciante. */
export function buildMessage(data: { goal: string; formats: string[]; name: string; company: string }) {
  const name = data.name.trim();
  const company = data.company.trim();
  let intro = '';
  if (name && company) intro = `Sou ${name}, da ${company}.`;
  else if (name) intro = `Sou ${name}.`;
  else if (company) intro = `Falo pela ${company}.`;

  const want = `Vim pelo site e quero divulgar ${data.goal}${data.formats.length ? ` com ${listPt(data.formats)}` : ''}.`;
  return ['Olá, Aqui é Rio Preto!', [intro, want].filter(Boolean).join(' '), 'Pode me passar as opções e os valores?'].join('\n\n');
}

export function initBriefing() {
  const form = $<HTMLFormElement>('[data-briefing-form]');
  const text = $('[data-briefing-text]');
  const send = $<HTMLAnchorElement>('[data-briefing-send]');
  const time = $('[data-briefing-time]');
  const bubble = text?.closest<HTMLElement>('.wa__bubble');
  if (!form || !text || !send) return;

  const clock = () => {
    if (time) time.textContent = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date());
  };

  let last = '';
  const update = () => {
    const fd = new FormData(form);
    const message = buildMessage({
      goal: String(fd.get('goal') ?? 'meu negócio'),
      formats: fd.getAll('format').map(String),
      name: String(fd.get('name') ?? ''),
      company: String(fd.get('company') ?? ''),
    });
    if (message === last) return;
    last = message;
    text.textContent = message;
    send.href = waLink(message);
    clock();
    if (bubble && !reduceMotion) gsap.fromTo(bubble, { scale: 0.97 }, { scale: 1, duration: 0.5, ease: 'back.out(3)', overwrite: true });
  };

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  update();
}
