-- Back-office alerts to the owner's own Telegram bot (owner, 2026-12-15): once linked, every alert in
-- src/lib/line/owner-alert.ts goes to this chat instead of the owner's LINE; LINE takes one only when
-- Telegram refuses it. Customers and agents stay on LINE OA. Additive only; nothing is backfilled.
alter table ins_ai_settings
  add column if not exists owner_telegram_chat_id text,
  add column if not exists owner_telegram_linked_at timestamptz,
  add column if not exists owner_telegram_link_code text,
  add column if not exists owner_telegram_link_expires timestamptz;
