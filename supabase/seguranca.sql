-- =====================================================================
-- PCAN-BR — Segurança: login pelo Supabase Auth + regras de acesso (RLS)
--
-- O que muda:
--  * Ninguém mais lê ou grava dados só com a chave pública do site. Cada pedido
--    ao banco leva o token de quem fez login, e o banco confere o perfil:
--      admin    → tudo
--      operador → voos, desembarques, aeronaves, histórico, dashboard (inclui ver cargas)
--      carga    → só a aba Carga (e a lista de aeronaves)
--      gerente_carga → dashboard, carga, prestação de contas, relatório e lixeira da carga
--  * As senhas passam a ficar no Supabase Auth (bcrypt), não mais na tabela usuarios.
--    Cada utilizador é migrado automaticamente no primeiro login, com a MESMA senha.
--  * Criar, remover e trocar senha de utilizadores passa a ser feito pelo servidor.
--
-- Execute UMA vez no Supabase: SQL Editor > New query > colar tudo > Run.
-- Pode ser executado de novo sem problema.
-- Para voltar atrás em caso de problema: supabase/seguranca_desfazer.sql
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

alter table public.usuarios add column if not exists auth_id uuid unique;
alter table public.usuarios alter column senha_hash drop not null;

-- ---------------------------------------------------------------------
-- Funções auxiliares
-- ---------------------------------------------------------------------

-- Versão do modo seguro (o site usa para saber que deve entrar pelo Supabase Auth)
create or replace function public.pcan_versao() returns int
language sql immutable as $$ select 2 $$;

-- E-mail interno de cada utilizador no Supabase Auth (ninguém precisa saber dele)
create or replace function public.pcan_email(p_usuario uuid) returns text
language sql immutable as $$ select 'u-' || p_usuario::text || '@pcan-br.app' $$;

-- Perfil e nome de quem está logado
create or replace function public.pcan_perfil() returns text
language sql stable security definer set search_path = public as $$
  select perfil from public.usuarios where auth_id = auth.uid()
$$;
create or replace function public.pcan_nome() returns text
language sql stable security definer set search_path = public as $$
  select nome from public.usuarios where auth_id = auth.uid()
$$;

-- Cria a conta no Supabase Auth para um utilizador da tabela usuarios
create or replace function public.pcan_criar_auth(p_usuario uuid, p_senha text) returns uuid
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := public.pcan_email(p_usuario);
begin
  delete from auth.users where email = v_email;
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_senha, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now()
  );
  -- A senha antiga (SHA-256) fica guardada só até confirmarmos que tudo funciona
  -- (permite voltar atrás com seguranca_desfazer.sql). Depois é apagada.
  update public.usuarios set auth_id = v_id where id = p_usuario;
  return v_id;
end $$;
revoke all on function public.pcan_criar_auth(uuid, text) from public, anon, authenticated;

