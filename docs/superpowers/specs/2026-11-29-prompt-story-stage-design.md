# คลิปตามโจทย์ — หน้าตาละครตัวเส้น

Owner, 2026-11-29: sent `rain-demo.mp4` (a HyperFrames clip: two stick figures under spotlights on a dark stage, a storm
cloud soaks the unprepared one, a gold umbrella opens over the prepared one, an end line) and asked for คลิปตามโจทย์ to
make clips like it. Mockup v2 https://claude.ai/artifact/79vSxpqgvHN8LfmFmUbNdN (session scratchpad
`rain/rain-scene-mockup.html`, a canvas drawing on a 540 × 960 sheet) — the owner answered **ก ก ก ก ก**:

1. the look is named **ละครตัวเส้น**;
2. it is added as the **first** choice of หน้าตาคลิป; โมชันกราฟิก (ใหม่) and หน้าตาเดิม stay;
3. the first round of props is the six troubles and six helps below;
4. a **ตัวเลขใหญ่** scene exists, with figures from the brief or the plan table only;
5. sound is the voice + **ambience by the scene's trouble** (no music).

The mockup's drawing (`DRAW.hook/split/number/rescue/end`, `figure`, `cone`, `rain`, `cloud`, `umbrella`, `bills`, `shop`,
`tick`, `pill`) is the visual reference; its coordinates and colours are the starting values.

## What changes for the agent

- Step 2 หน้าตาคลิป gets a first chip **ละครตัวเส้น** with a **ใหม่** tag. Picked, the rows สไตล์รูป, ภาพอ้างอิงสไตล์จากคลัง and
  คุณภาพรูป are hidden: the system draws every scene, so the picture price is ฿0 and only the clip and voice are charged.
- A form with no remembered choice starts on ละครตัวเส้น; a remembered โมชันกราฟิก or หน้าตาเดิม stays.
- The writer writes a short drama: every scene gets a stage layout (below), its props and its words.
- The editor's แบบฉาก lists the six stage kinds only (no อุปกรณ์, no ภาพจากคลัง, no ภาพ AI); each scene's fields follow its
  kind, with trouble and help pickers, and a looping preview of the scene.
- The clip: a near-black stage, spotlights, the look's air (light rain in a scene about rain — a `storm` trouble or an `umbrella` help, and in the hook and end of a clip that has one; elsewhere slow dust motes in the light — owner chose ข, 2026-11-30), Kanit words, the spoken line as a subtitle in the
  bottom part, the agent's name and LINE in a pill under it on every scene, and the agent's card at the end.

## Layouts (`PromptScene.stage`)

| kind | Thai | fields |
|---|---|---|
| `hook` | เปิดคำถาม | `lines: [small, big]` (small may be "") |
| `split` | เทียบสองคน | `bad`, `good` (the two pills), `trouble`, `troubleWord`, `help`, `helpWord` |
| `number` | ตัวเลขใหญ่ | `value` (a whole number from the brief or the plan), `unit`, `tag`, `who` (pill), `trouble` |
| `rescue` | ของมาช่วย | `who` (pill), `help`, `helpWord`, `ticks: [string, string]` |
| `alone` | คนเดียวเจอเรื่อง | `who` (pill), `trouble`, `troubleWord` |
| `end` | คำปิดท้าย | `lines: [small, big, bottom]` |

Troubles (`StageTrouble`): `storm` เมฆฝน พายุ, `hospital` เตียงโรงพยาบาล, `fire` ไฟไหม้, `bills` บิลค่ารักษาปลิว,
`closed` ร้านปิด, `cane` ไม้เท้า แก่ตัว. Helps (`StageHelp`): `umbrella` ร่ม, `shield` โล่, `ring` ห่วงชูชีพ, `net`
ตาข่ายนิรภัย, `pillar` เสาค้ำบ้าน, `shop` ร้านเปิดไฟ.

Limits in characters: hook small 22, hook big 22, pill (`bad`/`good`/`who`) 16, trouble/help word 12, tag 22, unit 10,
tick 24, end small 10, end big 8, end bottom 26. Every text field passes the screen words' rules (`FORBIDDEN`, other
insurers, digits only for numbers in the brief or plan). `value` must be in `deviceAllowed(brief, figure)`.

