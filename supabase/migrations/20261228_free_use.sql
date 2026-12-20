-- ใช้ฟรี ไม่หักเครดิต (owner chose ก, 2026-12-20; mockup https://claude.ai/artifact/Xk2SojrZdPKeyLwAnz7q4W):
-- an agent on the สิทธิ์เข้าพิเศษ list whose Studio AI (clips, pictures, writing rounds) is never
-- charged: no wallet hold, no credit lot. It opens nothing else of the owner's. Turned on and off
-- on /admin/team; taking the agent off the list ends it too. Additive, safe before the deploy.
alter table public.ins_special_access add column if not exists free_use boolean not null default false;
comment on column public.ins_special_access.free_use is 'Studio AI is never charged to this agent (src/lib/auth/access.ts paysNothing)';

-- the first one: the owner's own agent account, 086678 of 83g, with no monthly credit of its own
insert into public.ins_special_access (agent_id, monthly_satang, free_use, created_by)
  select a.id, 0, true, 'owner 2026-12-20'
  from public.agents a join public.tenants t on t.id = a.tenant_id
  where a.agent_code = '086678' and t.slug = '83g'
  on conflict (agent_id) do update set free_use = true, updated_at = now();
