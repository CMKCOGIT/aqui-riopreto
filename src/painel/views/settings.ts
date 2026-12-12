import { sb, errMsg } from '../sb';
import { h, toast } from '../ui';
import { newPasswordForm } from '../main';

export async function settingsView(el: HTMLElement, me: { name: string; email: string } | null) {
  const { data } = await sb().from('site_settings').select('value').eq('key', 'instagram_stats').maybeSingle();
  const v = (data?.value ?? {}) as { followers?: number; posts?: number };
  const followers = h('input', { class: 'pinput', type: 'number', min: 1000, step: 100, value: v.followers ?? 379000, required: true }) as HTMLInputElement;
  const posts = h('input', { class: 'pinput', type: 'number', min: 0, step: 100, value: v.posts ?? 18000 }) as HTMLInputElement;
  const live = h('p', { class: 'pnote' }, 'Verificando a conexão com o Instagram…');

  const statsForm = h('form', { class: 'pform' },
    h('div', { class: 'pgrid2' },
      h('label', { class: 'pfield' }, h('span', {}, 'Seguidores'), followers),
      h('label', { class: 'pfield' }, h('span', {}, 'Publicações'), posts),
    ),
    live,
    h('button', { class: 'pbtn pbtn--primary', type: 'submit' }, 'Salvar números'),
  ) as HTMLFormElement;
  statsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = { followers: Math.round(Number(followers.value)), posts: Math.round(Number(posts.value)) || null };
    const { error } = await sb().from('site_settings').upsert({ key: 'instagram_stats', value, updated_at: new Date().toISOString() });
    if (error) return toast(errMsg(error), 'error');
    try {
      sessionStorage.removeItem('arp:ig');
    } catch {
      /* ok */
    }
    toast('Números salvos. No site, atualizam em até 1 hora.');
  });

  fetch('/api/instagram')
    .then((r) => (r.ok ? r.json() : null))
    .then((s: { source?: string; followers?: number } | null) => {
      if (!s) live.textContent = 'Não consegui consultar /api/instagram agora.';
      else if (s.source === 'instagram')
        live.textContent = `✓ Conectado ao Instagram: ${new Intl.NumberFormat('pt-BR').format(s.followers ?? 0)} seguidores (automático). Os números acima só valem se a conexão cair.`;
      else live.textContent = 'Instagram ainda não conectado: o site usa os números acima. Veja no README como ligar a atualização automática.';
    })
    .catch(() => (live.textContent = 'Não consegui consultar /api/instagram agora.'));

  el.replaceChildren(
    h('header', { class: 'phead' }, h('div', {}, h('h1', { class: 'phead__title' }, 'Ajustes'))),
    h('section', { class: 'pcard' },
      h('h2', { class: 'pcard__title' }, 'Números do Instagram'),
      h('p', { class: 'pnote' }, 'Aparecem no site (“379 mil seguidores”). Com o token do Instagram configurado, atualizam sozinhos.'),
      statsForm,
    ),
    h('section', { class: 'pcard' },
      h('h2', { class: 'pcard__title' }, 'Sua conta'),
      h('p', {}, h('strong', {}, me?.name ?? ''), ' · ', me?.email ?? ''),
      h('details', { class: 'pdetails' }, h('summary', {}, 'Trocar senha'), newPasswordForm(() => {})),
      h('button', { class: 'pbtn pbtn--ghost', type: 'button', onclick: () => void sb().auth.signOut() }, 'Sair do painel'),
    ),
  );
}
