-- ผู้ช่วยในแชท LINE, ขั้นที่ 1 คิดเบี้ย (owner, 2026-12-24): a linked agent types a customer in plain words and the
-- LINE OA answers with a premium card. Additive only; nothing is backfilled and nobody is turned on here.

-- off until the owner turns an agent on: the first round is a handful of agents (src/lib/line/quote-store.ts)
alter table ins_agent_line add column if not exists assistant_on boolean not null default false;

-- the quote being put together in the chat; forgotten after 30 minutes (src/lib/line/premium-read.ts).
-- On ins_agent_line, so ลบสมาชิกทั่วไป (ins_member_delete) already takes it with the row.
alter table ins_agent_line add column if not exists quote_draft jsonb;
