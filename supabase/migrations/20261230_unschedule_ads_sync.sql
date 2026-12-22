-- The ads connector is gone (owner, 2026-12-22): its daily pull has no route to call any more.
-- Run once the version without /api/facebook/ads/sync is live. Safe to run twice.
select cron.unschedule(jobid) from cron.job where jobname = 'facebook-ads-sync';
