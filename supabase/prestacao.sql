-- =====================================================================
-- PCAN-BR — Prestação de contas (números mensais de missões, PAX e carga)
-- Execute UMA vez no Supabase: SQL Editor > New query > colar tudo > Run.
-- Pode ser executado de novo: não apaga nem sobrescreve números já lançados.
-- =====================================================================

create table if not exists public.estatistica_mensal (
  ano            integer not null,
  mes            integer not null check (mes between 1 and 12),
  missoes        integer,
  pax            integer,
  carga          numeric,
  ultima_alt_por text,
  ultima_alt_em  timestamptz,
  primary key (ano, mes)
);

alter table public.estatistica_mensal enable row level security;
drop policy if exists "app pcan-br estatistica" on public.estatistica_mensal;
create policy "app pcan-br estatistica" on public.estatistica_mensal
  for all to anon, authenticated using (true) with check (true);

-- Números da planilha Gráficos_Estatisticas (2024, 2025 e 2026)
insert into public.estatistica_mensal (ano, mes, missoes, pax, carga) values
  (2024, 1, 75, 861, 7),
  (2024, 2, 119, 1227, 46),
  (2024, 3, 133, 1298, 14),
  (2024, 4, 183, 1803, 26),
  (2024, 5, 218, 2440, 390),
  (2024, 6, 202, 3230, 41),
  (2024, 7, 163, 1592, 58),
  (2024, 8, 168, 2041, 14),
  (2024, 9, 135, 1595, 11),
  (2024, 10, 125, 1466, 75),
  (2024, 11, 142, 1716, 10),
  (2024, 12, 98, 1145, 22),
  (2025, 1, 87, 951, 19),
  (2025, 2, 116, 811, 14),
  (2025, 3, 125, 931, 17),
  (2025, 4, 131, 1609, 26),
  (2025, 5, 144, 1828, 11),
  (2025, 6, 134, 1794, 7),
  (2025, 7, 94, 1394, 17),
  (2025, 8, 75, 845, 18),
  (2025, 9, 89, 1031, 28),
  (2025, 10, 144, 1420, 49),
  (2025, 11, 96, 1174, 26),
  (2025, 12, 83, 808, 19),
  (2026, 1, 70, 506, 5),
  (2026, 2, 70, 506, 5),
  (2026, 3, 82, 678, 5),
  (2026, 4, 116, 1412, 11),
  (2026, 5, 108, 1208, 35),
  (2026, 6, 112, 944, 19),
  (2026, 7, 103, 1329, 9),
  (2026, 8, 117, 1165, 13),
  (2026, 9, 133, 1133, 25),
  (2026, 10, 66, 1122, 53),
  (2026, 11, 106, 1881, 34),
  (2026, 12, 87, 1430, 39)
on conflict (ano, mes) do nothing;
