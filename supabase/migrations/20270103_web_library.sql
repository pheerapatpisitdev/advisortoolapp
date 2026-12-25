-- คลังข้อมูล (owner, 2026-12-25; mockup https://claude.ai/artifact/C9gwby1dKaJv1kfX3mHH5s): what the Super Admin
-- keeps off websites, as short points and the address they came from. Additive only.
-- NOT RUN YET: it waits for the owner's word. It goes in before the code that reads it.
create table if not exists public.ins_web_library (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  category smallint not null default 2,
  points jsonb not null check (jsonb_typeof(points) = 'array'),
  -- null when it was typed
  url text,
  -- which parts of the system may use it
  use_recruit boolean not null default true,
  use_ai boolean not null default false,
  -- the page's words as last looked at, hashed: an unchanged page is not sent to the AI again
  page_hash text,
  -- [{was, now}] found by the last look and not yet decided on by the owner
  changes jsonb not null default '[]'::jsonb,
  -- points the owner keeps though the website says otherwise
  settled jsonb not null default '[]'::jsonb,
  read_at timestamptz not null default now(),
  checked_at timestamptz not null default now()
);
create index if not exists ins_web_library_checked on public.ins_web_library (checked_at) where url is not null;

-- the server's key only
alter table public.ins_web_library enable row level security;
revoke all on public.ins_web_library from public, anon, authenticated;
grant all on public.ins_web_library to service_role;

-- every day at 02:00 in Bangkok, each website whose last look was a week ago (src/lib/web-library/recheck.ts)
select cron.schedule('web-library-recheck', '0 19 * * *', $cron$
  select net.http_get(
    url := 'https://www.advisortool.app/api/web-library/recheck',
    headers := jsonb_build_object('authorization', 'Bearer ' || (select secret from public.ins_cron_secret where name = 'followups')),
    timeout_milliseconds := 300000
  );
$cron$);
