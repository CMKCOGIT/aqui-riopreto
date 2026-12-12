-- =============================================================================
--  Aqui é Rio Preto — banco de dados (Supabase / Postgres 15+)
--
--  Como usar: Supabase → SQL Editor → New query → cole este arquivo inteiro → Run.
--  O script é idempotente: pode ser executado de novo sem apagar nada.
--
--  O que ele cria:
--    • categories     editorias das matérias (Cidade, Trânsito...)
--    • posts          matérias: rascunho, publicada, agendada (published_at no futuro)
--    • editors        quem pode entrar no /painel (ligado ao Supabase Auth)
--    • integrations   tokens e caches de integrações (só o servidor lê)
--    • site_settings  ajustes editáveis no painel (ex.: número de seguidores manual)
--    • post_feed      view pública usada pelo site (já traz a categoria)
--    • category_stats view com o total de matérias publicadas por categoria
--    • bucket "midia" no Storage para as capas e imagens das matérias
--    • RLS: o público só lê o que está publicado; só editores escrevem
-- =============================================================================

create schema if not exists private;

-- -----------------------------------------------------------------------------
-- Editores (quem acessa o painel)
-- -----------------------------------------------------------------------------
create table if not exists public.editors (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  name       text not null default 'Redação',
  created_at timestamptz not null default now()
);
comment on table public.editors is 'Usuários do Supabase Auth autorizados a usar o /painel.';

-- Função auxiliar das policies: fica no schema "private" (não exposto pela API).
create or replace function private.is_editor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.editors e where e.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_editor() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_editor() to authenticated;

-- -----------------------------------------------------------------------------
-- Categorias
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 1 and 60),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  description text check (char_length(description) <= 300),
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Matérias
--   body: lista de blocos JSON, na ordem em que aparecem:
--     {"type":"text",  "html":"<p>…</p>"}
--     {"type":"image", "url":"…", "alt":"…", "caption":"…", "credit":"…"}
--     {"type":"embed", "url":"https://youtube.com/… ou https://instagram.com/p/…"}
--     {"type":"link",  "url":"…", "label":"…"}
-- -----------------------------------------------------------------------------
create table if not exists public.posts (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  title           text not null check (char_length(title) between 1 and 200),
  subtitle        text check (char_length(subtitle) <= 400),
  excerpt         text check (char_length(excerpt) <= 400),
  category_id     bigint references public.categories (id) on delete set null,
  cover_url       text check (cover_url ~ '^https?://'),
  cover_alt       text check (char_length(cover_alt) <= 300),
  cover_credit    text check (char_length(cover_credit) <= 120),
  body            jsonb not null default '[]'::jsonb check (jsonb_typeof(body) = 'array'),
  status          text not null default 'draft' check (status in ('draft', 'published')),
  published_at    timestamptz,
  is_urgent       boolean not null default false,
  urgent_until    timestamptz,
  is_featured     boolean not null default false,
  author_name     text check (char_length(author_name) <= 80),
  reading_minutes smallint not null default 1 check (reading_minutes between 1 and 240),
  source          text not null default 'editor' check (source in ('editor', 'import')),
  source_ref      text check (char_length(source_ref) <= 500),
  search          tsvector generated always as (
                    setweight(to_tsvector('portuguese', coalesce(title, '')), 'A') ||
                    setweight(to_tsvector('portuguese', coalesce(subtitle, '') || ' ' || coalesce(excerpt, '')), 'B') ||
                    setweight(jsonb_to_tsvector('portuguese', body, '["string"]'), 'D')
                  ) stored,
  created_by      uuid default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint posts_published_has_date check (status <> 'published' or published_at is not null)
);
comment on column public.posts.published_at is 'Publicada + data no futuro = agendada (só aparece no site a partir dessa data).';
comment on column public.posts.urgent_until is 'Até quando a faixa vermelha "Agora" fica no ar. Vazio = até desmarcar.';
comment on column public.posts.source_ref is 'Identificador de origem nas importações (evita importar a mesma matéria duas vezes).';

