import { h, icon } from './ui';
import { sanitizeFragment, sanitizeHtml, safeUrl } from '../lib/sanitize';

/**
 * Editor de texto formatado (contenteditable) com barra enxuta:
 * negrito, itálico, intertítulo, lista, citação, link e limpar. Colar sempre passa pelo sanitizador.
 */
export function richText(initial: string, onChange: () => void) {
  const area = h('div', {
    class: 'rte__area prose',
    contenteditable: 'true',
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-label': 'Texto da matéria',
    'data-placeholder': 'Escreva aqui…',
  });
  area.append(sanitizeFragment(initial || ''));

  const exec = (cmd: string, value?: string) => {
    area.focus();
    document.execCommand(cmd, false, value);
    onChange();
    sync();
  };
  const block = (tag: string) => {
    const current = document.queryCommandValue('formatBlock').toLowerCase();
    exec('formatBlock', current === tag ? 'p' : tag);
  };
  const link = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      window.alert('Selecione o trecho que vai virar link.');
      return;
    }
    const range = sel.getRangeAt(0);
    const url = window.prompt('Endereço do link (https://…)', 'https://');
    const safe = safeUrl(url ?? '');
    sel.removeAllRanges();
    sel.addRange(range);
    if (safe) exec('createLink', safe);
  };

  const btn = (label: string, iconOrText: string | Node, fn: () => void, cmdState?: string) => {
    const b = h('button', { type: 'button', class: 'rte__btn', title: label, 'aria-label': label, 'data-state': cmdState ?? '' });
    b.append(typeof iconOrText === 'string' ? h('span', {}, iconOrText) : iconOrText);
    b.addEventListener('mousedown', (e) => e.preventDefault()); // não perde a seleção
    b.addEventListener('click', fn);
    return b;
  };
  const bar = h(
    'div',
    { class: 'rte__bar', role: 'toolbar', 'aria-label': 'Formatação' },
    btn('Negrito (Ctrl+B)', h('b', {}, 'B'), () => exec('bold'), 'bold'),
    btn('Itálico (Ctrl+I)', h('i', {}, 'I'), () => exec('italic'), 'italic'),
    btn('Intertítulo', 'H2', () => block('h2')),
    btn('Subtítulo menor', 'H3', () => block('h3')),
    btn('Lista', '•', () => exec('insertUnorderedList'), 'insertUnorderedList'),
    btn('Lista numerada', '1.', () => exec('insertOrderedList'), 'insertOrderedList'),
    btn('Citação', '“', () => block('blockquote')),
    btn('Link', icon('i-link'), link),
    btn('Limpar formatação', 'Tx', () => exec('removeFormat')),
  );

  const sync = () => {
    bar.querySelectorAll<HTMLButtonElement>('[data-state]').forEach((b) => {
      const st = b.dataset.state;
      if (st) b.setAttribute('aria-pressed', String(document.queryCommandState(st)));
    });
  };

  area.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData?.getData('text/html');
    const text = e.clipboardData?.getData('text/plain') ?? '';
    const clean = html
      ? sanitizeHtml(html)
      : text
          .split(/\n{2,}/)
          .map((p) => `<p>${p.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!).replace(/\n/g, '<br>')}</p>`)
          .join('');
    document.execCommand('insertHTML', false, clean);
    onChange();
  });
  area.addEventListener('input', onChange);
  area.addEventListener('keyup', sync);
  area.addEventListener('mouseup', sync);
  area.addEventListener('focus', () => {
    document.execCommand('defaultParagraphSeparator', false, 'p');
  });

  return {
    el: h('div', { class: 'rte' }, bar, area),
    /** HTML limpo para salvar. */
    value: () => {
      const v = sanitizeHtml(area.innerHTML);
      return v.replace(/^(<p><br><\/p>)+|(<p><br><\/p>)+$/g, '');
    },
    text: () => area.textContent ?? '',
    focus: () => area.focus(),
  };
}
