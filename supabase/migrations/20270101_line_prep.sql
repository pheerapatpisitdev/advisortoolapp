-- เตรียมนัดในแชท LINE (owner approved the mockup, 2026-12-25): the customer an agent is getting ready for, kept seven
-- days so the talk can go on after the meeting. Additive only. Until this column is there the assistant answers
-- as it does today (src/lib/line/prep-store.ts). On ins_agent_line, so ลบสมาชิกทั่วไป (ins_member_delete)
-- already takes it with the row. An illness the agent mentions is never written here.
alter table ins_agent_line add column if not exists prep_draft jsonb;
