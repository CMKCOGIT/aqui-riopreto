import { sb, errMsg, type Category, type PostRow } from '../sb';
import { h, icon, toast, confirmDialog, modal, slugify, toLocalInput, fromLocalInput, dirty, debounce } from '../ui';
import { richText } from '../richtext';
import { compressImage, uploadImage, MAX_UPLOAD } from '../image';
import { excerptOf, readingMinutes } from '../import-parse';
import { renderBlocks, embedSrc } from '../../news/render';
import { safeUrl } from '../../lib/sanitize';
import type { Block } from '../../news/types';
import { situation } from './list';

type Mode = 'draft' | 'now' | 'schedule';
type Snapshot = {
  title: string;
  subtitle: string;
  category_id: number | null;
  author_name: string;
  slug: string;
  slugTouched: boolean;
  cover_url: string;
  cover_alt: string;
  cover_credit: string;
  blocks: Block[];
  mode: Mode;
  scheduleAt: string;
  is_urgent: boolean;
  urgentUntil: string;
  is_featured: boolean;
};
type BlockCtl = { el: HTMLElement; value: () => Block | null; type: Block['type'] };

const draftKey = (id: string | null) => `painel:draft:${id ?? 'nova'}`;
const BLOCK_LABEL: Record<Block['type'], string> = { text: 'Texto', image: 'Imagem', embed: 'Vídeo / Instagram', link: 'Link externo' };

