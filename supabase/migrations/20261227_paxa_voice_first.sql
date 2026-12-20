-- Paxa Labs reads a clip first (owner, 2026-12-20: "ให้ Paxa เป็นตัวหลัก"): put on top of the saved voice order,
-- the rest of it as it stands. A lane never saved already has Paxa first in its defaults (src/lib/ai/lanes.ts).
-- Run after the code that knows "paxa" is live. Without a Paxa key nothing changes: it is passed over.
-- Run twice it does nothing the second time, and it leaves an order the owner has already put Paxa in.
update public.ins_ai_settings
set lanes = jsonb_set(lanes, '{voice}', '[{"id": "paxa", "on": true}]'::jsonb || (lanes -> 'voice')),
    updated_at = now()
where jsonb_typeof(lanes -> 'voice') = 'array'
  and not (lanes -> 'voice') @> '[{"id": "paxa"}]'::jsonb;
