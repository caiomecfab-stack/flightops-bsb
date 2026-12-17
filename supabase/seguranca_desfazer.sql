-- =====================================================================
-- PCAN-BR — DESFAZER a segurança (voltar ao acesso antigo)
-- Use SÓ se, depois de rodar seguranca.sql, ninguém conseguir entrar no sistema.
-- O site volta sozinho ao login antigo quando estas funções deixam de existir.
-- =====================================================================

drop function if exists public.pcan_versao();
drop function if exists public.pcan_preparar_login(text, text);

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

grant select, insert, update, delete on public.voos, public.desembarques, public.aeronaves, public.usuarios,
  public.historico, public.cargas, public.estatistica_mensal to anon;

create policy "app pcan-br voos" on public.voos for all to anon, authenticated using (true) with check (true);
create policy "app pcan-br desembarques" on public.desembarques for all to anon, authenticated using (true) with check (true);
create policy "app pcan-br aeronaves" on public.aeronaves for all to anon, authenticated using (true) with check (true);
create policy "app pcan-br usuarios" on public.usuarios for all to anon, authenticated using (true) with check (true);
create policy "app pcan-br historico" on public.historico for all to anon, authenticated using (true) with check (true);
create policy "app pcan-br cargas" on public.cargas for all to anon, authenticated using (true) with check (true);
create policy "app pcan-br estatistica" on public.estatistica_mensal for all to anon, authenticated using (true) with check (true);

notify pgrst, 'reload schema';
select 'Acesso antigo restaurado.' as resultado;