-- Login: devolve o e-mail interno do utilizador. Na primeira vez, confere a senha antiga
-- e cria a conta no Supabase Auth com a mesma senha. O site depois entra pelo Supabase Auth.
create or replace function public.pcan_preparar_login(p_nome text, p_senha text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  u public.usuarios%rowtype;
begin
  select * into u from public.usuarios where nome = upper(trim(p_nome));
  if not found then
    perform pg_sleep(0.4);
    return null;
  end if;
  if u.auth_id is null then
    if u.senha_hash is not null
       and u.senha_hash = encode(extensions.digest(u.nome || ':' || p_senha, 'sha256'), 'hex') then
      perform public.pcan_criar_auth(u.id, p_senha);
    else
      perform pg_sleep(0.4);
      return null;
    end if;
  end if;
  return public.pcan_email(u.id);
end $$;

-- Regista o último acesso de quem entrou
create or replace function public.pcan_registrar_acesso() returns void
language sql security definer set search_path = public as $$
  update public.usuarios set ultimo_acesso = now() where auth_id = auth.uid()
$$;

-- Troca a própria senha
create or replace function public.pcan_trocar_senha(p_senha text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if auth.uid() is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
  if length(coalesce(p_senha, '')) < 4 then raise exception 'A senha deve ter pelo menos 4 caracteres.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_senha, extensions.gen_salt('bf')), updated_at = now()
  where id = auth.uid();
  update public.usuarios set senha_hash = null where auth_id = auth.uid();
end $$;

-- Administrador: criar utilizador
create or replace function public.pcan_admin_criar_usuario(p_nome text, p_senha text, p_perfil text)
returns table (id uuid, nome text, perfil text, criado_em timestamptz, ultimo_acesso timestamptz)
language plpgsql security definer set search_path = public, extensions, auth as $$
#variable_conflict use_column
declare
  v_id uuid;
begin
  if public.pcan_perfil() is distinct from 'admin' then raise exception 'Apenas o administrador pode criar utilizadores.'; end if;
  if length(coalesce(p_senha, '')) < 4 then raise exception 'A senha deve ter pelo menos 4 caracteres.'; end if;
  insert into public.usuarios (nome, perfil) values (upper(trim(p_nome)), p_perfil) returning usuarios.id into v_id;
  perform public.pcan_criar_auth(v_id, p_senha);
  return query select u.id, u.nome, u.perfil, u.criado_em, u.ultimo_acesso from public.usuarios u where u.id = v_id;
end $$;

-- Administrador: redefinir a senha de um utilizador
create or replace function public.pcan_admin_resetar_senha(p_usuario uuid, p_senha text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  v_auth uuid;
begin
  if public.pcan_perfil() is distinct from 'admin' then raise exception 'Apenas o administrador pode redefinir senhas.'; end if;
  if length(coalesce(p_senha, '')) < 4 then raise exception 'A senha deve ter pelo menos 4 caracteres.'; end if;
  select auth_id into v_auth from public.usuarios where id = p_usuario;
  if not found then raise exception 'Utilizador não encontrado.'; end if;
  if v_auth is null then
    perform public.pcan_criar_auth(p_usuario, p_senha);
  else
    update auth.users set encrypted_password = extensions.crypt(p_senha, extensions.gen_salt('bf')), updated_at = now()
    where id = v_auth;
  end if;
  update public.usuarios set senha_hash = null where id = p_usuario;
end $$;

-- Administrador: remover utilizador (e a conta dele no Supabase Auth)
create or replace function public.pcan_admin_remover_usuario(p_usuario uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  v_auth uuid;
begin
  if public.pcan_perfil() is distinct from 'admin' then raise exception 'Apenas o administrador pode remover utilizadores.'; end if;
  select auth_id into v_auth from public.usuarios where id = p_usuario;
  if v_auth = auth.uid() then raise exception 'Não é possível remover o próprio utilizador.'; end if;
  delete from public.usuarios where id = p_usuario;
  if v_auth is not null then delete from auth.users where id = v_auth; end if;
end $$;

grant execute on function public.pcan_versao() to anon, authenticated;
grant execute on function public.pcan_preparar_login(text, text) to anon, authenticated;
grant execute on function public.pcan_registrar_acesso() to authenticated;
grant execute on function public.pcan_trocar_senha(text) to authenticated;
grant execute on function public.pcan_admin_criar_usuario(text, text, text) to authenticated;
grant execute on function public.pcan_admin_resetar_senha(uuid, text) to authenticated;
grant execute on function public.pcan_admin_remover_usuario(uuid) to authenticated;
revoke execute on function public.pcan_registrar_acesso() from anon;
revoke execute on function public.pcan_trocar_senha(text) from anon;
revoke execute on function public.pcan_admin_criar_usuario(text, text, text) from anon;
revoke execute on function public.pcan_admin_resetar_senha(uuid, text) from anon;
revoke execute on function public.pcan_admin_remover_usuario(uuid) from anon;

-- ---------------------------------------------------------------------
-- Regras de acesso (RLS). Apaga as regras antigas ("liberado para todos").
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('voos', 'desembarques', 'aeronaves', 'usuarios', 'historico', 'cargas', 'estatistica_mensal')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

alter table public.voos enable row level security;
alter table public.desembarques enable row level security;
alter table public.aeronaves enable row level security;
alter table public.usuarios enable row level security;
alter table public.historico enable row level security;
alter table public.cargas enable row level security;
alter table public.estatistica_mensal enable row level security;

-- Voos: admin e operador. O gerente de carga só lê (dashboard e relatório). Exclusão definitiva só admin.
create policy "voos ler" on public.voos for select to authenticated using (public.pcan_perfil() in ('admin', 'operador', 'gerente_carga'));
create policy "voos incluir" on public.voos for insert to authenticated with check (public.pcan_perfil() in ('admin', 'operador'));
create policy "voos alterar" on public.voos for update to authenticated
  using (public.pcan_perfil() in ('admin', 'operador')) with check (public.pcan_perfil() in ('admin', 'operador'));
create policy "voos apagar" on public.voos for delete to authenticated using (public.pcan_perfil() = 'admin');

-- Desembarques: admin e operador; o gerente de carga só lê (dashboard)
create policy "desembarques ler" on public.desembarques for select to authenticated
  using (public.pcan_perfil() in ('admin', 'operador', 'gerente_carga'));
create policy "desembarques incluir" on public.desembarques for insert to authenticated with check (public.pcan_perfil() in ('admin', 'operador'));
create policy "desembarques alterar" on public.desembarques for update to authenticated
  using (public.pcan_perfil() in ('admin', 'operador')) with check (public.pcan_perfil() in ('admin', 'operador'));
create policy "desembarques apagar" on public.desembarques for delete to authenticated using (public.pcan_perfil() in ('admin', 'operador'));

-- Aeronaves: todos os perfis leem (a aba Carga usa a lista); admin e operador alteram
create policy "aeronaves ler" on public.aeronaves for select to authenticated using (public.pcan_perfil() is not null);
create policy "aeronaves incluir" on public.aeronaves for insert to authenticated with check (public.pcan_perfil() in ('admin', 'operador'));
create policy "aeronaves alterar" on public.aeronaves for update to authenticated
  using (public.pcan_perfil() in ('admin', 'operador')) with check (public.pcan_perfil() in ('admin', 'operador'));
create policy "aeronaves apagar" on public.aeronaves for delete to authenticated using (public.pcan_perfil() in ('admin', 'operador'));

-- Cargas: todos os perfis leem (o dashboard mostra a carga); admin, carga e gerente de carga alteram.
-- Excluir manda para a Lixeira (é uma alteração); apagar de vez só admin e gerente de carga.
create policy "cargas ler" on public.cargas for select to authenticated using (public.pcan_perfil() is not null);
create policy "cargas incluir" on public.cargas for insert to authenticated with check (public.pcan_perfil() in ('admin', 'carga', 'gerente_carga'));
create policy "cargas alterar" on public.cargas for update to authenticated
  using (public.pcan_perfil() in ('admin', 'carga', 'gerente_carga')) with check (public.pcan_perfil() in ('admin', 'carga', 'gerente_carga'));
create policy "cargas apagar" on public.cargas for delete to authenticated using (public.pcan_perfil() in ('admin', 'gerente_carga'));

-- Prestação de contas: admin, operador e gerente de carga leem; admin e gerente de carga alteram
create policy "estatistica ler" on public.estatistica_mensal for select to authenticated
  using (public.pcan_perfil() in ('admin', 'operador', 'gerente_carga'));
create policy "estatistica incluir" on public.estatistica_mensal for insert to authenticated with check (public.pcan_perfil() in ('admin', 'gerente_carga'));
create policy "estatistica alterar" on public.estatistica_mensal for update to authenticated
  using (public.pcan_perfil() in ('admin', 'gerente_carga')) with check (public.pcan_perfil() in ('admin', 'gerente_carga'));
create policy "estatistica apagar" on public.estatistica_mensal for delete to authenticated using (public.pcan_perfil() = 'admin');

-- Histórico: admin e operador leem tudo; cada um lê o que ele mesmo gravou.
-- Ninguém grava em nome de outro; não se apaga nem altera (só admin apaga).
create policy "historico ler" on public.historico for select to authenticated
  using (public.pcan_perfil() in ('admin', 'operador') or usuario = public.pcan_nome());
create policy "historico incluir" on public.historico for insert to authenticated
  with check (public.pcan_perfil() is not null and usuario = public.pcan_nome());
create policy "historico apagar" on public.historico for delete to authenticated using (public.pcan_perfil() = 'admin');

-- Utilizadores: o admin vê todos; os outros só a si mesmos. Alterações só pelas funções acima.
create policy "usuarios ler" on public.usuarios for select to authenticated
  using (auth_id = auth.uid() or public.pcan_perfil() = 'admin');

-- A chave pública do site (anon) deixa de ter acesso direto às tabelas
revoke all on public.voos, public.desembarques, public.aeronaves, public.usuarios,
  public.historico, public.cargas, public.estatistica_mensal from anon;

notify pgrst, 'reload schema';

select 'Segurança ativada. Entre no sistema com o seu utilizador e senha de sempre.' as resultado;