export async function editorView(el: HTMLElement, id: string | null) {
  const [{ data: cats }, postRes] = await Promise.all([
    sb().from('categories').select('id,name,slug,description,position').order('position').order('name'),
    id ? sb().from('posts').select('*').eq('id', id).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (postRes.error) throw postRes.error;
  const post = postRes.data as PostRow | null;
  if (id && !post) {
    el.replaceChildren(h('div', { class: 'pempty' }, h('p', {}, 'Matéria não encontrada.'), h('a', { class: 'pbtn pbtn--ghost', href: '#/materias' }, 'Voltar')));
    return;
  }
  let categories = (cats ?? []) as Category[];
  let currentId = post?.id ?? null;
  let originalPublishedAt = post?.published_at ?? null;

  /* ---------------- campos ---------------- */
  const title = h('textarea', { class: 'pinput pinput--title', rows: 2, maxlength: 200, required: true, placeholder: 'Título da matéria', 'aria-label': 'Título' }) as HTMLTextAreaElement;
  const subtitle = h('textarea', { class: 'pinput', rows: 2, maxlength: 400, placeholder: 'Linha fina: o resumo que aparece embaixo do título e no compartilhamento', 'aria-label': 'Subtítulo (linha fina)' }) as HTMLTextAreaElement;
  const author = h('input', { class: 'pinput', maxlength: 80, placeholder: 'Redação' }) as HTMLInputElement;
  const slug = h('input', { class: 'pinput pinput--slug', maxlength: 120, pattern: '[a-z0-9]+(-[a-z0-9]+)*', spellcheck: false, autocapitalize: 'off' }) as HTMLInputElement;
  const category = h('select', { class: 'pinput' }) as HTMLSelectElement;
  const coverAlt = h('input', { class: 'pinput', maxlength: 300, placeholder: 'Descreva a foto (acessibilidade e Google)' }) as HTMLInputElement;
  const coverCredit = h('input', { class: 'pinput', maxlength: 120, placeholder: 'Ex.: Arquivo pessoal / @fotografo' }) as HTMLInputElement;
  const coverUrl = h('input', { class: 'pinput', type: 'url', placeholder: 'https://… (ou envie um arquivo)' }) as HTMLInputElement;
  const urgent = h('input', { type: 'checkbox', class: 'pswitch' }) as HTMLInputElement;
  const urgentUntil = h('input', { type: 'datetime-local', class: 'pinput' }) as HTMLInputElement;
  const featured = h('input', { type: 'checkbox', class: 'pswitch' }) as HTMLInputElement;
  const scheduleAt = h('input', { type: 'datetime-local', class: 'pinput' }) as HTMLInputElement;
  let slugTouched = Boolean(post);

  const renderCategoryOptions = (selected: number | null) => {
    category.replaceChildren(
      h('option', { value: '' }, 'Sem categoria'),
      ...categories.map((c) => h('option', { value: String(c.id), selected: c.id === selected }, c.name)),
      h('option', { value: '__new' }, '+ Nova categoria…'),
    );
  };

  /* ---------------- capa ---------------- */
  const coverPreview = h('div', { class: 'pcover__preview' });
  const coverFile = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif', class: 'visually-hidden', id: 'cover-file' }) as HTMLInputElement;
  const coverStatus = h('p', { class: 'pcover__status', role: 'status' });
  const setCover = (url: string) => {
    coverUrl.value = url;
    coverPreview.replaceChildren();
    const safe = safeUrl(url, false);
    if (safe) {
      coverPreview.append(
        h('img', { src: safe, alt: '' }),
        h('button', { type: 'button', class: 'pbtn pbtn--sm pbtn--ghost pcover__remove', onclick: () => { setCover(''); changed(); } }, icon('i-close'), 'Remover'),
      );
    } else coverPreview.append(h('label', { class: 'pcover__drop', for: 'cover-file' }, icon('i-image'), h('strong', {}, 'Enviar capa'), h('small', {}, 'JPG, PNG, WebP ou AVIF · até 5 MB · a gente reduz automaticamente')));
  };
  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\//.test(file.type)) return toast('Envie uma imagem.', 'error');
    coverStatus.textContent = 'Otimizando e enviando…';
    try {
      const blob = await compressImage(file);
      if (blob.size > MAX_UPLOAD) throw new Error('Arquivo grande demais (máximo 5 MB).');
      setCover(await uploadImage(blob, 'capas'));
      coverStatus.textContent = `Capa enviada (${Math.round(blob.size / 1024)} KB).`;
      if (!coverAlt.value) coverAlt.focus();
      changed();
    } catch (err) {
      coverStatus.textContent = '';
      toast(errMsg(err), 'error');
    }
  };
  coverFile.addEventListener('change', () => void handleFile(coverFile.files?.[0]));
  coverUrl.addEventListener('change', () => {
    setCover(coverUrl.value.trim());
    changed();
  });
  const coverBox = h('div', { class: 'pcover' }, coverPreview, coverFile, coverStatus);
  coverBox.addEventListener('dragover', (e) => {
    e.preventDefault();
    coverBox.classList.add('is-over');
  });
  coverBox.addEventListener('dragleave', () => coverBox.classList.remove('is-over'));
  coverBox.addEventListener('drop', (e) => {
    e.preventDefault();
    coverBox.classList.remove('is-over');
    void handleFile(e.dataTransfer?.files?.[0]);
  });

  /* ---------------- blocos ---------------- */
  const blocksBox = h('div', { class: 'pblocks' });
  let blocks: BlockCtl[] = [];

  const field = (label: string, input: HTMLElement, hint?: string) =>
    h('label', { class: 'pfield' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null);

  function makeBlock(b: Block): BlockCtl {
    let value: () => Block | null;
    let body: HTMLElement;
    if (b.type === 'text') {
      const rte = richText(b.html, changed);
      body = rte.el;
      value = () => {
        const html = rte.value();
        return rte.text().trim() ? { type: 'text', html } : null;
      };
    } else if (b.type === 'image') {
      const url = h('input', { class: 'pinput', type: 'url', value: b.url ?? '', placeholder: 'https://…' }) as HTMLInputElement;
      const alt = h('input', { class: 'pinput', value: b.alt ?? '', placeholder: 'Descrição da imagem' }) as HTMLInputElement;
      const caption = h('input', { class: 'pinput', value: b.caption ?? '', placeholder: 'Legenda (opcional)' }) as HTMLInputElement;
      const credit = h('input', { class: 'pinput', value: b.credit ?? '', placeholder: 'Crédito (opcional)' }) as HTMLInputElement;
      const prev = h('div', { class: 'pblock__img' });
      const file = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden' }) as HTMLInputElement;
      const show = () => {
        const s = safeUrl(url.value, false);
        prev.replaceChildren(s ? h('img', { src: s, alt: '' }) : h('span', {}, 'Sem imagem'));
      };
      file.addEventListener('change', async () => {
        const f = file.files?.[0];
        if (!f) return;
        prev.replaceChildren(h('span', {}, 'Enviando…'));
        try {
          url.value = await uploadImage(await compressImage(f), 'materias');
          show();
          changed();
        } catch (err) {
          toast(errMsg(err), 'error');
          show();
        }
      });
      url.addEventListener('change', show);
      show();
      body = h('div', { class: 'pblock__grid' },
        h('div', {}, prev, h('label', { class: 'pbtn pbtn--ghost pbtn--sm pblock__upload' }, icon('i-image'), 'Enviar arquivo', file)),
        h('div', { class: 'pblock__fields' }, field('Endereço da imagem', url), field('Descrição (alt)', alt), field('Legenda', caption), field('Crédito', credit)),
      );
      value = () => {
        const s = safeUrl(url.value, false);
        return s ? { type: 'image', url: s, alt: alt.value.trim(), caption: caption.value.trim() || undefined, credit: credit.value.trim() || undefined } : null;
      };
    } else if (b.type === 'embed') {
      const url = h('input', { class: 'pinput', type: 'url', value: b.url ?? '', placeholder: 'https://www.youtube.com/watch?v=… ou https://www.instagram.com/p/…' }) as HTMLInputElement;
      const prev = h('p', { class: 'pblock__hint' });
      const check = () => {
        const e = embedSrc(url.value.trim());
        prev.textContent = !url.value.trim() ? 'Cole o link de um vídeo do YouTube ou de um post/Reels do Instagram.' : e ? `✓ ${e.kind === 'youtube' ? 'Vídeo do YouTube' : 'Post do Instagram'} reconhecido.` : 'Link não reconhecido: vai aparecer como link comum.';
        prev.classList.toggle('is-ok', Boolean(e));
      };
      url.addEventListener('input', check);
      check();
      body = h('div', {}, field('Link do vídeo ou post', url), prev);
      value = () => {
        const s = safeUrl(url.value, false);
        return s ? { type: 'embed', url: s } : null;
      };
    } else {
      const url = h('input', { class: 'pinput', type: 'url', value: b.url ?? '', placeholder: 'https://…' }) as HTMLInputElement;
      const label = h('input', { class: 'pinput', value: b.label ?? '', placeholder: 'Texto do link, ex.: Veja a programação completa' }) as HTMLInputElement;
      body = h('div', { class: 'pblock__fields pblock__fields--row' }, field('Endereço', url), field('Texto do botão', label));
      value = () => {
        const s = safeUrl(url.value);
        return s ? { type: 'link', url: s, label: label.value.trim() || undefined } : null;
      };
    }
    const ctl: BlockCtl = { el: h('section', { class: `pblock pblock--${b.type}` }), value, type: b.type };
    const move = (dir: -1 | 1) => {
      const i = blocks.indexOf(ctl);
      const j = i + dir;
      if (j < 0 || j >= blocks.length) return;
      [blocks[i], blocks[j]] = [blocks[j]!, blocks[i]!];
      redraw();
      changed();
      ctl.el.querySelector<HTMLButtonElement>(dir < 0 ? '[data-up]' : '[data-down]')?.focus();
    };
    ctl.el.append(
      h('header', { class: 'pblock__head' },
        h('span', { class: 'pblock__type' }, BLOCK_LABEL[b.type]),
        h('div', { class: 'pblock__tools' },
          h('button', { type: 'button', class: 'pbtn pbtn--icon', 'aria-label': 'Subir bloco', 'data-up': '', onclick: () => move(-1) }, icon('i-arrow-up-right', 'icon icon--up')),
          h('button', { type: 'button', class: 'pbtn pbtn--icon', 'aria-label': 'Descer bloco', 'data-down': '', onclick: () => move(1) }, icon('i-arrow-down')),
          h('button', {
            type: 'button',
            class: 'pbtn pbtn--icon pbtn--icon-danger',
            'aria-label': 'Remover bloco',
            onclick: async () => {
              const v = ctl.value();
              if (v && !(await confirmDialog({ title: 'Remover este bloco?', ok: 'Remover', danger: true }))) return;
              blocks = blocks.filter((x) => x !== ctl);
              redraw();
              changed();
            },
          }, icon('i-close')),
        ),
      ),
      body,
    );
    return ctl;
  }

  const redraw = () => {
    blocksBox.replaceChildren(...blocks.map((b) => b.el));
    if (!blocks.length) blocksBox.append(h('p', { class: 'pblocks__empty' }, 'Nenhum bloco ainda. Comece com um texto.'));
  };
  const addBlock = (type: Block['type']) => {
    const empty: Record<Block['type'], Block> = {
      text: { type: 'text', html: '' },
      image: { type: 'image', url: '' },
      embed: { type: 'embed', url: '' },
      link: { type: 'link', url: '' },
    };
    const ctl = makeBlock(empty[type]);
    blocks.push(ctl);
    redraw();
    ctl.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    ctl.el.querySelector<HTMLElement>('[contenteditable], input')?.focus({ preventScroll: true });
    changed();
  };
  const addBar = h('div', { class: 'padd', role: 'group', 'aria-label': 'Adicionar bloco' },
    h('span', { class: 'padd__label' }, 'Adicionar:'),
    h('button', { type: 'button', class: 'pbtn pbtn--ghost pbtn--sm', onclick: () => addBlock('text') }, icon('i-edit'), 'Texto'),
    h('button', { type: 'button', class: 'pbtn pbtn--ghost pbtn--sm', onclick: () => addBlock('image') }, icon('i-image'), 'Imagem'),
    h('button', { type: 'button', class: 'pbtn pbtn--ghost pbtn--sm', onclick: () => addBlock('embed') }, icon('i-reels'), 'Vídeo / Instagram'),
    h('button', { type: 'button', class: 'pbtn pbtn--ghost pbtn--sm', onclick: () => addBlock('link') }, icon('i-link'), 'Link'),
  );

  /* ---------------- publicação ---------------- */
  const modeName = 'pub-mode';
  const modeRadio = (value: Mode, label: string, hint: string) =>
    h('label', { class: 'pradio' }, h('input', { type: 'radio', name: modeName, value }), h('span', {}, h('strong', {}, label), h('small', {}, hint)));
  const modes = h('fieldset', { class: 'pradios' },
    h('legend', {}, 'Situação'),
    modeRadio('draft', 'Em preparo', 'Rascunho: só aparece aqui no painel'),
    modeRadio('now', 'Publicar agora', 'Vai para o site na hora'),
    modeRadio('schedule', 'Agendar', 'Entra no ar sozinha na data escolhida'),
  );
  const scheduleField = h('label', { class: 'pfield' }, h('span', {}, 'Data e hora da publicação'), scheduleAt);
  const urgentField = h('label', { class: 'pfield' }, h('span', {}, 'Faixa "Agora" fica até (opcional)'), urgentUntil, h('small', {}, 'Vazio: fica até você desmarcar.'));
  const getMode = () => (modes.querySelector<HTMLInputElement>(`input[name="${modeName}"]:checked`)?.value ?? 'draft') as Mode;
  const syncMode = () => {
    scheduleField.hidden = getMode() !== 'schedule';
    urgentField.hidden = !urgent.checked;
    saveBtn.lastChild!.textContent = getMode() === 'draft' ? 'Salvar rascunho' : getMode() === 'schedule' ? 'Agendar' : currentStatus() === 'publicada' ? 'Atualizar' : 'Publicar';
  };
  const currentStatus = () => (post ? situation({ status: post.status, published_at: originalPublishedAt }) : 'rascunho');

  /* ---------------- ações ---------------- */
  const saveBtn = h('button', { type: 'button', class: 'pbtn pbtn--primary', onclick: () => void save() }, icon('i-check'), 'Salvar') as HTMLButtonElement;
  const previewBtn = h('button', { type: 'button', class: 'pbtn pbtn--ghost', onclick: () => preview() }, 'Prévia');
  const viewLink = h('a', { class: 'pbtn pbtn--ghost', target: '_blank', rel: 'noopener', hidden: true }, icon('i-arrow-up-right'), 'Ver no site') as HTMLAnchorElement;
  const deleteBtn = h('button', { type: 'button', class: 'pbtn pbtn--ghost pbtn--icon-danger', hidden: !post, onclick: () => void remove() }, 'Excluir') as HTMLButtonElement;
  const savedInfo = h('p', { class: 'psaved', 'aria-live': 'polite' });
  const restoreBar = h('div', { class: 'prestore', hidden: true });
  const meta = h('p', { class: 'pcount' });

  /* ---------------- snapshot / rascunho local ---------------- */
  const snapshot = (): Snapshot => ({
    title: title.value,
    subtitle: subtitle.value,
    category_id: category.value && category.value !== '__new' ? Number(category.value) : null,
    author_name: author.value,
    slug: slug.value,
    slugTouched,
    cover_url: coverUrl.value,
    cover_alt: coverAlt.value,
    cover_credit: coverCredit.value,
    blocks: blocks.map((b) => b.value()).filter((b): b is Block => Boolean(b)),
    mode: getMode(),
    scheduleAt: scheduleAt.value,
    is_urgent: urgent.checked,
    urgentUntil: urgentUntil.value,
    is_featured: featured.checked,
  });
  const apply = (s: Snapshot) => {
    title.value = s.title;
    subtitle.value = s.subtitle;
    renderCategoryOptions(s.category_id);
    author.value = s.author_name;
    slug.value = s.slug;
    slugTouched = s.slugTouched;
    setCover(s.cover_url);
    coverAlt.value = s.cover_alt;
    coverCredit.value = s.cover_credit;
    blocks = (s.blocks.length ? s.blocks : [{ type: 'text', html: '' } as Block]).map(makeBlock);
    redraw();
    const r = modes.querySelector<HTMLInputElement>(`input[value="${s.mode}"]`);
    if (r) r.checked = true;
    scheduleAt.value = s.scheduleAt;
    urgent.checked = s.is_urgent;
    urgentUntil.value = s.urgentUntil;
    featured.checked = s.is_featured;
    autosize();
    syncMode();
    count();
  };
  const fromPost = (p: PostRow | null): Snapshot => {
    const sit = p ? situation(p) : 'rascunho';
    return {
      title: p?.title ?? '',
      subtitle: p?.subtitle ?? '',
      category_id: p?.category_id ?? null,
      author_name: p?.author_name ?? '',
      slug: p?.slug ?? '',
      slugTouched: Boolean(p),
      cover_url: p?.cover_url ?? '',
      cover_alt: p?.cover_alt ?? '',
      cover_credit: p?.cover_credit ?? '',
      blocks: (p?.body as Block[]) ?? [],
      mode: sit === 'rascunho' ? 'draft' : sit === 'agendada' ? 'schedule' : 'now',
      scheduleAt: sit === 'agendada' ? toLocalInput(p!.published_at) : '',
      is_urgent: p?.is_urgent ?? false,
      urgentUntil: toLocalInput(p?.urgent_until ?? null),
      is_featured: p?.is_featured ?? false,
    };
  };

  const storeLocal = debounce(() => {
    try {
      localStorage.setItem(draftKey(currentId), JSON.stringify({ at: new Date().toISOString(), s: snapshot() }));
      savedInfo.textContent = 'Rascunho guardado neste navegador.';
    } catch {
      /* sem espaço */
    }
  }, 1200);
  function changed() {
    dirty.on = true;
    storeLocal();
    count();
  }
  const count = () => {
    const s = snapshot();
    meta.textContent = `${readingMinutes(s.blocks)} min de leitura · ${s.blocks.length} ${s.blocks.length === 1 ? 'bloco' : 'blocos'}`;
  };

  /* ---------------- salvar ---------------- */
  async function save() {
    const s = snapshot();
    if (!s.title.trim()) {
      toast('Escreva um título.', 'error');
      title.focus();
      return;
    }
    let published_at: string | null = null;
    let status: 'draft' | 'published' = 'published';
    if (s.mode === 'draft') status = 'draft';
    else if (s.mode === 'schedule') {
      published_at = fromLocalInput(s.scheduleAt);
      if (!published_at || new Date(published_at) <= new Date()) {
        toast('Escolha uma data futura para agendar.', 'error');
        scheduleAt.focus();
        return;
      }
    } else {
      // já estava no ar: mantém a data original; senão, agora
      published_at = originalPublishedAt && new Date(originalPublishedAt) <= new Date() ? originalPublishedAt : new Date().toISOString();
    }
    if (s.cover_url && !s.cover_alt.trim()) toast('Dica: descreva a foto da capa (campo "Descrição").', 'info');
    let finalSlug = slugify(s.slug || s.title) || `materia-${Date.now().toString(36)}`;
    const payload = {
      title: s.title.trim(),
      subtitle: s.subtitle.trim() || null,
      excerpt: s.subtitle.trim() ? null : excerptOf(s.blocks),
      category_id: s.category_id,
      author_name: s.author_name.trim() || null,
      cover_url: safeUrl(s.cover_url, false),
      cover_alt: s.cover_alt.trim() || null,
      cover_credit: s.cover_credit.trim() || null,
      body: s.blocks,
      status,
      published_at,
      is_urgent: s.is_urgent,
      urgent_until: s.is_urgent ? fromLocalInput(s.urgentUntil) : null,
      is_featured: s.is_featured,
      reading_minutes: readingMinutes(s.blocks),
    };
    saveBtn.disabled = true;
    try {
      for (let attempt = 0; attempt < 6; attempt++) {
        const row = { ...payload, slug: finalSlug };
        const res = currentId
          ? await sb().from('posts').update(row).eq('id', currentId).select('id,slug,published_at,status,updated_at').single()
          : await sb().from('posts').insert(row).select('id,slug,published_at,status,updated_at').single();
        if (res.error?.code === '23505') {
          finalSlug = `${slugify(s.slug || s.title)}-${attempt + 2}`;
          continue;
        }
        if (res.error) throw res.error;
        const saved = res.data as Pick<PostRow, 'id' | 'slug' | 'published_at' | 'status' | 'updated_at'>;
        localStorage.removeItem(draftKey(currentId));
        localStorage.removeItem(draftKey(null));
        slug.value = saved.slug;
        slugTouched = true;
        originalPublishedAt = saved.published_at;
        dirty.on = false;
        const sit = situation(saved);
        toast(sit === 'publicada' ? 'Publicada! Já está no site.' : sit === 'agendada' ? 'Agendada.' : 'Rascunho salvo.');
        savedInfo.textContent = `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
        if (finalSlug !== slugify(s.slug || s.title)) toast(`O endereço já existia; usamos “${finalSlug}”.`, 'info');
        if (!currentId) {
          currentId = saved.id;
          history.replaceState(null, '', `#/editar/${saved.id}`);
        }
        deleteBtn.hidden = false;
        viewLink.hidden = sit !== 'publicada';
        viewLink.href = `/acontece/${saved.slug}/`;
        if (post) post.status = saved.status;
        syncMode();
        return;
      }
      throw new Error('Não foi possível gerar um endereço único.');
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      saveBtn.disabled = false;
    }
  }

  async function remove() {
    if (!currentId) return;
    const ok = await confirmDialog({ title: 'Excluir matéria?', text: 'Ela some do site e do painel. Não dá para desfazer.', ok: 'Excluir', danger: true });
    if (!ok) return;
    const { error } = await sb().from('posts').delete().eq('id', currentId);
    if (error) return toast(errMsg(error), 'error');
    localStorage.removeItem(draftKey(currentId));
    dirty.on = false;
    toast('Matéria excluída.');
    location.hash = '#/materias';
  }

  function preview() {
    const s = snapshot();
    const body = h('div', { class: 'article__body prose' });
    renderBlocks(s.blocks, body);
    const cat = categories.find((c) => c.id === s.category_id);
    const cover = safeUrl(s.cover_url, false);
    modal(
      'Prévia da matéria',
      h('div', { class: 'ppreview' },
        h('div', { class: 'ppreview__head' },
          h('p', { class: 'ppreview__tags' }, s.is_urgent ? h('span', { class: 'tag tag--urgent' }, 'Agora') : null, cat ? h('span', { class: 'ppreview__cat' }, cat.name) : null),
          h('h1', { class: 'article__title' }, s.title || 'Sem título'),
          s.subtitle ? h('p', { class: 'article__subtitle' }, s.subtitle) : null,
          h('p', { class: 'ppreview__meta' }, `${s.author_name || 'Redação Aqui é Rio Preto'} · ${readingMinutes(s.blocks)} min de leitura`),
        ),
        cover ? h('figure', { class: 'article__cover' }, h('img', { src: cover, alt: s.cover_alt }), s.cover_credit ? h('figcaption', {}, `Foto: ${s.cover_credit}`) : null) : null,
        body,
      ),
      { wide: true },
    );
  }

  /* ---------------- montagem ---------------- */
  const autosize = () => {
    [title, subtitle].forEach((t) => {
      t.style.height = 'auto';
      t.style.height = `${t.scrollHeight}px`;
    });
  };
  title.addEventListener('input', () => {
    if (!slugTouched) slug.value = slugify(title.value);
    autosize();
    changed();
  });
  subtitle.addEventListener('input', () => {
    autosize();
    changed();
  });
  slug.addEventListener('input', () => {
    slugTouched = true;
    changed();
  });
  slug.addEventListener('blur', () => (slug.value = slugify(slug.value)));
  [author, coverAlt, coverCredit, scheduleAt, urgentUntil].forEach((i) => i.addEventListener('input', changed));
  [urgent, featured].forEach((i) =>
    i.addEventListener('change', () => {
      syncMode();
      changed();
    }),
  );
  modes.addEventListener('change', () => {
    syncMode();
    if (getMode() === 'schedule' && !scheduleAt.value) {
      const d = new Date(Date.now() + 3600_000);
      d.setMinutes(0, 0, 0);
      scheduleAt.value = toLocalInput(d.toISOString());
    }
    changed();
  });
  category.addEventListener('change', async () => {
    if (category.value !== '__new') return changed();
    const name = window.prompt('Nome da nova categoria');
    if (!name?.trim()) return renderCategoryOptions(null);
    const { data, error } = await sb().from('categories').insert({ name: name.trim(), slug: slugify(name), position: categories.length + 1 }).select('id,name,slug,description,position').single();
    if (error) {
      toast(errMsg(error), 'error');
      return renderCategoryOptions(null);
    }
    categories = [...categories, data as Category];
    renderCategoryOptions((data as Category).id);
    toast(`Categoria “${(data as Category).name}” criada.`);
    changed();
  });
  const onKey = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
    }
  };
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', () => document.removeEventListener('keydown', onKey), { once: true });

  el.replaceChildren(
    h('header', { class: 'phead' },
      h('div', {},
        h('a', { class: 'pback', href: '#/materias' }, icon('i-arrow', 'icon icon--back'), 'Matérias'),
        h('h1', { class: 'phead__title' }, post ? 'Editar matéria' : 'Nova matéria'),
      ),
      h('div', { class: 'phead__actions' }, savedInfo),
    ),
    restoreBar,
    h('div', { class: 'peditor' },
      h('div', { class: 'peditor__main' },
        h('section', { class: 'pcard' }, title, subtitle),
        h('section', { class: 'pcard' }, h('h2', { class: 'pcard__title' }, 'Capa'), coverBox, h('div', { class: 'pgrid2' }, field('Ou cole o endereço da imagem', coverUrl), field('Descrição da foto', coverAlt), field('Crédito', coverCredit))),
        h('section', { class: 'pcard' }, h('div', { class: 'pcard__row' }, h('h2', { class: 'pcard__title' }, 'Conteúdo'), meta), blocksBox, addBar),
      ),
      h('aside', { class: 'peditor__side' },
        h('section', { class: 'pcard pcard--sticky' },
          modes,
          scheduleField,
          h('div', { class: 'pactions' }, saveBtn, previewBtn),
          h('div', { class: 'pactions pactions--minor' }, viewLink, deleteBtn),
        ),
        h('section', { class: 'pcard' },
          h('label', { class: 'ptoggle ptoggle--urgent' }, urgent, h('span', {}, h('strong', {}, 'Urgente (faixa vermelha "Agora")'), h('small', {}, 'Aparece no topo de todas as páginas.'))),
          urgentField,
          h('label', { class: 'ptoggle' }, featured, h('span', {}, h('strong', {}, 'Destaque'), h('small', {}, 'Ganha o card grande na home.'))),
        ),
        h('section', { class: 'pcard' },
          field('Categoria', category),
          field('Autor', author, 'Vazio = Redação Aqui é Rio Preto'),
          field('Endereço (slug)', slug, 'aquieriopreto.com.br/acontece/…'),
        ),
      ),
    ),
  );

  apply(fromPost(post));
  viewLink.hidden = !post || situation(post) !== 'publicada';
  if (post) viewLink.href = `/acontece/${post.slug}/`;
  dirty.on = false;

  // rascunho local mais novo que o salvo? oferece restaurar
  try {
    const local = JSON.parse(localStorage.getItem(draftKey(currentId)) ?? 'null') as { at: string; s: Snapshot } | null;
    if (local && (!post || new Date(local.at) > new Date(post.updated_at)) && (local.s.title || local.s.blocks.length)) {
      restoreBar.hidden = false;
      restoreBar.append(
        h('p', {}, `Há um rascunho não salvo deste navegador (${new Date(local.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}).`),
        h('button', { type: 'button', class: 'pbtn pbtn--primary pbtn--sm', onclick: () => { apply(local.s); restoreBar.hidden = true; dirty.on = true; toast('Rascunho restaurado.'); } }, 'Restaurar'),
        h('button', { type: 'button', class: 'pbtn pbtn--ghost pbtn--sm', onclick: () => { localStorage.removeItem(draftKey(currentId)); restoreBar.hidden = true; } }, 'Descartar'),
      );
    }
  } catch {
    /* ignora */
  }
  if (!post) title.focus();
}
