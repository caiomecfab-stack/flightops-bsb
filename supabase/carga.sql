-- =====================================================================
-- PCAN-BR — Aba CARGA
-- Execute UMA vez no Supabase: SQL Editor > New query > colar tudo > Run.
-- Pode ser executado de novo sem problema (não apaga nada).
-- =====================================================================

-- 1) Tabela de manifestos de carga (um registo por manifesto; os volumes ficam na coluna "volumes")
create table if not exists public.cargas (
  id             uuid primary key default gen_random_uuid(),
  tipo           text not null default 'recebido' check (tipo in ('recebido', 'expedido')),
  manifesto      text,
  manual         boolean not null default false,
  data_voo       date not null,                 -- data do recebimento / expedição
  aeronave       text not null,
  matricula      text,
  voo_id         uuid,                          -- voo do Painel de Voos (opcional)
  terminal       text,                          -- origem (recebido) ou destino (expedido)
  volumes        jsonb not null default '[]'::jsonb,
  qtd_itens      integer not null default 0,
  qtd_volumes    numeric not null default 0,
  peso_total     numeric not null default 0,
  cubagem_total  numeric not null default 0,
  ultima_alt_por text,
  ultima_alt_em  timestamptz,
  criado_em      timestamptz not null default now()
);

create index if not exists cargas_data_idx on public.cargas (data_voo desc);

-- 2) Mesmo tipo de acesso que as outras tabelas do sistema usam hoje
alter table public.cargas enable row level security;
drop policy if exists "app pcan-br cargas" on public.cargas;
create policy "app pcan-br cargas" on public.cargas
  for all to anon, authenticated using (true) with check (true);

-- 3) Atualização em tempo real (igual a voos e desembarques)
do $$
begin
  alter publication supabase_realtime add table public.cargas;
exception when duplicate_object then null;
end $$;

-- 4) Permite o novo perfil "carga" na tabela de utilizadores
--    (remove uma eventual regra antiga que só aceitava admin/operador)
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
  add constraint usuarios_perfil_check check (perfil in ('admin', 'operador', 'carga'));
