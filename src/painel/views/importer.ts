import { sb, errMsg, type Category } from '../sb';
import { h, icon, toast, fmtDate, slugify } from '../ui';
import { parseAny, CSV_TEMPLATE, excerptOf, readingMinutes, type ImportItem } from '../import-parse';
import { compressImage, uploadImage } from '../image';

/**
 * Importar matérias de uma base existente:
 *   • WordPress: Ferramentas → Exportar → "Posts" (.xml)
 *   • Planilha CSV (modelo para baixar)  • JSON (lista de matérias)
 * Tudo passa por uma revisão antes de gravar; nada é importado duas vezes (source_ref).
 */
export async function importView(el: HTMLElement) {
  let items: (ImportItem & { selected: boolean; exists: boolean })[] = [];
  const file = h('input', { type: 'file', accept: '.xml,.json,.csv,.txt,application/json,text/csv,text/xml', class: 'visually-hidden', id: 'import-file' }) as HTMLInputElement;
  const paste = h('textarea', { class: 'pinput pinput--code', rows: 5, placeholder: 'Ou cole aqui o conteúdo (JSON, CSV ou XML do WordPress)…', 'aria-label': 'Conteúdo para importar' }) as HTMLTextAreaElement;
  const review = h('div', { class: 'preview-import' });
  const asDraft = h('input', { type: 'checkbox', class: 'pswitch', checked: true }) as HTMLInputElement;
  const createCats = h('input', { type: 'checkbox', class: 'pswitch', checked: true }) as HTMLInputElement;
  const copyImages = h('input', { type: 'checkbox', class: 'pswitch' }) as HTMLInputElement;
  const progress = h('p', { class: 'pnote', role: 'status', 'aria-live': 'polite' });

  const downloadTemplate = () => {
    const blob = new Blob(['﻿' + CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'modelo-importacao-materias.csv' });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  async function analyze(name: string, text: string) {
    try {
      const parsed = parseAny(name, text);
      if (!parsed.length) {
        review.replaceChildren(h('p', { class: 'pempty' }, 'Nenhuma matéria encontrada nesse arquivo. Confira o formato (veja os modelos acima).'));
        return;
      }
      // já existe? (mesma origem ou mesmo slug)
      const refs = parsed.map((p) => p.source_ref).filter(Boolean) as string[];
      const slugs = parsed.map((p) => p.slug);
      const [byRef, bySlug] = await Promise.all([
        refs.length ? sb().from('posts').select('source_ref').in('source_ref', refs.slice(0, 500)) : Promise.resolve({ data: [] }),
        sb().from('posts').select('slug').in('slug', slugs.slice(0, 500)),
      ]);
      const seenRefs = new Set(((byRef.data ?? []) as { source_ref: string }[]).map((r) => r.source_ref));
      const seenSlugs = new Set(((bySlug.data ?? []) as { slug: string }[]).map((r) => r.slug));
      items = parsed.map((p) => {
        const exists = Boolean(p.source_ref && seenRefs.has(p.source_ref));
        if (!exists && seenSlugs.has(p.slug)) p.warnings.push('endereço já usado: vai ganhar um sufixo');
        return { ...p, selected: !exists, exists };
      });
      renderReview();
    } catch (err) {
      review.replaceChildren(h('p', { class: 'pempty' }, `Não consegui ler o arquivo: ${errMsg(err)}`));
    }
  }

  function renderReview() {
    const selectedCount = items.filter((i) => i.selected).length;
    const all = h('input', { type: 'checkbox', checked: selectedCount === items.length, 'aria-label': 'Selecionar todas' }) as HTMLInputElement;
    all.addEventListener('change', () => {
      items.forEach((i) => (i.selected = all.checked && !i.exists));
      renderReview();
    });
    const rows = items.map((it) => {
      const cb = h('input', { type: 'checkbox', checked: it.selected, disabled: it.exists, 'aria-label': `Importar “${it.title}”` }) as HTMLInputElement;
      cb.addEventListener('change', () => {
        it.selected = cb.checked;
        btn.textContent = `Importar ${items.filter((i) => i.selected).length} matéria(s)`;
      });
      return h('tr', { class: it.exists ? 'is-muted' : '' },
        h('td', {}, cb),
        h('td', {}, h('strong', {}, it.title), it.warnings.length || it.exists ? h('small', { class: 'pwarn' }, it.exists ? 'já importada antes' : it.warnings.join(' · ')) : null),
        h('td', {}, it.category ?? '—'),
        h('td', {}, fmtDate(it.published_at)),
        h('td', {}, it.status === 'published' ? 'Publicada' : 'Rascunho'),
        h('td', {}, `${it.body.length} bloco(s)${it.cover_url ? ' · capa' : ''}`),
      );
    });
    const btn = h('button', { class: 'pbtn pbtn--primary', type: 'button', disabled: !selectedCount, onclick: () => void run(btn) }, `Importar ${selectedCount} matéria(s)`) as HTMLButtonElement;
    review.replaceChildren(
      h('h2', { class: 'pcard__title' }, `Revisão: ${items.length} encontrada(s)`),
      h('div', { class: 'ptable-wrap' },
        h('table', { class: 'ptable' },
          h('thead', {}, h('tr', {}, h('th', {}, all), h('th', {}, 'Título'), h('th', {}, 'Categoria'), h('th', {}, 'Data'), h('th', {}, 'Situação'), h('th', {}, 'Conteúdo'))),
          h('tbody', {}, ...rows),
        ),
      ),
      h('div', { class: 'popts' },
        h('label', { class: 'ptoggle' }, asDraft, h('span', {}, h('strong', {}, 'Importar tudo como rascunho'), h('small', {}, 'Recomendado: revise antes de publicar. Desmarcado, mantém a situação original.'))),
        h('label', { class: 'ptoggle' }, createCats, h('span', {}, h('strong', {}, 'Criar categorias que não existem'), h('small', {}, 'Senão, ficam sem categoria.'))),
        h('label', { class: 'ptoggle' }, copyImages, h('span', {}, h('strong', {}, 'Copiar as capas para o Supabase'), h('small', {}, 'Útil se o site antigo vai sair do ar. Se o servidor antigo bloquear, mantém o link original.'))),
      ),
      h('div', { class: 'pactions' }, btn),
      progress,
    );
  }

  async function ensureCategories(names: string[]) {
    const { data } = await sb().from('categories').select('id,name,slug,description,position');
    const cats = (data ?? []) as Category[];
    const map = new Map<string, number>();
    cats.forEach((c) => {
      map.set(c.name.toLowerCase(), c.id);
      map.set(c.slug, c.id);
    });
    if (createCats.checked) {
      for (const n of names) {
        if (map.has(n.toLowerCase()) || map.has(slugify(n))) continue;
        const { data: created, error } = await sb().from('categories').insert({ name: n.slice(0, 60), slug: slugify(n), position: cats.length + map.size }).select('id').single();
        if (!error && created) map.set(n.toLowerCase(), (created as { id: number }).id);
      }
    }
    return (name: string | null) => (name ? map.get(name.toLowerCase()) ?? map.get(slugify(name)) ?? null : null);
  }

  async function maybeCopy(url: string | null) {
    if (!url || !copyImages.checked) return url;
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) return url;
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) return url;
      return await uploadImage(await compressImage(new File([blob], 'capa', { type: blob.type })), 'importadas');
    } catch {
      return url;
    }
  }

  async function run(btn: HTMLButtonElement) {
    const chosen = items.filter((i) => i.selected && !i.exists);
    if (!chosen.length) return;
    btn.disabled = true;
    let ok = 0;
    let failed = 0;
    try {
      const catOf = await ensureCategories([...new Set(chosen.map((c) => c.category).filter(Boolean) as string[])]);
      const { data: existing } = await sb().from('posts').select('slug').in('slug', chosen.map((c) => c.slug));
      const used = new Set(((existing ?? []) as { slug: string }[]).map((r) => r.slug));
      for (let i = 0; i < chosen.length; i++) {
        const it = chosen[i]!;
        progress.textContent = `Importando ${i + 1} de ${chosen.length}: ${it.title}`;
        let slug = it.slug;
        for (let n = 2; used.has(slug); n++) slug = `${it.slug}-${n}`;
        used.add(slug);
        const published = !asDraft.checked && it.status === 'published';
        const row = {
          slug,
          title: it.title,
          subtitle: it.subtitle,
          excerpt: it.subtitle ? null : excerptOf(it.body),
          category_id: catOf(it.category),
          cover_url: await maybeCopy(it.cover_url),
          cover_alt: it.cover_alt,
          body: it.body,
          status: published ? 'published' : 'draft',
          published_at: published ? it.published_at ?? new Date().toISOString() : it.published_at,
          author_name: it.author_name,
          reading_minutes: readingMinutes(it.body),
          source: 'import',
          source_ref: it.source_ref,
        };
        const { error } = await sb().from('posts').insert(row);
        if (error) {
          failed++;
          it.warnings.push(errMsg(error));
        } else {
          ok++;
          it.exists = true;
          it.selected = false;
        }
      }
      toast(`${ok} matéria(s) importada(s)${failed ? `, ${failed} com erro` : ''}.`, failed ? 'error' : 'ok');
      renderReview();
      progress.textContent = `Concluído: ${ok} importada(s)${failed ? `, ${failed} com erro (veja na lista)` : ''}. Elas estão em Matérias${asDraft.checked ? ' → Rascunhos' : ''}.`;
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      btn.disabled = false;
    }
  }

  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    if (f.size > 40 * 1024 * 1024) return toast('Arquivo muito grande (máx. 40 MB).', 'error');
    review.replaceChildren(h('p', { class: 'ploading' }, `Lendo ${f.name}…`));
    await analyze(f.name, await f.text());
    file.value = '';
  });

  el.replaceChildren(
    h('header', { class: 'phead' },
      h('div', {}, h('h1', { class: 'phead__title' }, 'Importar matérias'), h('p', { class: 'phead__sub' }, 'Traga matérias de um site antigo ou de uma planilha. Você revisa tudo antes de gravar.')),
    ),
    h('section', { class: 'pcard' },
      h('div', { class: 'pformats' },
        h('div', {}, h('strong', {}, 'WordPress'), h('small', {}, 'No painel do WordPress: Ferramentas → Exportar → Posts. Envie o arquivo .xml.')),
        h('div', {}, h('strong', {}, 'Planilha (CSV)'), h('small', {}, 'Colunas: titulo, subtitulo, categoria, data, status, capa_url, autor, conteudo_html.'), h('button', { class: 'pbtn pbtn--ghost pbtn--sm', type: 'button', onclick: downloadTemplate }, icon('i-arrow-down'), 'Baixar modelo')),
        h('div', {}, h('strong', {}, 'JSON'), h('small', {}, 'Lista de objetos com title, subtitle, category, published_at, cover_url e html (ou body em blocos).')),
      ),
      h('label', { class: 'pdrop', for: 'import-file' }, icon('i-arrow-down'), h('strong', {}, 'Escolher arquivo'), h('small', {}, '.xml, .csv ou .json')),
      file,
      paste,
      h('div', { class: 'pactions' }, h('button', { class: 'pbtn pbtn--ghost', type: 'button', onclick: () => paste.value.trim() && void analyze('colado', paste.value) }, 'Analisar texto colado')),
    ),
    h('section', { class: 'pcard' }, review),
  );
  review.append(h('p', { class: 'pnote' }, 'A revisão aparece aqui depois de escolher o arquivo.'));
}
