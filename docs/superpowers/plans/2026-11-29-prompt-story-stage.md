# คลิปตามโจทย์ ละครตัวเส้น Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A third look for คลิปตามโจทย์, ละครตัวเส้น, in which the writer scripts a short stick-figure drama on a dark stage and Remotion draws every scene, with no AI pictures, as the owner approved on mockup v2.

**Architecture:** `design: "stage"` and a per-scene `stage` layout ride the same pipeline โมชันกราฟิก uses (writer → checks → draft → editor → make → Remotion). The drawing lives in `src/lib/prompt-story/stage/` as pure functions of scene time `t` returning SVG/JSX on a 540 × 600 sheet scaled into the frame; `remotion/src/StoryClip.tsx` gains a stage branch beside its motion branch, and the editor previews the same functions in the browser. Ambience is synthesized once into `remotion/sounds/st-*.mp3`.

**Tech Stack:** Next.js 15 / React 19, TypeScript, Remotion 4.0.532 (Cloud Run), vitest, ffmpeg (sound synthesis only).

**Spec:** `docs/superpowers/specs/2026-11-29-prompt-story-stage-design.md`. Visual reference: mockup https://claude.ai/artifact/79vSxpqgvHN8LfmFmUbNdN; its source is `/private/tmp/claude-501/-Users-pheerapatpisit--claude-spares-spare-QklANo/4ec9f8e4-6efe-456b-bdf2-502eba77436e/scratchpad/rain/rain-scene-mockup.html` (canvas on 540 × 960; subtract 90 from its y values to get the sheet's). Template: the โมชันกราฟิก build (commit ad404508, `docs/superpowers/plans/2026-11-26-prompt-story-motion.md`) — mirror its files and tests wherever this plan says "as motion".

## Global Constraints

