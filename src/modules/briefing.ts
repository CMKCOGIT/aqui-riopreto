import { $, $$, gsap, reduceMotion } from './gsap';
import { waLink } from '../config';

export type BriefingData = {
  goal: string;
  goalOther: string;
  formats: string[];
  formatOther: string;
  when: string;
  whenDate: string;
  material: string;
  segment: string;
  segmentOther: string;
  name: string;
  company: string;
  instagram: string;
};

const listPt = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;

const brDate = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

const handle = (v: string) => v.trim().replace(/^@+/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '');

/** Monta a mensagem do WhatsApp a partir das escolhas (só entra o que foi respondido). */
export function buildMessage(d: BriefingData) {
  const name = d.name.trim();
  const company = d.company.trim();
  const ig = handle(d.instagram);
  let intro = '';
  if (name && company) intro = `Sou ${name}, da ${company}`;
  else if (name) intro = `Sou ${name}`;
  else if (company) intro = `Falo pela ${company}`;
  if (intro && ig) intro += ` (@${ig})`;
  else if (ig) intro = `Falo pelo @${ig}`;
  if (intro) intro += '.';

  const goal = d.goal === 'outro' ? d.goalOther.trim() || 'outra coisa' : d.goal || 'meu negócio';
  const formats = d.formats
    .map((f) => (f === 'outro' ? d.formatOther.trim() : f))
    .filter((f): f is string => Boolean(f) && f !== 'sugestão de vocês');
  const wantsSuggestion = d.formats.includes('sugestão de vocês');
  let want = `Vim pelo site e quero divulgar ${goal}`;
  if (formats.length) want += ` com ${listPt(formats)}`;
  want += '.';
  if (wantsSuggestion) want += ' Aceito sugestão de formato.';

  const details: string[] = [];
  const segment = d.segment === 'outro' ? d.segmentOther.trim() : d.segment;
  if (segment) details.push(`• Ramo: ${segment}`);
  const when = d.when === 'data' ? (brDate(d.whenDate) ? `para ${brDate(d.whenDate)}` : '') : d.when;
  if (when) details.push(`• Quando: ${when}`);
  if (d.material) details.push(`• Material: ${d.material}`);

  return [
    'Olá, Aqui é Rio Preto!',
    [intro, want].filter(Boolean).join('\n'),
    details.join('\n'),
    'Pode me passar as opções e os valores?',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function initBriefing() {
  const form = $<HTMLFormElement>('[data-briefing-form]');
  const text = $<HTMLTextAreaElement>('[data-briefing-text]');
  const send = $<HTMLAnchorElement>('[data-briefing-send]');
  if (!form || !text || !send) return;
  const time = $('[data-briefing-time]');
  const reset = $<HTMLButtonElement>('[data-briefing-reset]');
  const hint = $('[data-briefing-hint]');
  const progress = $('[data-briefing-progress]');
  const bubble = text.closest<HTMLElement>('.wa__bubble');
  const hintDefault = hint?.innerHTML ?? '';
  let edited = false;
  let last = '';

  const read = (): BriefingData => {
    const fd = new FormData(form);
    const s = (k: string) => String(fd.get(k) ?? '');
    return {
      goal: s('goal'),
      goalOther: s('goal_other'),
      formats: fd.getAll('format').map(String),
      formatOther: s('format_other'),
      when: s('when'),
      whenDate: s('when_date'),
      material: s('material'),
      segment: s('segment'),
      segmentOther: s('segment_other'),
      name: s('name'),
      company: s('company'),
      instagram: s('instagram'),
    };
  };

  const grow = () => {
    text.style.height = 'auto';
    text.style.height = `${text.scrollHeight}px`;
  };
  const clock = () => {
    if (time) time.textContent = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date());
  };
  const syncLink = () => {
    const msg = text.value.trim() || buildMessage(read());
    send.href = waLink(msg);
  };

  /** "Outro" (e "Data específica") revelam o campo de texto correspondente. */
  const syncOthers = (focusName?: string) => {
    $$<HTMLElement>('[data-other-for]', form).forEach((field) => {
      const name = field.dataset.otherFor!;
      const control = form.elements.namedItem(name);
      let on = false;
      if (control instanceof HTMLSelectElement) on = control.value === 'outro';
      else on = $$<HTMLInputElement>(`input[name="${name}"][data-other]`, form).some((i) => i.checked);
      if (field.hidden === !on) return;
      field.hidden = !on;
      const input = field.querySelector<HTMLInputElement>('input');
      if (on && input && focusName === name) {
        if (!reduceMotion) gsap.from(field, { height: 0, opacity: 0, duration: 0.45, ease: 'power3.out', clearProps: 'all' });
        input.focus({ preventScroll: true });
      }
    });
  };

  const answered = (d: BriefingData) =>
    [d.goal, d.formats.length, d.when || d.whenDate, d.material, d.segment, d.name || d.company || d.instagram].filter(Boolean).length;

  const update = (e?: Event) => {
    const target = e?.target as HTMLInputElement | HTMLSelectElement | undefined;
    syncOthers(target?.name);
    const data = read();
    if (progress) progress.textContent = String(answered(data));
    if (edited) return syncLink();
    const message = buildMessage(data);
    if (message === last) return;
    last = message;
    text.value = message;
    grow();
    syncLink();
    clock();
    if (bubble && !reduceMotion && e) gsap.fromTo(bubble, { scale: 0.97 }, { scale: 1, duration: 0.5, ease: 'back.out(3)', overwrite: true });
  };

  const setEdited = (on: boolean) => {
    edited = on;
    if (reset) reset.hidden = !on;
    bubble?.classList.toggle('is-edited', on);
    if (hint)
      hint.innerHTML = on
        ? '<svg class="icon" aria-hidden="true"><use href="#i-edit" /></svg> Mensagem editada por você: as escolhas acima não mudam mais o texto.'
        : hintDefault;
  };

  text.addEventListener('input', () => {
    if (!edited) setEdited(true);
    grow();
    syncLink();
  });
  reset?.addEventListener('click', () => {
    setEdited(false);
    last = '';
    update();
    text.focus();
  });
  send.addEventListener('click', () => syncLink());
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  window.addEventListener('resize', grow, { passive: true });
  update();
}
