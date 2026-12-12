import './painel.css';
import { sb, supabaseReady, errMsg } from './sb';
import { h, icon, toast, dirty } from './ui';
import { listView } from './views/list';
import { editorView } from './views/editor';
import { categoriesView } from './views/categories';
import { importView } from './views/importer';
import { settingsView } from './views/settings';

const root = document.getElementById('painel')!;
type Editor = { name: string; email: string };
let me: Editor | null = null;

window.addEventListener('beforeunload', (e) => {
  if (dirty.on) e.preventDefault();
});

const brand = () =>
  h('a', { class: 'pbrand', href: '/' , title: 'Ver o site'},
    h('img', { src: '/brand/logo.webp', alt: '', width: 512, height: 512 }),
    h('span', {}, h('strong', {}, 'Aqui é Rio Preto'), h('small', {}, 'Painel da redação')),
  );

function screen(...children: Node[]) {
  root.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'auth__card' }, brand(), ...children)));
}

/* ------------------------------ sem configuração ------------------------------ */
function notConfigured() {
  screen(
    h('h1', { class: 'auth__title' }, 'Falta conectar o Supabase'),
    h('p', {}, 'Cadastre estas variáveis na Vercel (Settings → Environment Variables) e faça um novo deploy:'),
    h('ul', { class: 'auth__list' },
      h('li', {}, h('code', {}, 'NEXT_PUBLIC_SUPABASE_URL')),
      h('li', {}, h('code', {}, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), ' (a integração Supabase ↔ Vercel já cria as duas)'),
    ),
    h('p', { class: 'auth__muted' }, 'O passo a passo completo está no README do projeto.'),
  );
}

/* ------------------------------ login ------------------------------ */
function loginView(message?: string) {
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true, placeholder: 'voce@exemplo.com' }) as HTMLInputElement;
  const pass = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true, minlength: 6 }) as HTMLInputElement;
  const status = h('p', { class: 'auth__status', role: 'alert' }, message ?? '');
  const submit = h('button', { class: 'pbtn pbtn--primary pbtn--block', type: 'submit' }, 'Entrar') as HTMLButtonElement;
  const form = h('form', { class: 'auth__form' },
    h('label', { class: 'pfield' }, h('span', {}, 'E-mail'), email),
    h('label', { class: 'pfield' }, h('span', {}, 'Senha'), pass),
    status,
    submit,
    h('button', { class: 'auth__link', type: 'button', onclick: () => forgotView(email.value) }, 'Esqueci minha senha'),
  ) as HTMLFormElement;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    status.textContent = '';
    const { error } = await sb().auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
    submit.disabled = false;
    if (error) status.textContent = errMsg(error);
  });
  screen(h('h1', { class: 'auth__title' }, 'Entrar no painel'), form);
  email.focus();
}

function forgotView(prefill = '') {
  const email = h('input', { type: 'email', required: true, value: prefill, autocomplete: 'username' }) as HTMLInputElement;
  const status = h('p', { class: 'auth__status', role: 'status' });
  const submit = h('button', { class: 'pbtn pbtn--primary pbtn--block', type: 'submit' }, 'Enviar link') as HTMLButtonElement;
  const form = h('form', { class: 'auth__form' },
    h('label', { class: 'pfield' }, h('span', {}, 'E-mail cadastrado'), email),
    status,
    submit,
    h('button', { class: 'auth__link', type: 'button', onclick: () => loginView() }, 'Voltar para o login'),
  ) as HTMLFormElement;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    const { error } = await sb().auth.resetPasswordForEmail(email.value.trim(), { redirectTo: `${location.origin}/painel/` });
    submit.disabled = false;
    status.textContent = error ? errMsg(error) : 'Pronto! Se o e-mail estiver cadastrado, chega um link para criar uma nova senha.';
  });
  screen(h('h1', { class: 'auth__title' }, 'Recuperar senha'), form);
}

export function newPasswordForm(onDone: () => void) {
  const pass = h('input', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }) as HTMLInputElement;
  const pass2 = h('input', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }) as HTMLInputElement;
  const status = h('p', { class: 'auth__status', role: 'alert' });
  const submit = h('button', { class: 'pbtn pbtn--primary pbtn--block', type: 'submit' }, 'Salvar nova senha') as HTMLButtonElement;
  const form = h('form', { class: 'auth__form' },
    h('label', { class: 'pfield' }, h('span', {}, 'Nova senha (mínimo 8 caracteres)'), pass),
    h('label', { class: 'pfield' }, h('span', {}, 'Repita a senha'), pass2),
    status,
    submit,
  ) as HTMLFormElement;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (pass.value !== pass2.value) {
      status.textContent = 'As senhas não são iguais.';
      return;
    }
    submit.disabled = true;
    const { error } = await sb().auth.updateUser({ password: pass.value });
    submit.disabled = false;
    if (error) status.textContent = errMsg(error);
    else {
      toast('Senha atualizada.');
      onDone();
    }
  });
  return form;
}

