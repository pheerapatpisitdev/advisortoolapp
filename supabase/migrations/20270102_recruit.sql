-- Advisor Recruit (owner, 2026-12-25): its own two tables on the shared database. Additive only: nothing that is
-- already here is altered, and no table of UnitOS's or Advisor Tool's is touched.
-- NOT RUN YET: it waits for the owner's word, as going live does.
--
-- The company's rates go in by hand, never in a migration: this repository is public.

-- one row a year (พ.ศ.): the rates and the promotion list as src/lib/recruit/figures.ts reads them
create table if not exists public.ins_recruit_figures (
  year integer primary key check (year between 2560 and 2660),
  -- what agents' figures are worked out from; null until the year has been checked and opened (/admin/recruit-rates)
  data jsonb,
  -- what the Super Admin is still typing, read by that page alone
  draft jsonb,
  -- where the numbers came from, in words, and whether the owner has checked them against the company's paper
  source text not null default '',
  confirmed boolean not null default false,
  updated_at timestamptz not null default now()
);

-- an agent's own presentations. Never a candidate's name: that list is UnitOS's
create table if not exists public.ins_recruit_decks (
  id uuid primary key default gen_random_uuid(),
  -- a UnitOS agent's id, as every ins_ table keeps it: no foreign key, since an agent may be another project's
  agent_id uuid not null,
  name text not null check (char_length(name) between 1 and 40),
  audience text not null,
  slides jsonb not null default '[]'::jsonb,
  income jsonb not null default '{}'::jsonb,
  figures_year integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ins_recruit_decks_agent on public.ins_recruit_decks (agent_id, updated_at desc);

-- the server's key only: row security on with no policy, and the browser's roles given nothing. UnitOS's web
-- app reads this same database with the anon key, so without this every agent of every room could read the rates
alter table public.ins_recruit_figures enable row level security;
alter table public.ins_recruit_decks enable row level security;
revoke all on public.ins_recruit_figures from anon, authenticated;
revoke all on public.ins_recruit_decks from anon, authenticated;
