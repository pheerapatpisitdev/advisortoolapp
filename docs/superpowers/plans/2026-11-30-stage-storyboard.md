# ละครตัวเส้น รอบ 2 สตอรี่บอร์ด Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stage clips are composed shot by shot from a library of actions, places, props and cameras (a storyboard the agent can edit), drawn with a jointed stick figure in a white minimalist look or round 1's dark stage.

**Architecture:** On top of round 1 (branch `feat/stage-drama`): a stage scene carries either round 1's special `stage` layout or `shots: ActShot[]`. New drawing lives in `src/lib/prompt-story/stage/` — `palette.ts` (both looks), `rig.tsx` (jointed figure + 14 actions), `sets.tsx` (places + props), `shots.tsx` (act-shot composer + cameras) — and `stageBody` delegates. Writer, checks, sound, Remotion, editor and form extend round 1's stage paths.

**Tech Stack:** Next.js 15 / React 19, TypeScript, Remotion 4.0.532, vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-stage-storyboard-design.md` (and round 1's `2026-11-29-prompt-story-stage-design.md`). Visual reference: mockup https://claude.ai/artifact/HsPYePB5nEdbd88XpeGSVE — source copied to the SDD workspace as `storyboard-mockup.html` (canvas 540 × 960; its `P` pose table, `walk()`, `figure()`, `shop/bed/monitor/bill/umbrella/heart/box` and `SHOTS` are the starting values).

## Global Constraints

- Everything round 1 built keeps working: dark-look special-layout clips render as before except where this plan changes them; all existing tests pass (update only assertions this plan changes, and say so).
- `PromptStoryInput.stageLook?: "white" | "dark"`; absent reads `"white"`. A stage scene has `stage` xor `shots` (1–3).
- Ids exactly as the spec's library table: actions `stand walk run sit clutch kneel lie cry sad cheer phone think point carry`; places `shop hospital home office street empty`; props `box bill number phone umbrella shield money closed cloud heart`; cameras `wide zoomIn zoomOut follow split`. Thai names exactly as the spec.
- Limits: shot heading small/big 22, actor label 16, prop word 12, prop unit 10; cast 1–2; props 0–2; shots 1–3.
- White palette: ground `#f7f6f2`, ink `#1c1c1c`, soft `#d8d4ca`, accent `#e8892b`; colours live in `STORY_CLIP_COLORS` (palette test).
- Drawing is a pure function of time (no CSS animation/transition/timers/useCurrentFrame in `src/`), Kanit 500/800 only, words fitted with `fitSize` at `KANIT_LETTER`.
- No AI-written drawing code; numbers on screen only from the brief/plan (`deviceAllowed`).
- No push, no ship.sh run, no database writes. Branch `feat/stage-drama`, explicit `git add <paths>`, commit trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A round-1 draft (scenes with `stage`, no `stageLook`) opened after this ships draws in white — intended (absent = white); its special layouts must render correctly in white (Task 4 tests every kind in white).
2. Two actors plus two props in a square frame overlap words — Task 7 tests every camera with two actors and two props in all sizes stays inside the sheet and keeps the heading clear.
3. The writer returns `shots` with an unknown action or 4 shots — `checkShot` refuses, retry, fallback; Task 3 tests it.
4. Reordering shots/scenes in the editor loses edits or desyncs voice and shots — Task 9 tests move up/down round trips.
5. A `number` prop with a figure not in the brief — refused by `checkShot`; Task 2 tests it.

---

### Task 1: Shot types and timing

**Files:** Modify `src/lib/prompt-story/types.ts`; Test `tests/prompt-story/shot-types.test.ts`