create index if not exists posts_feed_idx      on public.posts (published_at desc) where status = 'published';
create index if not exists posts_category_idx  on public.posts (category_id, published_at desc);
create index if not exists posts_urgent_idx    on public.posts (published_at desc) where is_urgent and status = 'published';
create index if not exists posts_created_by_idx on public.posts (created_by);
create index if not exists posts_search_idx    on public.posts using gin (search);
create unique index if not exists posts_source_ref_key on public.posts (source, source_ref) where source_ref is not null;

-- updated_at automático + data de publicação preenchida ao publicar
create or replace function private.posts_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  if not new.is_urgent then
    new.urgent_until := null;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_before_write on public.posts;
create trigger posts_before_write
  before insert or update on public.posts
  for each row execute function private.posts_before_write();

-- -----------------------------------------------------------------------------
-- Integrações (token do Instagram, caches). Sem policies: só service_role acessa.
-- -----------------------------------------------------------------------------
create table if not exists public.integrations (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Ajustes do site (editáveis no painel; leitura pública)
--   instagram_stats: {"followers": 379000, "posts": 18000}  → usado se não houver token do Instagram
-- -----------------------------------------------------------------------------
create table if not exists public.site_settings (
  key        text primary key check (key ~ '^[a-z0-9_]{1,60}$'),
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Views públicas (security_invoker: respeitam o RLS de quem consulta)
-- -----------------------------------------------------------------------------
create or replace view public.post_feed
with (security_invoker = true) as
select
  p.id,
  p.slug,
  p.title,
  p.subtitle,
  p.excerpt,
  p.cover_url,
  p.cover_alt,
  p.cover_credit,
  p.status,
  p.published_at,
  p.is_featured,
  p.is_urgent,
  p.urgent_until,
  (p.is_urgent and (p.urgent_until is null or p.urgent_until > now())) as urgent_now,
  p.reading_minutes,
  p.author_name,
  p.category_id,
  c.slug as category_slug,
  c.name as category_name,
  p.search,
  p.updated_at
from public.posts p
left join public.categories c on c.id = p.category_id;

create or replace view public.category_stats
with (security_invoker = true) as
select
  c.id,
  c.name,
  c.slug,
  c.position,
  count(p.id) filter (where p.status = 'published' and p.published_at <= now()) as published_count
from public.categories c
left join public.posts p on p.category_id = c.id
group by c.id;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.editors      enable row level security;
alter table public.categories   enable row level security;
alter table public.posts        enable row level security;
alter table public.integrations enable row level security;
alter table public.site_settings enable row level security;

-- editors: cada um enxerga só o próprio cadastro (o painel usa isso para saber se é editor)
drop policy if exists "editors: ver o próprio cadastro" on public.editors;
create policy "editors: ver o próprio cadastro" on public.editors
  for select to authenticated
  using (user_id = (select auth.uid()));

-- categories: leitura pública, escrita só de editores
drop policy if exists "categories: leitura pública" on public.categories;
create policy "categories: leitura pública" on public.categories
  for select to anon, authenticated
  using (true);

drop policy if exists "categories: editores inserem" on public.categories;
create policy "categories: editores inserem" on public.categories
  for insert to authenticated
  with check ((select private.is_editor()));

drop policy if exists "categories: editores editam" on public.categories;
create policy "categories: editores editam" on public.categories
  for update to authenticated
  using ((select private.is_editor()))
  with check ((select private.is_editor()));

drop policy if exists "categories: editores excluem" on public.categories;
create policy "categories: editores excluem" on public.categories
  for delete to authenticated
  using ((select private.is_editor()));

-- posts: o público lê só o que já está publicado; editores fazem tudo
drop policy if exists "posts: leitura pública das publicadas" on public.posts;
create policy "posts: leitura pública das publicadas" on public.posts
  for select to anon, authenticated
  using (status = 'published' and published_at <= now());

drop policy if exists "posts: editores leem tudo" on public.posts;
create policy "posts: editores leem tudo" on public.posts
  for select to authenticated
  using ((select private.is_editor()));

drop policy if exists "posts: editores inserem" on public.posts;
create policy "posts: editores inserem" on public.posts
  for insert to authenticated
  with check ((select private.is_editor()));

drop policy if exists "posts: editores editam" on public.posts;
create policy "posts: editores editam" on public.posts
  for update to authenticated
  using ((select private.is_editor()))
  with check ((select private.is_editor()));

drop policy if exists "posts: editores excluem" on public.posts;
create policy "posts: editores excluem" on public.posts
  for delete to authenticated
  using ((select private.is_editor()));

-- site_settings: leitura pública, escrita só de editores
drop policy if exists "site_settings: leitura pública" on public.site_settings;
create policy "site_settings: leitura pública" on public.site_settings
  for select to anon, authenticated
  using (true);

drop policy if exists "site_settings: editores gravam" on public.site_settings;
create policy "site_settings: editores gravam" on public.site_settings
  for insert to authenticated
  with check ((select private.is_editor()));

drop policy if exists "site_settings: editores editam" on public.site_settings;
create policy "site_settings: editores editam" on public.site_settings
  for update to authenticated
  using ((select private.is_editor()))
  with check ((select private.is_editor()));

-- Permissões explícitas (não dependem dos padrões do projeto)
revoke all on public.editors, public.categories, public.posts, public.integrations, public.site_settings,
              public.post_feed, public.category_stats from anon, authenticated;
grant select on public.categories, public.posts, public.post_feed, public.category_stats, public.site_settings to anon, authenticated;
grant insert, update, delete on public.categories, public.posts to authenticated;
grant insert, update on public.site_settings to authenticated;
grant select on public.editors to authenticated;
grant all on public.integrations to service_role;

-- -----------------------------------------------------------------------------
-- Storage: bucket público "midia" (capas e imagens das matérias, até 5 MB)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('midia', 'midia', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "midia: editores listam" on storage.objects;
create policy "midia: editores listam" on storage.objects
  for select to authenticated
  using (bucket_id = 'midia' and (select private.is_editor()));

drop policy if exists "midia: editores enviam" on storage.objects;
create policy "midia: editores enviam" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'midia' and (select private.is_editor()));

drop policy if exists "midia: editores substituem" on storage.objects;
create policy "midia: editores substituem" on storage.objects
  for update to authenticated
  using (bucket_id = 'midia' and (select private.is_editor()))
  with check (bucket_id = 'midia' and (select private.is_editor()));

drop policy if exists "midia: editores excluem" on storage.objects;
create policy "midia: editores excluem" on storage.objects
  for delete to authenticated
  using (bucket_id = 'midia' and (select private.is_editor()));

-- -----------------------------------------------------------------------------
-- Categorias iniciais (proposta; dá para renomear/excluir no painel)
-- -----------------------------------------------------------------------------
insert into public.categories (name, slug, position) values
  ('Cidade',        'cidade',      1),
  ('Trânsito',      'transito',    2),
  ('Clima e tempo', 'clima',       3),
  ('Eventos',       'eventos',     4),
  ('Indicações',    'indicacoes',  5),
  ('Humor',         'humor',       6),
  ('Parceiros',     'parceiros',   7)
on conflict (slug) do nothing;

insert into public.site_settings (key, value) values
  ('instagram_stats', '{"followers": 379000, "posts": 18000}')
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- Editor inicial
--   1) Supabase → Authentication → Users → Add user → Create new user
--      e-mail: dev.aquiriopreto@gmail.com (marque "Auto Confirm User")
--   2) Rode este script (ou só o bloco abaixo) de novo.
--   Para outro editor: repita com o e-mail dele.
-- -----------------------------------------------------------------------------
insert into public.editors (user_id, email, name)
select id, email, 'Redação'
from auth.users
where email = 'dev.aquiriopreto@gmail.com'
on conflict (user_id) do nothing;
