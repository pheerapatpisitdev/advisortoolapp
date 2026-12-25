-- A top-up promotion: money topped up while it runs is matched with a bonus, up to a cap a person
-- (owner, 2026-12-25; mockup https://claude.ai/artifact/7AZ86gGRh3jfUYz8H5fsbn, cap ฿500).
--
-- The bonus is a credit lot (20261120_member_credit.sql), kind 'bonus', never ending: spent before
-- the agent's own money, never paid out, and void when its top-up is refunded or disputed.
-- What counts is when the top-up was opened, so one paid just past the end still earns it.
-- A promotion runs because a row says so: this file adds none. To stop one, move its ends_at.
-- Additive: with no row, crediting and taking back are as they were.

create table if not exists public.ins_topup_promos (
  id text primary key,
  label text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  cap_satang bigint not null check (cap_satang > 0),
  created_at timestamptz not null default now(),
  constraint ins_topup_promos_time check (ends_at > starts_at)
);
comment on table public.ins_topup_promos is 'advisortool: top-up promotions (bonus equal to the money paid, capped per person). service_role only';
alter table public.ins_topup_promos enable row level security;
revoke all on public.ins_topup_promos from public, anon, authenticated;
grant all on public.ins_topup_promos to service_role;

alter table public.ins_member_credits
  add column if not exists promo_id text references public.ins_topup_promos(id),
  add column if not exists topup_session text;
alter table public.ins_member_credits drop constraint if exists ins_member_credits_kind_check;
alter table public.ins_member_credits add constraint ins_member_credits_kind_check check (kind in ('trial', 'paid', 'starter', 'special', 'bonus'));
alter table public.ins_member_credits drop constraint if exists ins_member_credits_pass_or_starter;
alter table public.ins_member_credits add constraint ins_member_credits_pass_or_starter check ((kind in ('starter', 'special', 'bonus')) = (pass_id is null));
alter table public.ins_member_credits drop constraint if exists ins_member_credits_bonus_source;
alter table public.ins_member_credits add constraint ins_member_credits_bonus_source check (kind <> 'bonus' or (promo_id is not null and topup_session is not null));
-- one bonus per top-up, ever
create unique index if not exists ins_member_credits_one_bonus on public.ins_member_credits (topup_session) where kind = 'bonus';

-- As 20261001, with the bonus written in the same transaction, under the wallet's lock: two
-- top-ups landing together cannot both take the last of the cap. A voided bonus still counts.
create or replace function public.ins_wallet_credit_topup(p_session text, p_agent uuid, p_amount bigint, p_payment_intent text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_opened timestamptz;
  v_promo ins_topup_promos;
  v_bonus bigint;
begin
  if p_amount <= 0 then raise exception 'top-up amount must be positive'; end if;
  select created_at into v_opened from ins_wallet_topups where stripe_session_id = p_session and agent_id = p_agent;
  if not found then
    return 'unknown';
  end if;
  insert into ins_wallets (agent_id) values (p_agent) on conflict (agent_id) do nothing;
  perform 1 from ins_wallets where agent_id = p_agent for update;
  if nullif(btrim(p_payment_intent), '') is not null then
    update ins_wallet_topups set stripe_payment_intent = p_payment_intent
      where stripe_session_id = p_session and stripe_payment_intent is null;
  end if;
  if exists (select 1 from ins_wallet_entries where stripe_session_id = p_session) then
    return 'duplicate';
  end if;
  insert into ins_wallet_entries (agent_id, kind, amount_satang, stripe_session_id)
    values (p_agent, 'topup', p_amount, p_session);
  update ins_wallets set balance_satang = balance_satang + p_amount, updated_at = now() where agent_id = p_agent;
  update ins_wallet_topups set status = 'paid', paid_at = now() where stripe_session_id = p_session;

  select * into v_promo from ins_topup_promos where v_opened >= starts_at and v_opened < ends_at order by starts_at desc, id limit 1;
  if found then
    select least(p_amount, v_promo.cap_satang - coalesce(sum(amount_satang), 0)) into v_bonus
      from ins_member_credits where member_id = p_agent and kind = 'bonus' and promo_id = v_promo.id;
    if v_bonus > 0 then
      insert into ins_member_credits (member_id, kind, amount_satang, left_satang, starts_at, expires_at, promo_id, topup_session)
        values (p_agent, 'bonus', v_bonus, v_bonus, now(), '9999-12-31T00:00:00Z', v_promo.id, p_session);
    end if;
  end if;
  return 'credited';
end;
$$;

-- As 20261001, with the top-up's bonus voided: what is left of it can no longer be spent.
create or replace function public.ins_wallet_clawback(p_payment_intent text, p_kind text, p_ref text, p_amount bigint, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t ins_wallet_topups;
  v_balance bigint;
  v_claim bigint;
  v_debit bigint;
  v_short bigint;
  v_ref text;
begin
  if p_kind not in ('refund', 'dispute') then raise exception 'unknown clawback kind: %', p_kind; end if;
  if p_amount is null or p_amount < 0 then raise exception 'clawback amount must not be negative'; end if;
  if coalesce(btrim(p_ref), '') = '' then raise exception 'clawback needs a Stripe reference'; end if;
  select * into t from ins_wallet_topups where stripe_payment_intent = p_payment_intent;
  if not found then return jsonb_build_object('result', 'unknown'); end if;
  insert into ins_wallets (agent_id) values (t.agent_id) on conflict (agent_id) do nothing;
  select balance_satang into v_balance from ins_wallets where agent_id = t.agent_id for update;
  -- read again under the wallet's lock: another event of this payment may have just finished
  select * into t from ins_wallet_topups where stripe_session_id = t.stripe_session_id for update;

  if p_kind = 'refund' then
    v_claim := p_amount - t.refunded_satang;
    if v_claim <= 0 then return jsonb_build_object('result', 'duplicate', 'agent', t.agent_id); end if;
    v_ref := 'refund:' || p_ref || ':' || p_amount;
    update ins_wallet_topups set refunded_satang = p_amount where stripe_session_id = t.stripe_session_id;
  else
    v_ref := 'dispute:' || p_ref;
    if exists (select 1 from ins_wallet_entries where stripe_ref = v_ref) then
      return jsonb_build_object('result', 'duplicate', 'agent', t.agent_id);
    end if;
    v_claim := p_amount;
  end if;

  update ins_member_credits set voided_at = now()
    where topup_session = t.stripe_session_id and kind = 'bonus' and voided_at is null;

  -- a refund and a dispute of one payment never claim more than it brought in
  v_claim := greatest(0, least(v_claim, t.amount_satang - t.clawed_satang));
  v_debit := least(v_balance, v_claim);
  v_short := v_claim - v_debit;
  update ins_wallet_topups set clawed_satang = clawed_satang + v_claim where stripe_session_id = t.stripe_session_id;
  update ins_wallets set
      balance_satang = balance_satang - v_debit,
      shortfall_satang = shortfall_satang + v_short,
      frozen_at = coalesce(frozen_at, now()),
      frozen_reason = p_note,
      updated_at = now()
    where agent_id = t.agent_id;
  insert into ins_wallet_entries (agent_id, kind, amount_satang, stripe_session_id, stripe_ref, note)
    values (t.agent_id, 'clawback', -v_debit, null, v_ref, p_note);
  return jsonb_build_object('result', 'clawed', 'agent', t.agent_id, 'claimed', v_claim, 'debited', v_debit, 'shortfall', v_short);
end;
$$;