**Interfaces — Produces:** `StageLook = "white" | "dark"`, `PromptStoryInput.stageLook?`; `STAGE_ACTIONS`, `STAGE_PLACES`, `STAGE_PROPS`, `STAGE_CAMERAS` (`as const`) with `StageAction`/`StagePlace`/`StagePropKind`/`StageCamera`; `ACTION_NAMES`, `PLACE_NAMES`, `PROP_NAMES`, `CAMERA_NAMES` (Thai); `StageActor`, `StageProp`, `ActShot` as the spec; `PromptScene.shots?: ActShot[]`; `SHOT_LIMITS = { small: 22, big: 22, label: 16, word: 12, unit: 10, cast: 2, props: 2, shots: 3 }`; `readStageLook(v: unknown): StageLook` (anything but "dark" → "white"); `shotTimes(n: number, dur: number): { at: number; dur: number }[]` (equal split); `plainShot(screen: string): ActShot` (`empty` place, one `stand` actor, heading from `plainStage`'s split of the screen); `paints()` unchanged (false for stage).

- [ ] Step 1: failing tests — enum ids and Thai names exactly as the spec table; `shotTimes(3, 9)` → `[{0,3},{3,3},{6,3}]`; `readStageLook(undefined) === "white"`, `("dark") === "dark"`; `plainShot("ป่วยหนักครั้งเดียว ร้านไปต่อได้ไหม")` has `place: "empty"`, one `stand` actor and a heading within limits.
- [ ] Step 2: run — FAIL. Step 3: implement. Step 4: `npx vitest run tests/prompt-story` PASS, `npx tsc --noEmit` clean.
- [ ] Step 5: commit `feat(prompt-story): ละครตัวเส้น shots — library ids, shot shape and timing`.

### Task 2: Checking shots

**Files:** Modify `src/lib/prompt-story/check.ts`, `checked.ts`; Test `tests/prompt-story/shot-check.test.ts`

**Interfaces — Produces:** `checkShot(m: unknown, allowed: Set<number>, forNumber: Set<number>): ActShot | string[]` (reasons `shot.<field>: why`; enums; cast 1–2; props 0–2; word/label/unit/heading limits and the screen-word rules via `wordReasons`; `number` prop needs `value` in `forNumber` and a `unit`); `checkShots(list, …): ActShot[] | string[]` (1–3, reasons prefixed `shots[i].`); `checkScene` adds them when `scene.shots` is set; `checkedPromptStory` keeps `stageLook` (via `readStageLook`, only for stage) and, per stage scene, accepts `stage` xor `shots` (both → refuse `ฉากที่ N: …`; neither → existing refusal); refusals name reasons through a `shotReason` beside `stageReason` (motion-words.ts) in Thai ("ช็อตที่ k ท่าทาง: …").

- [ ] Step 1: failing tests — a valid shot of every camera passes unchanged; unknown action/place/prop/camera fail with their field; 3 actors fail; 3 props fail; `number` 500000 passes for brief "ค่าผ่าตัด 500,000 บาท", fails for "กลัวป่วย"; a forbidden word in a label fails naming it; 4 shots fail; a scene with both `stage` and `shots` is refused; `stageLook` "dark" kept, "x" → "white".
- [ ] Steps 2–4 as Task 1 (`tests/prompt-story`, tsc).
- [ ] Step 5: commit `feat(prompt-story): check ละครตัวเส้น shots like the screen words`.

### Task 3: The writer composes shots

**Files:** Modify `src/lib/prompt-story/writer.ts`; Test `tests/prompt-story/writer-shots.test.ts`

**Interfaces — Produces:** the stage prompt (only for `design: "stage"`) adds the act-shot JSON shape, the four lists with Thai meanings, the limits, and rules: each scene either `"stage": {…}` or `"shots": [1–3]`; special shots suit the opening question, a two-person comparison, a big number, the closing line; at least half the scenes use `shots`; at most 2 actors and 2 props a shot; a `number` prop only with a figure written in the brief/plan; `then` for a change of action within a shot. `sceneOf` keeps `shots` only when `checkShots` passes, else the retry, else `{ shots: [plainShot(screen)] }` with the scene in `notes`. Motion and no-design prompts byte-identical (existing hash tests).

- [ ] Step 1: failing tests (as `writer-stage.test.ts`) — the stage prompt contains every action, place, prop and camera id and `"shots"`; a reply mixing special and shot scenes comes back checked; a shot with action `dance` is retried with a reason containing `shot.`, then becomes `plainShot`; a scene with both `stage` and `shots` keeps one per the rule you choose and documents it; motion prompt hash unchanged.
- [ ] Steps 2–4. Step 5: commit `feat(prompt-story): the writer storyboards ละครตัวเส้น scenes shot by shot`.

### Task 4: Two looks — the palette

**Files:** Create `src/lib/prompt-story/stage/palette.ts`; Modify `src/lib/card-theme.ts` (white keys `stw*`), `stage/pieces.tsx`, `stage/layouts.tsx`, `stage/chrome.tsx`, `stage/clip.tsx`, `stage/air.ts`; Test `tests/prompt-story/stage-palette.test.tsx`

**Interfaces — Produces:** `StagePalette` (every colour the stage draws: ground, ink, soft, accent, gold gradient stops, cone rgbs or none, glow on/off, figure ink/wet, pills, subtitle pill + words, contact words, rain colour, dust on/off, …) and `STAGE_PALETTES: Record<StageLook, StagePalette>` (`dark` = round 1's values exactly); every stage drawing takes its colours from the palette passed in (prop `pal` or a React context — choose one, use it everywhere, document it); `StageCtx.look?: StageLook`; `stageLayer` takes `look`; air in white: rain allowed, dust never.

- [ ] Step 1: failing tests — each special kind (`hook split number rescue alone end`) and the contact card render in white with `#f7f6f2` ground and no `#05070b`, and in dark with markup equal to round 1's (snapshot the dark markup of each kind before refactoring and assert it is unchanged); white uses no glow filter reference; white dust never drawn.
- [ ] Steps 2–4 (`tests/prompt-story`, `tests/calc/palette.test.ts`, tsc). Render one still per kind in white to the scratchpad and look at it. Step 5: commit `feat(prompt-story): ละครตัวเส้น white look beside the dark stage`.

### Task 5: The jointed figure and 14 actions

**Files:** Create `src/lib/prompt-story/stage/rig.tsx`; Test `tests/prompt-story/stage-rig.test.tsx`

**Interfaces — Produces:** `Pose` (tilt, head, la, ra, ll, rl, drop, rot — the mockup's fields), `POSES: Record<Exclude<StageAction, "walk" | "run">, Pose>`, `walkPose(t: number, run: boolean): Pose`, `mixPose(a, b, k): Pose`, `actionPose(a: StageAction, then: StageAction | undefined, u: number, t: number): Pose` (then at 40% with an eased 0.35-of-shot blend); `Rig({ x, ground, s, face, pose, pal, cold?, opacity })` → `<g>` (round head, fill ground colour, stroke ink, width 6 at s=1; dark look glow); `rigPoints(...)` returning hand and head positions for props to attach to.

- [ ] Step 1: failing tests — every action renders without NaN at u 0, .5, 1; `actionPose("clutch","kneel",.9,t)` equals `POSES.kneel` within 1°; `walkPose` changes leg angles over t; `lie` rotates the body flat; hand point of `carry` lies in front of the torso; markup has no animation/transition.
- [ ] Steps 2–4. Render the 14 actions as a contact sheet in both looks to the scratchpad and look at it. Step 5: commit `feat(prompt-story): ละครตัวเส้น jointed stick figure with 14 actions`.

### Task 6: Places and props

**Files:** Create `src/lib/prompt-story/stage/sets.tsx`; Test `tests/prompt-story/stage-sets.test.tsx`

**Interfaces — Produces:** `Place({ kind, band, pal, t, lit?, closed? })` and `Prop({ prop, at: [x, y], band, pal, t, p, words? })` (p = arrival 0→1) for every id; minimal line drawings in the palette (mockup's shop, bed + monitor with a moving heart-line, box, bill, umbrella, heart; design home, office desk+chair, street lamp, phone, shield, money stack, closed sign, cloud, number in the mockup's style); `number` draws `value.toLocaleString("en-US")` counting up over the shot's first 45% and its unit; `PLACE_MARKS: Record<StagePlace, { one: number; two: [number, number] }>` actor x marks; `PROP_SPOTS` default positions per prop. Reuse round-1 pieces (cloud, umbrella, shield, bills, shop) where they fit, themed by the palette.

- [ ] Step 1: failing tests — every place and prop renders in both looks with no NaN; a prop with p=0 draws nothing; a 12-letter word fits its prop box (letters × fs × KANIT_LETTER ≤ box); `number` shows `>0<` at start and `500,000` at end.
- [ ] Steps 2–4 with a scratchpad contact sheet of places and props in both looks. Step 5: commit `feat(prompt-story): ละครตัวเส้น places and props for story shots`.

### Task 7: Composing a story shot

**Files:** Create `src/lib/prompt-story/stage/shots.tsx`; Modify `stage/layouts.tsx` (`stageBody` delegates scenes with `shots`), `stage/air.ts`, `stage/sound.ts`; Test `tests/prompt-story/stage-shots.test.tsx`

**Interfaces — Produces:** `actShot(shot: ActShot, ctx: StageCtx, u: number, t: number)` → the sheet's content: place, actors at their marks (walk/run enter from the edge), props, heading (unzoomed), camera (`wide` none; `zoomIn` 1→1.35 about the first actor; `zoomOut` 1.25→1; `follow` pans with the first actor while walking; `split` place twice, actor 1 upper band, actor 2 lower, divider); `sceneShotAt(scene, dur, t): { index: number; u: number; fade: number }` from `shotTimes` with a 0.25 s fade at internal cuts; `stageBody` draws the current shot for `shots` scenes; `aboutRain` and `stageSounds` learn shots per the spec's Sound section (cues at the shot's own times).

- [ ] Step 1: failing tests — each camera × each size with two actors and two props keeps every word inside the sheet and the heading above the action; `sceneShotAt` switches index at the equal split and fades 0.25 s; a `cloud` shot is rain air and plays the storm loop + thunder; a `hospital` shot plays the monitor loop; no NaN/animation.
- [ ] Steps 2–4; render the mockup's 5-shot shop story as stills in both looks and compare with the mockup. Step 5: commit `feat(prompt-story): compose ละครตัวเส้น story shots with cameras`.

### Task 8: Remotion

**Files:** Modify `remotion/src/StoryClip.tsx` (pass `look`), `remotion/prepare/stage-samples.ts`, `remotion/prepare/prepare.test.ts`, `remotion/cloudrun/ship.sh`, `src/lib/quote-video/remotion.ts`; Test `tests/prompt-story/stage-clip.test.tsx`, `tests/quote-video/remotion-drawing.test.ts`

**Interfaces — Produces:** StoryClip draws stage clips in `readStageLook(input.stageLook)`; samples `st-free-stage-white` (portrait, white, the shop story as story shots + a special end) and `st-free-stage-mix` (landscape, dark, every remaining action/place/prop/camera at least once); both pass `checkScript`/`checkScene`; ship.sh smoke-renders them; `REMOTION_DRAWING` bumped.

- [ ] Step 1: failing tests — every action, place, prop and camera appears in the two new samples; `stageLayer` of each sample scene at three times contains its words.
- [ ] Steps 2–4 (whole suite, tsc both projects); render both samples locally to the scratchpad. Step 5: commit `feat(prompt-story): Remotion draws ละครตัวเส้น storyboards in both looks (drawing <fp>)`.

### Task 9: The storyboard editor

**Files:** Modify `src/lib/prompt-story/editor-state.ts`, `src/app/studio/prompt-story/ScriptEditor.tsx`, `StageFields.tsx`, `StagePreview.tsx`; Create `src/app/studio/prompt-story/ShotCard.tsx`; Test `tests/prompt-story/storyboard-editor.test.tsx`

**Interfaces — Produces:** pure helpers `addShot(scene)`, `dropShot(scene, k)`, `moveShot(scene, k, dir)`, `moveScene(scenes, i, dir)`, `editShot(scene, k, shot)`, `toShots(scene)` / `toSpecial(scene, kind)` (parking the other form as round 1 parks layouts), `shotGaps(shot)` and `stageGapAt` counting shot gaps; `ShotCard` — preview (StagePreview of that shot alone), selects for place/camera, per actor action/then/label (add/remove second actor), props 0–2 with word/value/unit (value read-only from the brief's numbers), heading words; scene header with move up/down and the kind switch ("ช็อตเล่าเรื่อง" + the six special kinds); limits as maxLength.

- [ ] Step 1: failing tests — add→drop→add keeps typed words; moveShot up then down restores order; moveScene keeps each voice with its shots; switching a scene to a special kind and back restores its shots; `stageGapAt` names an empty actor label only when required (labels are optional — empty is fine) and an empty prop word where required (umbrella/shield/closed/cloud); markup for `design="stage"` contains `ช็อตที่ 1`, `สถานที่`, `มุมกล้อง`, `ท่าทาง`; motion/no-design markup unchanged.
- [ ] Steps 2–4. Step 5: commit `feat(prompt-story): ละครตัวเส้น storyboard — edit, add and reorder shots`.

### Task 10: The form — look chips

**Files:** Modify `src/app/studio/prompt-story/PromptStoryBoard.tsx`, `src/lib/prompt-story/form-design.ts`, `src/app/studio/prompt-story/actions.ts`; Test `tests/prompt-story/stage-form.test.tsx`

**Interfaces — Produces:** under ละครตัวเส้น a radiogroup `หน้าตาละครตัวเส้น`: **พื้นขาว เส้นดำ** (ใหม่ tag, default) / **เวทีมืด**, remembered with the look; `writeArgs`/`makeArgs` and the write/make actions carry `stageLook` for stage only; previews in the editor follow it; changing it after a script is written needs no rewrite (drawing only).

- [ ] Step 1: failing tests — the chips render under stage only, white checked by default; `writeArgs({design:"stage", stageLook:"dark"})` carries it; motion/classic carry none; the make action keeps it.
- [ ] Steps 2–4 (whole suite, tsc, lint on touched files). Step 5: commit `feat(prompt-story): pick ละครตัวเส้น white or dark`.
