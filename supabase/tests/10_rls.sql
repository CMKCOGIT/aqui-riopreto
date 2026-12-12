\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
 ('11111111-1111-1111-1111-111111111111','dev.aquiriopreto@gmail.com'),
 ('22222222-2222-2222-2222-222222222222','intruso@example.com');
-- bootstrap do editor (último bloco do script)
insert into public.editors (user_id, email, name) select id, email, 'Redação' from auth.users where email='dev.aquiriopreto@gmail.com' on conflict (user_id) do nothing;

-- ===== editor =====
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into posts (slug,title,status,body,category_id) values ('rascunho','Rascunho', 'draft','[{"type":"text","html":"<p>Calor de <strong>40 graus</strong> na represa</p>"}]',1);
insert into posts (slug,title,status,is_urgent) values ('publicada','Publicada agora','published',true);
insert into posts (slug,title,status,published_at) values ('agendada','Agendada','published', now() + interval '1 day');
insert into posts (slug,title,status,published_at,is_urgent,urgent_until) values ('urgente-vencido','Urgente vencido','published', now() - interval '2 hours', true, now() - interval '1 hour');
insert into categories (name, slug) values ('Teste','teste');
update posts set title='Rascunho editado' where slug='rascunho';
do $$ begin
  assert (select count(*) from posts) = 4, 'editor deveria ver 4 posts';
  assert (select created_by from posts where slug='rascunho') = '11111111-1111-1111-1111-111111111111', 'created_by';
  assert (select published_at is not null from posts where slug='publicada'), 'published_at automático';
  assert (select count(*) from post_feed where urgent_now) = 1, 'urgent_now';
  assert (select count(*) from posts where search @@ websearch_to_tsquery('portuguese','represa')) = 1, 'busca no corpo';
  assert (select editors.name from editors) = 'Redação', 'editor vê o próprio cadastro';
end $$;
update site_settings set value='{"followers":380000,"posts":18100}' where key='instagram_stats';
insert into storage.objects (bucket_id, name) values ('midia','capas/a.webp');

-- ===== anônimo =====
reset role; set role anon; select set_config('request.jwt.claim.sub','',false);
do $$ begin
  assert (select count(*) from posts) = 2, 'anon vê só as 2 publicadas e já no ar';
  assert (select count(*) from post_feed) = 2, 'feed anon';
  assert not exists (select 1 from post_feed where slug in ('rascunho','agendada')), 'nada de rascunho/agendada';
  assert (select published_count from category_stats where slug='cidade') = 0, 'contagem ignora rascunho';
  assert (select count(*) from categories) = 8, 'categorias públicas';
  assert (select (value->>'followers')::int from site_settings where key='instagram_stats') = 380000, 'ajustes públicos';
end $$;
do $$ begin
  begin insert into posts (slug,title) values ('hack','x'); raise exception 'anon inseriu!';
  exception when insufficient_privilege then null; end;
  begin perform * from editors; raise exception 'anon leu editors!';
  exception when insufficient_privilege then null; end;
  begin perform * from integrations; raise exception 'anon leu integrations!';
  exception when insufficient_privilege then null; end;
end $$;

-- ===== autenticado que não é editor =====
reset role; set role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
do $$ declare n int; begin
  assert (select count(*) from posts) = 2, 'intruso vê só publicadas';
  assert (select count(*) from editors) = 0, 'intruso não vê editors';
  begin insert into posts (slug,title) values ('hack','x'); raise exception 'intruso inseriu!';
  exception when insufficient_privilege then null; end;
  update posts set title='hackeado' where slug='publicada'; get diagnostics n = row_count; assert n = 0, 'intruso editou';
  delete from posts; get diagnostics n = row_count; assert n = 0, 'intruso excluiu';
  delete from categories; get diagnostics n = row_count; assert n = 0, 'intruso excluiu categorias';
  begin insert into storage.objects (bucket_id,name) values ('midia','x.png'); raise exception 'intruso subiu arquivo!';
  exception when insufficient_privilege then null; end;
  begin perform * from integrations; raise exception 'intruso leu integrations!';
  exception when insufficient_privilege then null; end;
  update site_settings set value='{"followers":1}' where key='instagram_stats'; get diagnostics n = row_count; assert n = 0, 'intruso editou ajustes';
end $$;

-- ===== service_role (funções da Vercel) =====
reset role; set role service_role;
insert into integrations (key, value) values ('instagram', '{"token":"x"}') on conflict (key) do update set value = excluded.value;
do $$ begin assert (select count(*) from posts) = 4, 'service_role vê tudo'; end $$;

-- ===== restrições =====
reset role;
do $$ begin
  begin insert into posts (slug,title) values ('Slug Inválido','x'); raise exception 'slug inválido aceito';
  exception when check_violation then null; end;
  begin insert into posts (slug,title,body) values ('b','x','{"a":1}'); raise exception 'body objeto aceito';
  exception when check_violation then null; end;
  begin insert into posts (slug,title,cover_url) values ('c','x','javascript:alert(1)'); raise exception 'cover js aceito';
  exception when check_violation then null; end;
  begin insert into posts (slug,title) values ('rascunho','dup'); raise exception 'slug duplicado aceito';
  exception when unique_violation then null; end;
end $$;
update posts set is_urgent=false where slug='urgente-vencido';
do $$ begin assert (select urgent_until is null from posts where slug='urgente-vencido'), 'urgent_until limpo'; end $$;
select 'TODOS OS TESTES DE RLS PASSARAM' as resultado;
