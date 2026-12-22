# ละครตัวเส้น รอบ 2 — สตอรี่บอร์ดและ Minimalist Stickman

Owner, 2026-11-30, after the round-1 samples: "แนว Minimalist Stickman Animation ด้วย / วาดใหม่ทุกครั้งมีระบบ stories
board". Answers: **ก** the AI composes every clip itself from a library, shot by shot (the system draws; the AI never
writes drawing code); **ค** both looks selectable — white ground with black lines (new) and the dark stage (round 1);
**ข** round 1 stays on `feat/stage-drama` and ships together with this round. Mockup
https://claude.ai/artifact/HsPYePB5nEdbd88XpeGSVE (session scratchpad `rain/storyboard-mockup.html`, a canvas
drawing on 540 × 960 with a joint-angle stick figure); the owner answered **ก ทุกข้อ** to its six questions:

1. at most **2 characters** a shot;
2. **blank round heads** — the story is told by the body;
3. the AI splits a voice line into **1–3 shots**;
4. the storyboard is edited **from lists** (place, action, props, camera, words) and shots/scenes are **reordered**; no
   dragging;
5. the white look's accent is **orange-gold** `#e8892b`;
6. the first library: **14 actions, 6 places, 10 props, 5 cameras**.

Round 1 (spec `2026-11-29-prompt-story-stage-design.md`) stays: the six layouts become **special shots**.

## Model

- `PromptStoryInput.stageLook?: "white" | "dark"` — absent reads as `"white"` (the form's default and first chip).
- A stage scene carries **either** `stage` (one special shot, round 1's `StageLayout`, filling the whole voice line)
  **or** `shots: ActShot[]` with 1–3 story shots. Never both.
- `ActShot = { place: StagePlace; cast: StageActor[] (1–2); props: StageProp[] (0–2); camera: StageCamera; words?: [string, string] }`
  - `StageActor = { action: StageAction; then?: StageAction; label?: string }` — `then` is a second action the actor moves into
    at 40% of the shot; `label` a pill (≤ 16 letters). With two actors the first stands left (or top in `split`), the second
    right (or bottom).
  - `StageProp = { kind: StageProp["kind"]; word?: string; value?: number; unit?: string }` — `word` ≤ 12 letters on
    umbrella, shield, closed sign, cloud; `value` + `unit` (≤ 10) only on `number`, the value a figure in the brief or plan.
  - `words` = the shot's heading `[small, big]` (≤ 22 each, small may be ""), drawn unzoomed above the action.
- Shot timing: a scene's length divided equally among its shots; a cut between shots of one scene is a 0.25 s fade.

### Library

| | ids (Thai) |
|---|---|
| actions (14) | `stand` ยืน, `walk` เดิน, `run` วิ่ง, `sit` นั่ง, `clutch` เจ็บหน้าอก, `kneel` คุกเข่า, `lie` นอน, `cry` ร้องไห้, `sad` เศร้า, `cheer` ดีใจ, `phone` โทรศัพท์, `think` คิด, `point` ชี้, `carry` ยกกล่อง |
| places (6) | `shop` ร้านค้า, `hospital` โรงพยาบาล (bed + monitor), `home` บ้าน, `office` ออฟฟิศ (desk + chair), `street` ถนน (lamp), `empty` เวทีว่าง |
| props (10) | `box` กล่องพัสดุ, `bill` บิลค่ารักษา, `number` ตัวเลขใหญ่, `phone` โทรศัพท์, `umbrella` ร่ม, `shield` โล่, `money` กองเงิน, `closed` ป้ายปิดร้าน, `cloud` เมฆฝน, `heart` หัวใจ |
| cameras (5) | `wide` ภาพกว้าง, `zoomIn` ซูมเข้า, `zoomOut` ซูมออก, `follow` เลื่อนตามตัวละคร, `split` แบ่งจอเทียบ |

Actions are joint-angle poses (the mockup's `P` table and `walk()`), interpolated; `walk`/`run` cycle and carry the actor
from the frame's edge to its mark over the shot's first 75%; `lie` lies on the hospital bed when the place is hospital, on the
ground otherwise; `carry` holds the box prop when present; `phone` holds the phone prop. `split` draws the place twice
(upper and lower band, round 1's `UPPER`/`LOWER`), actor 1 above, actor 2 below.

## Looks (`StagePalette`)

- **white**: ground `#f7f6f2`, ink `#1c1c1c`, soft line `#d8d4ca`, accent `#e8892b`, no glow, no spotlight cones (a soft
  ground shadow instead), subtitle pill `rgba(28,28,28,0.82)` with white words, contact pill edge accent. Rain (cloud or
  umbrella shots) as grey lines; no dust.
- **dark**: round 1 exactly (near-black, cones, glow, rain/dust air).
- Special shots draw in either look; the drawing never hard-codes one look's colours.

## Writer

The stage prompt adds the act-shot vocabulary. For each voice line the writer gives either a special shot (`stage`) — fit for
the opening question, a two-person comparison, a big number, the closing line — or 1–3 `shots`. At least half the scenes
use story shots. Each shot is checked (`checkShot`: enums, cast 1–2, props 0–2, limits, words through the screen-word
rules, `number` value allowed); a failing scene gets the one retry, then falls back to one `empty`-place `stand` shot
with the screen words as its heading.

## Editor (สตอรี่บอร์ด)

Per scene: its voice line, then its shots as cards — a looping preview, selects for place, camera, each actor's
action/then/label (add or remove the second actor), props (0–2 with their word/value), the heading words; buttons to add a
shot (≤ 3), remove one (≥ 1), move a shot up/down within the scene, move the scene up/down, switch the scene between
"ช็อตเล่าเรื่อง" and a special kind. The look chips (พื้นขาว เส้นดำ / เวทีมืด) sit in the form under ละครตัวเส้น and drive every preview.

## Sound

Round 1's plan, with act shots mapped: `hospital` place → monitor loop; `cloud` prop → storm loop + thunder; `bill` →
paper; `closed` → wind; `umbrella`/`shield` arrival → chime; rain bed under rain shots (cloud or umbrella). White and dark
sound the same.

## Shipping

One `REMOTION_DRAWING` change; prepare gains a white act-shot clip (portrait) and a dark mixed clip (landscape) covering
every action, place, prop and camera; ship.sh smoke-renders them. Round 1 + 2 push together, on the owner's word.
