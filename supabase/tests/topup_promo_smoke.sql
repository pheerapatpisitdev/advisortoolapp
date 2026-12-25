-- The top-up promotion, end to end, on a borrowed agent. Never commits: success is the exception
-- "promo smoke: all good (rolled back)"; anything else is a failure.
do $$
declare
  a uuid := (select ag.id from agents ag where not exists (select 1 from ins_wallets w where w.agent_id = ag.id)
             and not exists (select 1 from ins_member_credits c where c.member_id = ag.id) limit 1);
  n bigint; r text;
begin
  if a is null then raise exception 'promo smoke: nothing safe to borrow'; end if;
  -- years away from any real promotion
  insert into ins_topup_promos (id, label, starts_at, ends_at, cap_satang) values ('smoke', 'smoke', '2001-01-01Z', '2001-01-02Z', 50000);
  insert into ins_wallet_topups (stripe_session_id, agent_id, amount_satang, created_at) values
    ('cs_test_p0', a, 10000, '2000-12-31T23:59:59Z'), ('cs_test_p1', a, 20000, '2001-01-01Z'),
    ('cs_test_p2', a, 50000, '2001-01-01T23:59:59Z'), ('cs_test_p3', a, 5000, '2001-01-01T12:00Z'),
    ('cs_test_p4', a, 10000, '2001-01-02Z');
  -- before the start: money only
  perform ins_wallet_credit_topup('cs_test_p0', a, 10000, 'pi_p0');
  if exists (select 1 from ins_member_credits where member_id = a and kind = 'bonus') then raise exception 'bonus before the start'; end if;
  -- matched, and once
  perform ins_wallet_credit_topup('cs_test_p1', a, 20000, 'pi_p1');
  r := ins_wallet_credit_topup('cs_test_p1', a, 20000, 'pi_p1');
  select sum(left_satang) into n from ins_member_credits where member_id = a and kind = 'bonus';
  if r <> 'duplicate' or n <> 20000 then raise exception 'match: % %', r, n; end if;
  -- opened in the last second, paid now: only what is left of the cap
  perform ins_wallet_credit_topup('cs_test_p2', a, 50000, 'pi_p2');
  select amount_satang into n from ins_member_credits where topup_session = 'cs_test_p2';
  if n is distinct from 30000 then raise exception 'cap: %', n; end if;
  -- cap used up, and past the end: money only
  perform ins_wallet_credit_topup('cs_test_p3', a, 5000, 'pi_p3');
  perform ins_wallet_credit_topup('cs_test_p4', a, 10000, 'pi_p4');
  select count(*) into n from ins_member_credits where member_id = a and kind = 'bonus';
  if n <> 2 then raise exception 'lots: %', n; end if;
  select balance_satang into n from ins_wallets where agent_id = a;
  if n <> 95000 then raise exception 'own money: %', n; end if;
  -- the bonus pays before the agent's own money
  if ins_wallet_hold(a, 30000, 'ai-write') is null then raise exception 'hold refused'; end if;
  select balance_satang into n from ins_wallets where agent_id = a;
  if n <> 95000 then raise exception 'own money spent first: %', n; end if;
  -- a refund voids that top-up's bonus and no other
  perform ins_wallet_clawback('pi_p2', 'refund', 'ch_p2', 50000, 'smoke');
  if (select voided_at from ins_member_credits where topup_session = 'cs_test_p2') is null
    or (select voided_at from ins_member_credits where topup_session = 'cs_test_p1') is not null then raise exception 'void'; end if;
  select balance_satang into n from ins_wallets where agent_id = a;
  if n <> 45000 then raise exception 'refund: %', n; end if;
  raise exception 'promo smoke: all good (rolled back)';
end $$;
