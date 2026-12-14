-- The owner's money alerts on Telegram (owner, 2026-12-15): what each AI provider cost yesterday,
-- every morning; the moment the month's AI budget is reached; and every paid wallet top-up. Each has
-- a switch on แจ้งเตือนหลังบ้าน › Telegram, on by default. budget_alert_key remembers which budget and
-- spend period was last told, so the budget alert goes out once. Additive only; nothing is backfilled.
alter table public.ins_ai_settings
  add column if not exists notify_ai_cost_daily boolean not null default true,
  add column if not exists notify_ai_budget boolean not null default true,
  add column if not exists notify_wallet_topup boolean not null default true,
  add column if not exists budget_alert_key text;

-- 01:00 UTC is 08:00 in Thailand. Same token as the AI health check (20261125_ai_health.sql).
select cron.schedule('ai-cost-daily', '0 1 * * *', $cron$
  select net.http_post(
    url := 'https://www.advisortool.app/api/ai-cost-daily',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'authorization', 'Bearer ' || (select secret from public.ins_cron_secret where name = 'followups')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$cron$);
