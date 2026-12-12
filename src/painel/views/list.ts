import { sb, errMsg, type PostRow } from '../sb';
import { h, icon, toast, confirmDialog, fmtDate, debounce } from '../ui';

type Row = Pick<PostRow, 'id' | 'slug' | 'title' | 'status' | 'published_at' | 'updated_at' | 'is_urgent' | 'urgent_until' | 'is_featured' | 'cover_url' | 'source'> & {
  categories: { name: string } | null;
};

const FILTERS = [
  { id: 'todas', label: 'Todas' },
  { id: 'rascunho', label: 'Rascunhos' },
  { id: 'agendadas', label: 'Agendadas' },
  { id: 'publicadas', label: 'Publicadas' },
  { id: 'urgentes', label: 'Urgentes' },
] as const;
type Filter = (typeof FILTERS)[number]['id'];
const PAGE = 25;

export const situation = (r: Pick<PostRow, 'status' | 'published_at'>) =>
  r.status === 'draft' ? 'rascunho' : r.published_at && new Date(r.published_at) > new Date() ? 'agendada' : 'publicada';

const urgentNow = (r: Row) => r.is_urgent && (!r.urgent_until || new Date(r.urgent_until) > new Date());

export async function listView(el: HTMLElement) {
  const state = { filter: (sessionStorage.getItem('painel:filter') as Filter) || 'todas', q: '', page: 0, total: 0 };
  const tbody = h('div', { class: 'plist', role: 'list' });
  const counter = h('p', { class: 'ptoolbar__count', 'aria-live': 'polite' });
  const pager = h('div', { class: 'ppager' });

  const chips = h('div', { class: 'pchips', role: 'group', 'aria-label': 'Filtrar por situação' },
    ...FILTERS.map((f) =>
      h('button', {
        type: 'button',
        class: 'pchip',
        'aria-pressed': String(f.id === state.filter),
        onclick: (e: Event) => {
          state.filter = f.id;
          state.page = 0;
          sessionStorage.setItem('painel:filter', f.id);
          chips.querySelectorAll('.pchip').forEach((c) => c.setAttribute('aria-pressed', String(c === e.currentTarget)));
          void load();
        },
      }, f.label),
    ),
  );
  const search = h('input', { type: 'search', class: 'pinput', placeholder: 'Buscar pelo título…', 'aria-label': 'Buscar pelo título' }) as HTMLInputElement;
  search.addEventListener('input', debounce(() => {
    state.q = search.value.trim();
    state.page = 0;
    void load();
  }, 350));

  el.replaceChildren(
    h('header', { class: 'phead' },
      h('div', {}, h('h1', { class: 'phead__title' }, 'Matérias'), h('p', { class: 'phead__sub' }, 'Crie, edite, agende e marque como urgente.')),
      h('a', { class: 'pbtn pbtn--primary', href: '#/nova' }, icon('i-plus'), 'Nova matéria'),
    ),
    h('div', { class: 'ptoolbar' }, chips, search),
    counter,
    tbody,
    pager,
  );

  async function load() {
    tbody.setAttribute('aria-busy', 'true');
    let q = sb()
      .from('posts')
      .select('id,slug,title,status,published_at,updated_at,is_urgent,urgent_until,is_featured,cover_url,source,categories(name)', { count: 'exact' })
      .order('updated_at', { ascending: false })
      .range(state.page * PAGE, state.page * PAGE + PAGE - 1);
    const now = new Date().toISOString();
    if (state.filter === 'rascunho') q = q.eq('status', 'draft');
    if (state.filter === 'agendadas') q = q.eq('status', 'published').gt('published_at', now);
    if (state.filter === 'publicadas') q = q.eq('status', 'published').lte('published_at', now);
    if (state.filter === 'urgentes') q = q.eq('is_urgent', true);
    if (state.q) q = q.ilike('title', `%${state.q.replace(/[%_]/g, '')}%`);
    const { data, error, count } = await q;
    tbody.removeAttribute('aria-busy');
    if (error) {
      tbody.replaceChildren(h('p', { class: 'pempty' }, errMsg(error)));
      return;
    }
    state.total = count ?? 0;
    counter.textContent = state.total ? `${state.total} ${state.total === 1 ? 'matéria' : 'matérias'}` : '';
    const rows = (data ?? []) as unknown as Row[];
    if (!rows.length) {
      tbody.replaceChildren(
        h('div', { class: 'pempty' },
          h('p', {}, state.q || state.filter !== 'todas' ? 'Nada encontrado com esse filtro.' : 'Nenhuma matéria ainda.'),
          h('a', { class: 'pbtn pbtn--primary', href: '#/nova' }, 'Escrever a primeira'),
        ),
      );
    } else tbody.replaceChildren(...rows.map(rowEl));
    renderPager();
  }

  function renderPager() {
    const pages = Math.ceil(state.total / PAGE);
    pager.replaceChildren();
    if (pages <= 1) return;
    pager.append(
      h('button', { class: 'pbtn pbtn--ghost pbtn--sm', type: 'button', disabled: state.page === 0, onclick: () => { state.page--; void load(); } }, 'Anterior'),
      h('span', {}, `Página ${state.page + 1} de ${pages}`),
      h('button', { class: 'pbtn pbtn--ghost pbtn--sm', type: 'button', disabled: state.page >= pages - 1, onclick: () => { state.page++; void load(); } }, 'Próxima'),
    );
  }

  function rowEl(r: Row) {
    const sit = situation(r);
    const live = sit === 'publicada';
    const urgent = urgentNow(r);
    const thumb = r.cover_url
      ? h('img', { class: 'prow__thumb', src: r.cover_url, alt: '', loading: 'lazy' })
      : h('span', { class: 'prow__thumb prow__thumb--empty', 'aria-hidden': 'true' });
    const toggleUrgent = h('button', {
      type: 'button',
      class: `pbtn pbtn--sm ${urgent ? 'pbtn--danger' : 'pbtn--ghost'}`,
      'aria-pressed': String(urgent),
      title: urgent ? 'Tirar da faixa "Agora"' : 'Colocar na faixa vermelha "Agora"',
      onclick: async () => {
        const { error } = await sb().from('posts').update({ is_urgent: !urgent, urgent_until: null }).eq('id', r.id);
        if (error) return toast(errMsg(error), 'error');
        toast(urgent ? 'Saiu da faixa "Agora".' : 'Na faixa "Agora" do site.');
        void load();
      },
    }, h('span', { class: 'pdot' }), urgent ? 'Urgente' : 'Urgente?');

    return h('article', { class: 'prow', role: 'listitem' },
      thumb,
      h('div', { class: 'prow__main' },
        h('a', { class: 'prow__title', href: `#/editar/${r.id}` }, r.title),
        h('p', { class: 'prow__meta' },
          h('span', { class: `pbadge pbadge--${sit}` }, sit === 'rascunho' ? 'Em preparo' : sit === 'agendada' ? 'Agendada' : 'Publicada'),
          r.is_featured ? h('span', { class: 'pbadge pbadge--feat' }, 'Destaque') : null,
          r.source === 'import' ? h('span', { class: 'pbadge' }, 'Importada') : null,
          h('span', {}, r.categories?.name ?? 'Sem categoria'),
          h('span', {}, sit === 'rascunho' ? `editada ${fmtDate(r.updated_at)}` : fmtDate(r.published_at)),
        ),
      ),
      h('div', { class: 'prow__actions' },
        live ? toggleUrgent : null,
        live ? h('a', { class: 'pbtn pbtn--ghost pbtn--sm', href: `/acontece/${r.slug}/`, target: '_blank', rel: 'noopener', title: 'Ver no site' }, icon('i-arrow-up-right'), h('span', { class: 'visually-hidden' }, 'Ver no site')) : null,
        h('a', { class: 'pbtn pbtn--ghost pbtn--sm', href: `#/editar/${r.id}` }, icon('i-edit'), 'Editar'),
        h('button', {
          type: 'button',
          class: 'pbtn pbtn--ghost pbtn--sm pbtn--icon-danger',
          'aria-label': `Excluir “${r.title}”`,
          onclick: async () => {
            const ok = await confirmDialog({ title: 'Excluir matéria?', text: `“${r.title}” some do site e do painel. Não dá para desfazer.`, ok: 'Excluir', danger: true });
            if (!ok) return;
            const { error } = await sb().from('posts').delete().eq('id', r.id);
            if (error) return toast(errMsg(error), 'error');
            toast('Matéria excluída.');
            void load();
          },
        }, icon('i-close')),
      ),
    );
  }

  await load();
}
