-- ROMEX: Supabase → SQL Editor → şu ýazgyny goýuň → Run (diňe bir gezek)
create table if not exists public.romex_kv (
  k text primary key,          -- 'db' (häzirki maglumat), 'vapid', 'bk-2026-12-29' (gündelik nusga)
  v text not null,             -- gysylan maglumat
  ver bigint not null default 1,
  w text not null default '',  -- haýsy serwer ýazdy
  t timestamptz not null default now()
);
-- Diňe serweriň gizlin açary girip bilýär, başga hiç kim
alter table public.romex_kv enable row level security;
revoke all on public.romex_kv from anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.romex_kv to service_role;