- Absent `design` (หน้าตาเดิม) and `design: "motion"` behave exactly as today; every existing test passes unchanged, the `oldMarkup` hash in `tests/prompt-story/frames.test.ts` included.
- `PromptDesign = "motion" | "stage"`. The field is `design`, never a `style` value.
- Thai names: design chip **ละครตัวเส้น** with tag **ใหม่**; kinds **เปิดคำถาม, เทียบสองคน, ตัวเลขใหญ่, ของมาช่วย, คนเดียวเจอเรื่อง, คำปิดท้าย** (ids `hook, split, number, rescue, alone, end`); troubles **เมฆฝน, เตียงโรงพยาบาล, ไฟไหม้, บิลค่ารักษาปลิว, ร้านปิด, ไม้เท้า** (ids `storm, hospital, fire, bills, closed, cane`); helps **ร่ม, โล่, ห่วงชูชีพ, ตาข่ายนิรภัย, เสาค้ำบ้าน, ร้านเปิดไฟ** (ids `umbrella, shield, ring, net, pillar, shop`).
- `STAGE_LIMITS = { small: 22, big: 22, pill: 16, word: 12, tag: 22, unit: 10, tick: 24, endSmall: 10, endBig: 8, endBottom: 26 }`.
- Colours in `STORY_CLIP_COLORS` (src/lib/card-theme.ts): `stGround #05070b`, `stRed "214,54,46"`, `stGold "240,176,40"`, `stWhite "235,235,240"` (the three cones as rgb triples), `stGoldTop #ffd36b`, `stGoldBottom #e79b16`, `stFigure #f4efe2`, `stWet #96c4f5`, `stRedPill #e0574c`, `stRedWords #ffb4ab`, `stGoldPill #e5aa2e`, `stGoldWords #ffe2a3`, `stCloud #2b3343`, `stCloudEdge #5a6680`, `stRain rgba(210,220,235,0.5)`, `stLine #7d8696`, `stTick #6fd39d`, `stContact #e8d6a8`.
- Font: `"Kanit"` 500 and 800 only (already registered in `remotion/src/Clip.tsx` FONTS and downloaded by prepare).
- Every number on screen comes from the brief or the plan figure, checked by `check.ts`; the drawing never computes a new figure.
- Drawing is a pure function of `t`: no CSS animations, transitions, timers or `useCurrentFrame` inside `src/`; divs lay out under `.sat` (display:flex, position:relative), as motion's do.
- No music in a stage clip; ambience only (Task 7).
- Writer model for stage: the same call motion makes (`prefer: "claude-sonnet-5"`, `within: ["gemini-3.7-flash", "gpt-5"]`, `effort: "low"`).
- Stage clips carry no `device` and no `asset`; `paints(scene, "stage")` is always false.
- Branch `feat/stage-drama` in the main folder. Stage only your own files (`git add <paths>`, never `-A`). Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A stage script reaching `keptInput` loses its design** (make.ts:187 keeps only `"motion"`), so the clip renders as หน้าตาเดิม and charges pictures — Task 4 tests `keptInput` keeps `"stage"`.
2. **A brief with no numbers, yet the writer picks `number`** — `checkStage` refuses, the retry happens, then the hook fallback; Task 3 tests it.
3. **A Thai word at its limit overflows the sheet in square or landscape** — every drawn word goes through a fit (`fitSize` from motion/fit.ts with Kanit's width); Task 6 tests the longest allowed words in all three sizes stay inside the sheet width.
4. **The agent switches a scene's kind and back and loses what they typed** — Task 8 parks the previous layout per scene (as `ParkedMotion` does) and tests the round trip.
5. **A stage draft with stale `device`/`asset`/`picture` from an edit or a rewrite reaches make and is charged** — `checkedPromptStory` drops them for stage and `pictureScenes` counts 0; Task 2 tests it.

---

### Task 1: Types, what paints, the form's design values

**Files:**
- Modify: `src/lib/prompt-story/types.ts`
- Modify: `src/lib/prompt-story/form-design.ts`
- Test: `tests/prompt-story/stage-types.test.ts`

**Interfaces:**
- Produces (types.ts):
  - `PromptDesign = "motion" | "stage"`
  - `STAGE_TROUBLES = ["storm","hospital","fire","bills","closed","cane"] as const`, `StageTrouble`; `STAGE_HELPS = ["umbrella","shield","ring","net","pillar","shop"] as const`, `StageHelp`; `TROUBLE_NAMES: Record<StageTrouble,string>`, `HELP_NAMES: Record<StageHelp,string>` with the Thai names above
  - `StageLayout = { kind: "hook"; lines: [string, string] } | { kind: "split"; bad: string; good: string; trouble: StageTrouble; troubleWord: string; help: StageHelp; helpWord: string } | { kind: "number"; value: number; unit: string; tag: string; who: string; trouble: StageTrouble } | { kind: "rescue"; who: string; help: StageHelp; helpWord: string; ticks: [string, string] } | { kind: "alone"; who: string; trouble: StageTrouble; troubleWord: string } | { kind: "end"; lines: [string, string, string] }`
  - `StageKind = StageLayout["kind"]`; `STAGE_KINDS: { id: StageKind; name: string }[]` in the order hook, split, number, rescue, alone, end; `STAGE_LIMITS` as in Global Constraints
  - `PromptScene.stage?: StageLayout`
  - `paints(scene, design)`: returns false when `design === "stage"` (before any other rule)
- Produces (form-design.ts): `FormDesign = PromptDesign | "classic"`; `readDesign(stored)`: `"classic"` → classic, `"motion"` → motion, anything else (incl. undefined) → `"stage"`; `designArg` passes `"motion"` and `"stage"` through; `LOOK_NAME.stage = "ละครตัวเส้น"`.

- [ ] **Step 1: Write the failing tests:** `paints` is false for a stage scene with picture words, and for a stage scene carrying `motion: {kind:"card"…}`; motion and no-design truth tables unchanged (copy two cases from `motion-types.test.ts`); `pictureScenes({ design: "stage", scenes: [5 plain scenes] })` is 0; `STAGE_KINDS.map(k=>k.name)` equals the six Thai names in order; `readDesign(undefined) === "stage"`, `readDesign("motion") === "motion"`, `readDesign("classic") === "classic"`, `readDesign("x") === "stage"`; `designArg("stage") === "stage"`; `staleWords("stage","motion")` contains `ละครตัวเส้น` and `โมชันกราฟิก`; `writeArgs({…, design: "stage"}).design === "stage"`.
- [ ] **Step 2:** `npx vitest run tests/prompt-story/stage-types.test.ts` — FAIL.
- [ ] **Step 3:** Implement. Update `motion-form.test.tsx`/`form-design` tests only where they asserted `readDesign(undefined) === "motion"` (now `"stage"`); nothing else.
- [ ] **Step 4:** `npx vitest run tests/prompt-story` — PASS (the known `asset-scene.test.ts` font failure may remain).
- [ ] **Step 5:** Commit `feat(prompt-story): ละครตัวเส้น layouts, props and what a stage scene paints`.

### Task 2: Checking a stage layout

**Files:**
- Modify: `src/lib/prompt-story/check.ts`, `src/lib/prompt-story/checked.ts`
- Test: `tests/prompt-story/stage-check.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `export function checkStage(m: unknown, allowed: Set<number>, forNumber: Set<number>): StageLayout | string[]` beside `checkMotion` — reasons as `"stage.<field>: why"`; shape per kind (enums in the lists; `lines`/`ticks` exact lengths; hook small may be "", every other string non-empty; `value` a positive integer in `forNumber`); every string within its `STAGE_LIMITS` key and through the same word rules `checkMotion` applies (reuse its private helpers); strings trimmed to single spaces. `checkScene` adds `checkStage` reasons when `scene.stage` is set.
- `checkedPromptStory`: `design` kept for `"motion"` and `"stage"`; with stage each scene must carry a `stage` that passes (`allowedFor`, `deviceAllowed`), else `ฉากที่ N: แบบฉากใช้ไม่ได้` refusal; `device`, `asset` and `motion` dropped and `picture` set to `""` on every stage scene; `showFigure` kept as today.

- [ ] **Step 1: Write the failing tests:** one valid layout of each kind comes back equal; `number` value 500000 passes for brief "ค่าผ่าตัด 500,000 บาท" and fails (reason contains `stage.value`) for brief "กลัวป่วย"; `trouble: "flood"` fails with `stage.trouble`; a pill of 17 letters fails; a tick "เบี้ยถูก" fails on the forbidden word as motion's tick test does; hook `lines: ["", "ทำไม?"]` passes and `["ทำไม?", ""]` fails; `checkedPromptStory` with `design: "stage"` keeps the design, returns `picture: ""` and no `device`/`asset` for a scene sent with a device and picture words, and refuses a scene without `stage`; `pictureScenes` of the result is 0.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run tests/prompt-story` — PASS.
- [ ] **Step 5:** Commit `feat(prompt-story): check a ละครตัวเส้น layout like the screen words`.

### Task 3: The writer writes a stage drama

**Files:**
- Modify: `src/lib/prompt-story/writer.ts`
- Test: `tests/prompt-story/writer-stage.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `writeStory`/`rewriteScene` accept `design: "stage"`. `STAGE_SCENE_SHAPE` (voice, screen, `"picture": ""`, showFigure, `"stage": {…}`), `stageRules(count)`: one JSON shape per kind with limits, the trouble and help lists with their Thai meaning, first scene `hook`, last `end` when count ≥ 3, at least one `split`, no two neighbours of one kind, `number.value` only a figure written in the brief or plan (else never `number`), no device. `defaultAsk` uses motion's model call for `"stage"` too. `sceneOf` keeps `stage` only when `checkStage` passes; one retry with reasons; still failing → `export const plainStage = (screen: string): StageLayout => ({ kind: "hook", lines: ["", screen] })`, scene number in `notes`. Stage scenes never get `device`, `asset`, `motion` or picture words; no painted cap applies. Without `design` and with `"motion"`, prompts and calls are byte-identical to today.

- [ ] **Step 1: Write the failing tests** (as `writer-motion.test.ts`): the stage prompt contains each kind id, `"stage"`, `storm` and `umbrella`; the motion prompt is unchanged (assert it contains no `"stage"`); a valid 5-scene stage reply comes back with its layouts and every `picture === ""`; scene 3 `{kind:"number", value: 12345}` for a brief without 12345 is retried with a reason containing `stage.value`, then becomes `plainStage(screen)` with 3 in `notes`; a reply scene carrying a `device` comes back without it; `chat` is called with `prefer: "claude-sonnet-5"` for stage; `rewriteScene` with `design: "stage"` returns a checked `stage`.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run tests/prompt-story` — PASS.
- [ ] **Step 5:** Commit `feat(prompt-story): the writer scripts a ละครตัวเส้น drama, scene by scene`.

### Task 4: Drafts, actions and making the clip

**Files:**
- Modify: `src/app/studio/prompt-story/actions.ts` (l.79, l.189), `src/lib/quote-video/make.ts` (`keptInput` l.187; `reasonWords`), `src/lib/prompt-story/frames.tsx` (`freeLook` returns `{}` for stage — the stage branch draws its own ground)
- Test: `tests/prompt-story/stage-make.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `writePromptStory`/`rewritePromptScene`/`makePromptStory` pass `design: "stage"` exactly as `"motion"`; `keptInput` keeps `design` when it is `"motion"` or `"stage"` on a คลิปตามโจทย์; `drawPictures` paints nothing for a stage clip (it already follows `paints`); `reasonWords` names `stage.*` reasons "แบบฉาก"; `redrawPicture` on a stage scene is refused with the existing wording.

- [ ] **Step 1: Write the failing tests** (mocks as `motion-make.test.ts`): a 5-scene stage clip calls `drawScenePicture` 0 times, stores `pictures` all `null`, holds `promptStoryPrice` equal to the clip with 0 pictures; `keptInput` of a stage input keeps `design: "stage"` and of `design: "x"` drops it; `writePromptStory` with `design: "stage"` saves `asked.design === "stage"`; `redrawPicture` on scene 0 of a stage clip is refused.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run tests/prompt-story tests/quote-video` — PASS.
- [ ] **Step 5:** Commit `feat(prompt-story): ละครตัวเส้น through drafts and making, no pictures charged`.

### Task 5: The stage's pieces — colours, figure and the twelve props

**Files:**
- Modify: `src/lib/card-theme.ts` (the `st*` keys)
- Create: `src/lib/prompt-story/stage/sheet.ts` — `SHEET = { w: 540, h: 600 }`; `UPPER = { y0: 115, y1: 350, ground: 328 }`, `LOWER = { y0: 354, y1: 600, ground: 574 }`, `WHOLE = { y0: 115, y1: 600, ground: 550 }`; `sheetBox(size): { x: number; y: number; scale: number }` (portrait `{x:0,y:160,scale:2}`; square and landscape scale 1.367, top 20, centred); `subBox(size): { top: number; fs: number }` (portrait 1440/54, square and landscape 900/44); `pillTop(size)` (portrait 1760, others 1030)
- Create: `src/lib/prompt-story/stage/pieces.tsx` — SVG pieces on sheet coordinates, each a pure function returning `<g>`: `Figure({ x, ground, s, pose: "stand" | "hurt" | "hold" | "cheer", wet: number, glow: "warm" | "cold", opacity })`, `Cone({ stage, rgb, x, spread, opacity })`, `Rain({ stage, t, amount, shelter? })` (90 seeded drops, `scatter` as story-meta-motion.tsx's), `Pill({ text, x, y, red, opacity })`, `Tick`, `GoldWords` (an SVG `linearGradient` stGoldTop→stGoldBottom), and the props `Trouble({ kind: StageTrouble, stage, x, p, strike, word, t })` and `Help({ kind: StageHelp, stage, x, p, word, t })` where `p` is 0→1 arrival and `strike` 0→1 the hit. Drawings: storm = the mockup's cloud drifting in with the word, a white flash at strike; hospital = a bed with a heart-line drawn in, word on its headboard; fire = three flames rising at the figure's side; bills = the mockup's bills fluttering; closed = the mockup's shop with a red "ปิด" sign and dark window; cane = a cane at the hand and a clock; umbrella = the mockup's canopy opening (and `shelter(x,y)` for the rain); shield = a gold shield rising in front; ring = a ring thrown on an arc landing round the waist; net = a net strung under the stage line; pillar = a pillar sliding under a tilting roof line; shop = the mockup's lit shop with "เปิด".
- Test: `tests/prompt-story/stage-pieces.test.tsx`

**Interfaces:**
- Consumes: Task 1 types; `fitSize` (motion/fit.ts) with `perLetter = 0.6` for Kanit.
- Produces: the names above, used by Tasks 6 and 8.

- [ ] **Step 1: Write the failing tests** (`renderToStaticMarkup`): every `Trouble` kind at `p=1, strike=1` and every `Help` kind at `p=1` render markup containing its word and no `NaN`; at `p=0` each renders nothing visible (`opacity="0"` or no element); `Figure` with `pose:"hurt", wet:1` uses `#96c4f5`-mixed stroke and with `wet:0` `#f4efe2`; `Rain` with the umbrella's `shelter` has fewer drops than without; `sheetBox("portrait")` is `{x:0,y:160,scale:2}` and the scaled sheet of every size fits inside `SIZES[size]` above `subBox(size).top`; markup never contains `animation` or `transition`.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement (port the mockup's canvas drawing to SVG; glow = one shared `feGaussianBlur` filter per svg).
- [ ] **Step 4:** run — PASS.
- [ ] **Step 5:** Commit `feat(prompt-story): ละครตัวเส้น figure, spotlights, rain and twelve props`.

### Task 6: Drawing a stage scene

**Files:**
- Create: `src/lib/prompt-story/stage/layouts.tsx`, `src/lib/prompt-story/stage/chrome.tsx`, `src/lib/prompt-story/stage/clip.tsx`
- Test: `tests/prompt-story/stage-draw.test.tsx`

**Interfaces:**
- Consumes: Task 5; `captionShown`/`wordAt` (quote-video/caption.ts), `wordTimes`/`LEAD`/`XFADE`/`SIZES` (timeline.ts), `VIDEO_WORDS.th` contact words, `StoryContext` contact fields as `motionContact` reads them.
- Produces:
  - `export type StageCtx = { size: VideoSize; dur: number; figure: { text: string; big?: boolean }[] | null }`
  - `export function stageBody(scene: PromptScene, ctx: StageCtx, t: number): JSX.Element` — full-frame: the rain over the whole frame, then one `<svg viewBox="0 0 540 600">` placed by `sheetBox` with the kind's drawing and timings from the spec's Motion section; `showFigure` with `ctx.figure` draws `number` with the figure lines (big lines gold). A scene with no `stage` draws `plainStage(scene.screen)`.
  - `export function StageSubtitle({ words, voiceSec, size, t })` — as `MotionSubtitle` but Kanit 500, white words on `rgba(255,255,255,0.08)` pills, the spoken word in stGoldTop, at `subBox`
  - `export function stagePill({ contact, size })` — the "name · LINE @id" pill (name only when no LINE) at `pillTop`
  - `export function stageContact({ contact, customer, narrator, size, t })` — the closing card on the stage: gold cone, photo circle or initial, name (Kanit 800), `contactFor/contactMore`, both `contactLines`, phone and LINE, the small print and "Application by www.advisortool.app" as `motionContact` has
  - `export function stageLayer(p: { scene: PromptScene | null; c: StoryContext; t: number; dur: number; figure: StageCtx["figure"] }): JSX.Element` — ground stGround, body (`scene` null → `stageContact`), subtitle, and `stagePill` on every scene but the contact
  - `export function stageJoin(s: number, t: number, T: number, nextStart?: number): CSSProperties` — opacity in over the first `XFADE` of every scene but the first, out over the next scene's first `XFADE`

- [ ] **Step 1: Write the failing tests:** for each kind × size, `stageBody` at `t = dur - 0.3` contains every word of the layout and `Kanit`; `number` at t=0 shows `>0<` and at t=dur shows `500,000`; `split` at t=0.1·dur shows no help word and at t=0.9·dur shows it; the longest allowed words (22-letter Thai lines, 16-letter pills) at every size render with font sizes that keep `letters × fs × 0.6 ≤` their box (assert via the computed `font-size` values); `showFigure` draws the three `figureLines`; `StageSubtitle` marks word 2 in `#ffd36b` while it is spoken; `stageLayer` of the contact scene has the agent's name and LINE and no pill; `stageJoin(1, 0, …)` has opacity 0 and `(1, XFADE, …)` 1; no `animation`/`transition`/`NaN` in any markup.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** run — PASS.
- [ ] **Step 5:** Commit `feat(prompt-story): draw ละครตัวเส้น scenes as functions of time`.

### Task 7: Sound and Remotion

**Files:**
- Create: `scripts/stage-sounds.sh` — ffmpeg `lavfi` synthesis into `remotion/sounds/`: `st-rain.mp3` (30 s loop, pink noise band-passed 1–6 kHz), `st-storm.mp3` (heavier rain), `st-thunder.mp3` (3 s brown-noise burst, low-passed, decaying), `st-monitor.mp3` (1 kHz 0.12 s beep every 1 s), `st-fire.mp3` (low-passed noise + random clicks), `st-paper.mp3` (high-passed noise bursts), `st-wind.mp3` (band-passed noise with slow tremolo), `st-clock.mp3` (click every 1 s), `st-chime.mp3` (two sine partials, 1.5 s decay); each ≤ 300 KB, loops seamless (fade 0.2 s both ends); run it once and commit the files
- Create: `src/lib/prompt-story/stage/sound.ts` — pure: `TROUBLE_LOOP: Record<StageTrouble, string>` (storm→st-storm, hospital→st-monitor, fire→st-fire, bills→st-paper, closed→st-wind, cane→st-clock); `export function stageSounds(input: PromptStoryInput, scenes: { start: number; dur: number; voiceSec: number }[], total: number): { bed: string; loops: { file: string; from: number; to: number }[]; cues: { file: string; at: number; volume: number }[] }` — the bed `st-rain` whole clip; a loop for each scene whose layout has a trouble (split, number, alone) over that scene; a `st-thunder` cue (0.6) at a storm's strike time and a `st-chime` cue (0.5) at a help's arrival time (the spec's fractions of `dur`, plus `LEAD`); `export function stageVolume(kind: "bed" | "loop", T, scenes, total)` — `musicVolume`'s shape scaled so the bed peaks 0.12 and a loop 0.18
- Modify: `remotion/src/StoryClip.tsx` — `const stage = freeIn?.design === "stage"`; a branch before motion's: each layer `<AbsoluteFill style={stageJoin(...)}>` with `stageLayer`; ground `stGround`; no `motionBars`/`motionWipe`; `<Audio>` of the voice as today; `StageSound` (new `remotion/src/StageSound.tsx`, `Audio`+`Sequence` as `Fx.tsx`, files from `staticFile("fx/…")`) instead of `FxSound` music; `FxSound` is not drawn for stage clips
- Modify: `src/lib/quote-video/remotion.ts` (`REMOTION_DRAWING`), `remotion/prepare/prepare.test.ts` (blocks `st-free-stage` portrait: hook, split storm/umbrella, number bills, rescue shop, alone hospital, end; `st-free-stage-2` landscape: split fire/shield, split closed/ring, alone cane, rescue net, rescue pillar, end — every trouble and help appears once)
- Test: `tests/prompt-story/stage-sound.test.ts`, `tests/prompt-story/stage-clip.test.tsx`, `tests/quote-video/remotion-drawing.test.ts`

**Interfaces:**
- Consumes: Tasks 5–6.
- Produces: rendered stage clips; the fingerprint.

- [ ] **Step 1: Write the failing tests:** `stageSounds` of a 3-scene stage input [hook, split storm/umbrella, end] gives bed `st-rain`, one loop `st-storm` over scene 2 only, a thunder cue at `start₂ + LEAD + 0.38·dur₂` (±0.01) and a chime at `start₂ + LEAD + 0.62·dur₂`; `stageVolume("loop", …)` ≤ 0.18 and lower while the voice speaks; every file `stageSounds` names exists in `remotion/sounds/`; `stage-clip.test.tsx`: `stageLayer` for each scene of the prepare blocks at three times contains its words.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Run `bash scripts/stage-sounds.sh`; implement; run `npx vitest run tests/quote-video/remotion-drawing.test.ts`, copy the printed fingerprint into `REMOTION_DRAWING`, run again.
- [ ] **Step 4:** `npx vitest run` passes (known font failures aside); `npx tsc --noEmit` clean; in `remotion/` (`npm ci` first if needed) `npx tsc --noEmit` clean.
- [ ] **Step 5:** Commit `feat(prompt-story): Remotion draws ละครตัวเส้น clips with their ambience (drawing <fingerprint>)` — include `remotion/sounds/st-*.mp3`.

### Task 8: The editor — stage kinds, props and a preview

**Files:**
- Modify: `src/lib/prompt-story/editor-state.ts`, `src/app/studio/prompt-story/ScriptEditor.tsx`
- Create: `src/app/studio/prompt-story/StageFields.tsx`, `src/app/studio/prompt-story/StagePreview.tsx` (`"use client"`)
- Test: `tests/prompt-story/stage-editor.test.tsx`

**Interfaces:**
- Consumes: Tasks 1, 2, 6.
- Produces:
  - `export function stageDefault(kind: StageKind, scene: PromptScene, numbers: number[]): StageLayout | string` — built from the scene's screen words (hook `["", screen]`; end `["เพราะ", "", screen]` with big left for the agent; split/alone default `storm`, rescue/split help `umbrella`, words empty); `number` as `motionDefault` picks its value, else `NUMBER_NEEDS`
  - `export function toStage(scene: PromptScene, layout: StageLayout): PromptScene` (drops `device`, `asset`, `motion`; picture `""`)
  - `ParkedStage` parked per scene and kind as `ParkedMotion`, with `toStageKindAt`/`editStageAt` mirroring `toKindAt`/`editMotionAt`; `stageGapAt(scenes)` → the first scene with an empty required field (message `needLayoutWords`)
  - `ScriptEditor` with `design="stage"`: radio group labelled `แบบของฉาก ${i+1}` listing `STAGE_KINDS` only; `StageFields` per kind (labels: บรรทัดบน, คำถามใหญ่, ป้ายคนไม่เตรียม, ป้ายคนเตรียมไว้, เรื่องร้าย (chips of `TROUBLE_NAMES`), คำบนเรื่องร้าย, ของช่วย (chips of `HELP_NAMES`), คำบนของช่วย, ตัวเลขนี้คือ, ตัวเลข (มาจากโจทย์ แก้ไม่ได้), หน่วย, ป้ายคน, ติ๊กที่ 1, ติ๊กที่ 2, บรรทัดเล็ก, คำใหญ่, บรรทัดล่าง); the count line reads `ละครตัวเส้น ${n} ฉาก · ระบบวาดทุกฉาก (ไม่คิดค่ารูป)`
  - `StagePreview({ scene, size })` — as `MotionPreview`: `stageBody` + subtitle in a scaled box, rAF loop over `dur + 1.2`, reduced motion shows `t = dur - 0.3`; Kanit from Google Fonts (`<link … family=Kanit:wght@500;800 … precedence="default">`)
- Without `design`, or with motion, the editor renders exactly as today.

- [ ] **Step 1: Write the failing tests:** `stageDefault("number", scene with voice "ค่าผ่าตัด 500,000 บาท", [500000])` → value 500000; with `[]` → `NUMBER_NEEDS`; switching scene 0 hook → split → hook restores the typed line; `renderToStaticMarkup(<ScriptEditor design="stage" …/>)` contains `แบบของฉาก 1`, `เปิดคำถาม`, `ระบบวาดทุกฉาก` and not `ภาพ AI` nor `อุปกรณ์`; with `design="motion"` the markup equals today's (`motion-editor.test.tsx` unchanged); `stageGapAt` names a split with empty `helpWord`.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run tests/prompt-story` — PASS.
- [ ] **Step 5:** Commit `feat(prompt-story): edit each ละครตัวเส้น scene's kind, props and words, with a live preview`.

### Task 9: The form — ละครตัวเส้น first

**Files:**
- Modify: `src/app/studio/prompt-story/PromptStoryBoard.tsx` (`DESIGNS`, `StyleChips`, step 2, price line)
- Test: `tests/prompt-story/stage-form.test.tsx`

**Interfaces:**
- Consumes: Tasks 1, 4, 8.
- Produces: `DESIGNS` = ละครตัวเส้น (with a `ใหม่` tag), โมชันกราฟิก (ใหม่), หน้าตาเดิม; initial state from `readDesign` (no stored choice → stage); with stage the step title is `หน้าตาคลิป`, and สไตล์รูป, ภาพอ้างอิงสไตล์จากคลัง and คุณภาพรูป are not rendered; `ScriptEditor`, `writePromptStory` and `makePromptStory` receive `design: "stage"`; the price shows ฿0 for pictures (follows `pictureScenes`).

- [ ] **Step 1: Write the failing test** (render as `motion-form.test.tsx`): with nothing stored the board shows `ละครตัวเส้น` checked first, then `โมชันกราฟิก (ใหม่)` and `หน้าตาเดิม`, and no `aria-label="สไตล์รูป"` nor `aria-label="คุณภาพรูป"`; with stored `"motion"` the style chips show as today; the write action mock receives `design: "stage"`.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run` passes; `npx tsc --noEmit` and `npm run lint` clean.
- [ ] **Step 5:** Commit `feat(prompt-story): ละครตัวเส้น is the form's first look`.

### Task 10: Real samples for the owner

- [ ] **Step 1:** Render the two prepare blocks locally with Remotion (as the earlier `tests/scratch/health-final` samples were made) into `tests/scratch/stage/` (git-ignored): portrait and landscape MP4 with real voice from the prepare audio; one still per scene.
- [ ] **Step 2:** Screenshot the form's step 2 and the editor on the local dev server (owner-only page; signed-in look may need the owner).
- [ ] **Step 3:** Send the owner the clips and stills; list any difference from the mockup; wait for their word before merging main and pushing (production-rollout: push main → Cloudflare Workers Builds + the Remotion job workflow; then the มีอะไรใหม่ notice row).
