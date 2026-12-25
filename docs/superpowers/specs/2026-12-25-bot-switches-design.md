# คลังข้อมูลและบอท — bot and data switches

Approved by the owner 2026-12-25 (mockup https://claude.ai/artifact/Ew2mZgGng86z7s8hCFFucR, choice ข).

- `/admin/bots`, back office only, first group of the menu ("แชทบอท").
- Facebook bot: one switch for every Page, one per Page. Off: the customer's message is still kept
  and counted, automatic follow-ups are not sent, and the customer is told once that a person will
  answer; then silence until the bot is on again.
- LINE bot: the switch /admin/line already has (`line_bot_enabled`).
- Data: each set can be closed per channel. A closed set is not given to the model, and a question
  its fixed answer would have met is met with "ขอเช็กให้ก่อน". Plan rules and premiums cannot be closed.
  Quick Quote is never open to Facebook. The website's ถาม AI is not affected.
- Hospitals on LINE: the LINE assistant has never read that list, so there is no switch there
  (the mockup showed one).

Storage: `ins_ai_settings.feature_switches.bots`, beside the other switches; no migration. An
unreadable setting is everything on. The turn carries its closed sets in an AsyncLocalStorage
(`src/lib/bots/sources.ts`); code outside a chat turn sees everything open.