A `showFigure` scene (ใส่เบี้ยจริง) is drawn as a ตัวเลขใหญ่ of the figure card's lines (`figureLines`). Devices and library
parts are not used in this look; a stage script never carries `device` or `asset`.

The writer: first scene `hook`; last scene `end` when there are 3 scenes or more; at least one `split`; no two neighbours
of one kind; `number` only when the brief or plan has a figure that fits. A scene whose layout fails twice becomes
`{ kind: "hook", lines: ["", screen] }` and is listed in `notes`.

## Motion (scene time `t`, scene length `d`)

- hook: figure and white cone in over 0–0.7 s, the two lines rise 0.4–1.1 s.
- split: the lower stage dims at 0.12d; the trouble comes in 0.2d–0.33d and strikes 0.38d–0.48d (the upper figure hunches
  and turns wet blue, a flash for `storm`); at 0.58d the upper stage dims and the lower lights; the help arrives
  0.62d–0.72d with its word.
- number: the trouble's prop at once (bills flutter; others stand by the figure), the value counts 0 → `value` from 0.1d
  over min(1.5 s, 0.35d), `toLocaleString("en-US")`.
- rescue: the help is there; its light comes up 0.12d–0.25d; ticks at 0.3d and 0.45d.
- alone: the trouble comes in 0.25d–0.4d and strikes at 0.45d.
- end: the three lines at 0.1d, 0.2d (the big one scaling 0.8 → 1) and 0.35d over a dimmed stage.
- joins: a fade through black over `XFADE`.

Each prop is drawn arriving and, for troubles, striking (the figure's `hurt` pose: bent, arm over the head, blue-white);
for helps, protecting (the figure upright, warm, holding or beside it).

## Sheet and sizes

All of a scene but the rain is drawn on a 540 × 600 sheet (the mockup's y 90–690): heading at y 30 and 72; split
upper stage y 115–350 (ground 328), divider 351, lower y 354–600 (ground 574); one-stage scenes y 115–600 (ground 550).
The sheet is scaled into the frame above the subtitle zone: portrait 1080 × 1920 scale 2 at top 160, subtitle lines from
1440, contact pill at 1760; square scale 1.367 centred at top 20, subtitle from 900, pill at 1030; landscape scale 1.367
centred at top 20, subtitle from 900, pill at 1030. The rain covers the whole frame.

## Colours (`STORY_CLIP_COLORS`, keys `st*`)

ground `#05070b`; red cone `rgb(214,54,46)`; gold cone `rgb(240,176,40)`; white cone `rgb(235,235,240)`; gold words
`#ffd36b` → `#e79b16`; figure `#f4efe2`; wet `#96c4f5`; red pill `#e0574c` / words `#ffb4ab`; gold pill `#e5aa2e` /
words `#ffe2a3`; cloud `#2b3343` / edge `#5a6680`; rain `rgba(210,220,235,0.5)`; divider `#7d8696`; tick `#6fd39d`;
contact words `#e8d6a8`. Font: Kanit 500 and 800 (already in the Remotion image).

## Sound

No music. A soft rain bed under the rain scenes only, and per scene a loop for its trouble: `storm` rain-heavy, `hospital`
monitor beeps, `fire` crackle, `bills` paper flutter, `closed` wind, `cane` clock tick; cues: thunder when a storm
strikes, a chime when a help arrives. Both duck under the voice like the music does (`musicVolume`'s shape, bed 0.12,
loop 0.18). The files are synthesized with ffmpeg by a committed script into `remotion/sounds/st-*.mp3` (no licence).

## Model and money

As โมชันกราฟิก: written by `claude-sonnet-5`, then `gemini-3.7-flash`, then `gpt-5`, effort low. `paints()` is false for
every scene of a stage clip, so the price, the editor's count, the drawing and the refund all count no pictures.

## Not in this round

Devices and library parts in this look; คลิปเล่าเรื่อง in this look; more props (by votes later).

## Shipping

One `REMOTION_DRAWING` change; `remotion/prepare/prepare.test.ts` gains stage clips covering every kind, trouble and help
(portrait and landscape) so the ship script renders them. Push on the owner's word.
