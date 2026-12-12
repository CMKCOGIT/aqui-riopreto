type Child = Node | string | number | false | null | undefined;
type Attrs = Record<string, string | number | boolean | null | undefined | EventListener> & { class?: string };

/** Cria elementos sem innerHTML: h('button', { class: 'x', onclick: fn }, 'Texto'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Child | Child[])[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const icon = (id: string, cls = 'icon') => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
};

let toastBox: HTMLElement | null = null;
export function toast(message: string, kind: 'ok' | 'error' | 'info' = 'ok') {
  toastBox ??= document.body.appendChild(h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }));
  const t = h('p', { class: `toast toast--${kind}` }, message);
  toastBox.append(t);
  while (toastBox.children.length > 3) toastBox.firstElementChild?.remove();
  window.setTimeout(() => t.classList.add('is-out'), kind === 'error' ? 6000 : 3200);
  window.setTimeout(() => t.remove(), kind === 'error' ? 6500 : 3700);
}

/** Diálogo nativo (<dialog>) para confirmar ações destrutivas. */
export function confirmDialog(o: { title: string; text?: string; ok?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    const dlg = h(
      'dialog',
      { class: 'dlg' },
      h('form', { method: 'dialog', class: 'dlg__box' },
        h('h2', { class: 'dlg__title' }, o.title),
        o.text ? h('p', { class: 'dlg__text' }, o.text) : null,
        h('div', { class: 'dlg__actions' },
          h('button', { class: 'pbtn pbtn--ghost', value: 'cancel' }, 'Cancelar'),
          h('button', { class: `pbtn ${o.danger ? 'pbtn--danger' : 'pbtn--primary'}`, value: 'ok' }, o.ok ?? 'Confirmar'),
        ),
      ),
    ) as HTMLDialogElement;
    document.body.append(dlg);
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'ok');
      dlg.remove();
    });
    dlg.showModal();
  });
}

/** Janela grande (prévia, etc.). Devolve a função de fechar. */
export function modal(title: string, content: Node, opts: { wide?: boolean } = {}) {
  const close = () => dlg.close();
  const dlg = h(
    'dialog',
    { class: `dlg dlg--modal${opts.wide ? ' dlg--wide' : ''}`, 'aria-label': title },
    h('div', { class: 'dlg__head' },
      h('h2', { class: 'dlg__title' }, title),
      h('button', { class: 'pbtn pbtn--icon', type: 'button', 'aria-label': 'Fechar', onclick: close }, icon('i-close')),
    ),
    h('div', { class: 'dlg__body' }, content),
  ) as HTMLDialogElement;
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return close;
}

export const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90)
    .replace(/-+$/g, '');

/** datetime-local (fuso do navegador) ↔ ISO */
export const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
};
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

export const fmtDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—';

export const debounce = <A extends unknown[]>(fn: (...a: A) => void, ms: number) => {
  let t: number | undefined;
  return (...a: A) => {
    window.clearTimeout(t);
    t = window.setTimeout(() => fn(...a), ms);
  };
};

/** Guarda de alterações não salvas (o editor liga/desliga). */
export const dirty = { on: false };
