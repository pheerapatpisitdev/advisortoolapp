-- The agent's own credit line at the foot of every Studio clip (owner, 2026-12-21), in place of
-- "Application by www.advisortool.app". Typed in บัญชีของฉัน; '' draws nothing. Adds one column only.
alter table public.ins_agent_contact add column if not exists credit text not null default '';