function notEditor(email: string) {
  screen(
    h('h1', { class: 'auth__title' }, 'Sem acesso de editor'),
    h('p', {}, `O usuário ${email} entrou, mas ainda não está na lista de editores.`),
    h('p', { class: 'auth__muted' }, 'No Supabase → SQL Editor, rode:'),
    h('pre', { class: 'auth__code' }, `insert into public.editors (user_id, email, name)\nselect id, email, 'Redação' from auth.users\nwhere email = '${email}';`),
    h('button', { class: 'pbtn pbtn--ghost pbtn--block', type: 'button', onclick: () => void sb().auth.signOut() }, 'Sair'),
  );
}

/* ------------------------------ app ------------------------------ */
const NAV = [
  { href: '#/materias', label: 'Matérias', icon: 'i-layers' },
  { href: '#/nova', label: 'Nova matéria', icon: 'i-edit' },
  { href: '#/categorias', label: 'Categorias', icon: 'i-pin' },
  { href: '#/importar', label: 'Importar', icon: 'i-arrow-down' },
  { href: '#/ajustes', label: 'Ajustes', icon: 'i-star' },
];

let main: HTMLElement | null = null;

function shell() {
  main = h('main', { class: 'pmain', id: 'conteudo', tabindex: '-1' });
  const nav = h('nav', { class: 'pnav', 'aria-label': 'Painel' },
    ...NAV.map((n) => h('a', { href: n.href, class: 'pnav__link', 'data-route': n.href }, icon(n.icon), h('span', {}, n.label))),
  );
  const side = h('aside', { class: 'pside' },
    brand(),
    nav,
    h('div', { class: 'pside__foot' },
      h('a', { class: 'pside__site', href: '/', target: '_blank', rel: 'noopener' }, icon('i-arrow-up-right'), 'Ver o site'),
      h('p', { class: 'pside__me' }, h('strong', {}, me?.name ?? ''), h('small', {}, me?.email ?? '')),
      h('button', { class: 'pbtn pbtn--ghost pbtn--sm', type: 'button', onclick: async () => {
        await sb().auth.signOut();
      } }, 'Sair'),
    ),
  );
  root.replaceChildren(h('div', { class: 'app' }, side, main));
}

let lastHash = location.hash;
async function route() {
  if (!me) return;
  if (dirty.on && location.hash !== lastHash) {
    if (!window.confirm('Há alterações não salvas. Sair mesmo assim?')) {
      history.replaceState(null, '', lastHash || '#/materias');
      return;
    }
    dirty.on = false;
  }
  lastHash = location.hash;
  if (!main) shell();
  const hash = location.hash || '#/materias';
  document.querySelectorAll<HTMLAnchorElement>('.pnav__link').forEach((a) => {
    const on = hash === a.dataset.route || (a.dataset.route === '#/materias' && hash.startsWith('#/editar'));
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const [, view, arg] = hash.split('/');
  const target = main!;
  target.replaceChildren(h('p', { class: 'ploading' }, 'Carregando…'));
  try {
    if (view === 'nova') await editorView(target, null);
    else if (view === 'editar' && arg) await editorView(target, arg);
    else if (view === 'categorias') await categoriesView(target);
    else if (view === 'importar') await importView(target);
    else if (view === 'ajustes') await settingsView(target, me);
    else await listView(target);
  } catch (err) {
    target.replaceChildren(h('div', { class: 'pempty' }, h('p', {}, `Erro: ${errMsg(err)}`)));
  }
  target.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => void route());

async function enter() {
  const { data } = await sb().auth.getUser();
  const user = data.user;
  if (!user) return loginView();
  const { data: row, error } = await sb().from('editors').select('name,email').eq('user_id', user.id).maybeSingle();
  if (error) return loginView(errMsg(error));
  if (!row) return notEditor(user.email ?? '');
  me = row as Editor;
  main = null;
  await route();
}

async function boot() {
  if (!supabaseReady) return notConfigured();
  let recovering = false;
  sb().auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      recovering = true;
      screen(h('h1', { class: 'auth__title' }, 'Criar nova senha'), newPasswordForm(() => {
        recovering = false;
        void enter();
      }));
    } else if (event === 'SIGNED_OUT') {
      me = null;
      main = null;
      loginView();
    } else if (event === 'SIGNED_IN' && !me && !recovering) {
      window.setTimeout(() => void enter(), 0);
    }
  });
  const { data } = await sb().auth.getSession();
  if (!recovering) {
    if (data.session) await enter();
    else loginView();
  }
}

void boot();
