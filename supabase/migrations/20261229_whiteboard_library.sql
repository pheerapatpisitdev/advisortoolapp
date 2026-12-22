-- คลังรูปไวท์บอร์ด (owner, 2026-12-21: "เป็นคลังรูปทำเป็นระบบคลังรูปดีกว่า", "ตัวแอดมินหรือผมผู้สร้างระบบสามารถมีระบบ
-- จัดการคลังให้ผมไหม เช่นจะเพิ่มเข้ามาเองได้หรือว่าลบออกได้", "รวมไปเลยครับผม"): the line-art pictures the whiteboard
-- style of วิดีโอนำเสนอ draws from, managed on /admin/whiteboard (upload, have the AI draw one, group, delete).
-- One row a picture. The picture itself sits in the quote-video bucket under wb-library/<id>.png; strokes is the
-- pen's path traced from it (src/lib/quote-video/whiteboard-trace.ts), so the hand draws the outline first.
-- Additive only, no bucket made. Locked to service_role like every other ins_* table. Nothing reads it until the
-- whiteboard style is pushed, so it may go in before the push; applied to production only on the owner's word.
create table if not exists public.ins_wb_art (
  id text primary key,
  -- person: tells a storyboard shot; prop: stands beside one
  kind text not null check (kind in ('person', 'prop')),
  label_th text not null,
  -- the storyboard pictures (stick-plan.ts Shape) it can tell, or stand beside
  fits text[] not null default '{}',
  -- the plans it suits best (script.ts Product); empty = every plan
  plans text[] not null default '{}',
  -- the owner's own groups on /admin/whiteboard, e.g. บำนาญ, สุขภาพ, โรคร้ายแรง
  tags text[] not null default '{}',
  path text not null,
  w integer not null,
  h integer not null,
  strokes jsonb not null,
  source text not null check (source in ('ai', 'upload', 'built-in')),
  prompt text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ins_wb_art_enabled on public.ins_wb_art (enabled);
alter table public.ins_wb_art enable row level security;
revoke all on public.ins_wb_art from public, anon, authenticated;
grant all on public.ins_wb_art to service_role;
comment on table public.ins_wb_art is 'advisortool: คลังรูปไวท์บอร์ด, line-art pictures for the whiteboard clip style (/admin/whiteboard). service_role only.';
