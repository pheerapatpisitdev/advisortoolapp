-- Retired AI models and what replaced them (owner, 2026-12-15: when a company retires a model, the
-- system swaps in its newer one by itself). One row per retired model; src/lib/ai/swaps.ts writes it
-- once and tells the owner once, and every server reads a lane's names through it. The owner's saved
-- lanes are not rewritten: delete a row and the old name is called again. Additive only.
create table if not exists public.ins_model_swaps (
  old_model   text primary key,
  new_model   text not null,
  provider    text not null,
  reason      text,
  swapped_at  timestamptz not null default now()
);
-- read and written by the server's service key only, like ins_ai_health
alter table public.ins_model_swaps enable row level security;
revoke all on public.ins_model_swaps from public, anon, authenticated;
grant all on public.ins_model_swaps to service_role;
