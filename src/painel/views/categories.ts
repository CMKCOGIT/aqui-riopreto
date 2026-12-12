import { sb, errMsg, type Category } from '../sb';
import { h, icon, toast, confirmDialog, slugify } from '../ui';

export async function categoriesView(el: HTMLElement) {
  const list = h('div', { class: 'plist', role: 'list' });
  const name = h('input', { class: 'pinput', required: true, maxlength: 60, placeholder: 'Ex.: Saúde' }) as HTMLInputElement;
  const addForm = h('form', { class: 'pinline' },
    h('label', { class: 'pfield' }, h('span', {}, 'Nova categoria'), name),
    h('button', { class: 'pbtn pbtn--primary', type: 'submit' }, icon('i-plus'), 'Criar'),
  ) as HTMLFormElement;

  el.replaceChildren(
    h('header', { class: 'phead' },
      h('div', {}, h('h1', { class: 'phead__title' }, 'Categorias'), h('p', { class: 'phead__sub' }, 'As editorias que viram filtros no site. Use as setas para mudar a ordem.')),
    ),
    h('section', { class: 'pcard' }, addForm),
    list,
  );

  let cats: (Category & { total: number })[] = [];

  async function load() {
    const [{ data, error }, counts] = await Promise.all([
      sb().from('categories').select('id,name,slug,description,position').order('position').order('name'),
      sb().from('posts').select('category_id'),
    ]);
    if (error) return list.replaceChildren(h('p', { class: 'pempty' }, errMsg(error)));
    const total = new Map<number, number>();
    ((counts.data ?? []) as { category_id: number | null }[]).forEach((r) => r.category_id && total.set(r.category_id, (total.get(r.category_id) ?? 0) + 1));
    cats = ((data ?? []) as Category[]).map((c) => ({ ...c, total: total.get(c.id) ?? 0 }));
    list.replaceChildren(...(cats.length ? cats.map(row) : [h('p', { class: 'pempty' }, 'Nenhuma categoria ainda.')]));
  }

  async function reorder(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= cats.length) return;
    [cats[i], cats[j]] = [cats[j]!, cats[i]!];
    const updates = cats.map((c, k) => sb().from('categories').update({ position: k + 1 }).eq('id', c.id));
    const results = await Promise.all(updates);
    const err = results.find((r) => r.error)?.error;
    if (err) toast(errMsg(err), 'error');
    await load();
    list.querySelectorAll<HTMLButtonElement>(dir < 0 ? '[data-up]' : '[data-down]')[j]?.focus();
  }

  function row(c: Category & { total: number }, i: number) {
    const input = h('input', { class: 'pinput pinput--inline', value: c.name, maxlength: 60, 'aria-label': `Nome da categoria ${c.name}` }) as HTMLInputElement;
    const save = async () => {
      const v = input.value.trim();
      if (!v || v === c.name) return;
      const { error } = await sb().from('categories').update({ name: v }).eq('id', c.id);
      if (error) {
        toast(errMsg(error), 'error');
        input.value = c.name;
      } else {
        toast('Categoria renomeada.');
        c.name = v;
      }
    };
    input.addEventListener('change', () => void save());
    input.addEventListener('keydown', (e) => e.key === 'Enter' && input.blur());
    return h('article', { class: 'prow prow--cat', role: 'listitem' },
      h('div', { class: 'prow__order' },
        h('button', { class: 'pbtn pbtn--icon', type: 'button', 'aria-label': 'Subir', 'data-up': '', disabled: i === 0, onclick: () => void reorder(i, -1) }, icon('i-arrow-up-right', 'icon icon--up')),
        h('button', { class: 'pbtn pbtn--icon', type: 'button', 'aria-label': 'Descer', 'data-down': '', disabled: i === cats.length - 1, onclick: () => void reorder(i, 1) }, icon('i-arrow-down')),
      ),
      h('div', { class: 'prow__main' }, input, h('p', { class: 'prow__meta' }, h('span', {}, `/acontece/?categoria=${c.slug}`), h('span', {}, `${c.total} ${c.total === 1 ? 'matéria' : 'matérias'}`))),
      h('div', { class: 'prow__actions' },
        h('button', {
          class: 'pbtn pbtn--ghost pbtn--sm pbtn--icon-danger',
          type: 'button',
          'aria-label': `Excluir categoria ${c.name}`,
          onclick: async () => {
            const ok = await confirmDialog({
              title: `Excluir “${c.name}”?`,
              text: c.total ? `${c.total} matéria(s) ficam sem categoria (elas não são apagadas).` : undefined,
              ok: 'Excluir',
              danger: true,
            });
            if (!ok) return;
            const { error } = await sb().from('categories').delete().eq('id', c.id);
            if (error) return toast(errMsg(error), 'error');
            toast('Categoria excluída.');
            void load();
          },
        }, icon('i-close')),
      ),
    );
  }

  addForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = name.value.trim();
    const slug = slugify(v);
    if (!slug) return toast('Nome inválido.', 'error');
    const { error } = await sb().from('categories').insert({ name: v, slug, position: cats.length + 1 });
    if (error) return toast(errMsg(error), 'error');
    name.value = '';
    toast(`Categoria “${v}” criada.`);
    void load();
  });

  await load();
}
