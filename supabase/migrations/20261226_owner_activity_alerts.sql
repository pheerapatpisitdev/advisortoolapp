-- Who used which AI tool, sent to the owner's Telegram as it happens (owner, 2026-12-15: an agent
-- made a picture, made a clip ...). One switch on แจ้งเตือนหลังบ้าน › Telegram, on by default.
-- Additive only; nothing is backfilled and nothing earlier is sent.
alter table public.ins_ai_settings
  add column if not exists notify_ai_use boolean not null default true;
