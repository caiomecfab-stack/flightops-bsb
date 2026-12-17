-- =====================================================================
-- PCAN-BR — Perfil "Gerente Carga" e lixeira da carga
-- Execute UMA vez no Supabase: SQL Editor > New query > colar tudo > Run.
-- Pode ser executado de novo sem problema.
-- =====================================================================

-- 1) Novo perfil na tabela de utilizadores
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.usuarios'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%perfil%'
  loop
    execute format('alter table public.usuarios drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.usuarios
  add constraint usuarios_perfil_check check (perfil in ('admin', 'operador', 'carga', 'gerente_carga'));

-- 2) Carga excluída vai para a Lixeira (em vez de ser apagada na hora)
alter table public.cargas add column if not exists excluido boolean not null default false;
alter table public.cargas add column if not exists excluido_em timestamptz;
alter table public.cargas add column if not exists excluido_por text;

notify pgrst, 'reload schema';
select 'Perfil Gerente Carga e lixeira da carga prontos.' as resultado;
