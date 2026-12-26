-- Advisor Recruit, เรื่องของฉัน (owner, 2026-12-26): what a manager wrote once about themself, shown in every
-- presentation of theirs. Additive only: nothing that is already here is altered.
create table if not exists public.ins_recruit_stories (
  -- a UnitOS agent's id, as every ins_ table keeps it: no foreign key, since an agent may be another project's
  agent_id uuid primary key,
  was text not null default '' check (char_length(was) <= 120),
  why text not null default '' check (char_length(why) <= 120),
  proud text not null default '' check (char_length(proud) <= 120),
  updated_at timestamptz not null default now()
);

-- the server's key only, as the other two (20270102_recruit.sql)
alter table public.ins_recruit_stories enable row level security;
revoke all on public.ins_recruit_stories from anon, authenticated;
