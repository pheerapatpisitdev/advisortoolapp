import type { QuoteVideoFacts } from "./script";
import { bahtOf, type StickPlan, type StickScene } from "./stick-plan";
import type { Stroke } from "./whiteboard-trace";
import { neutral, type WbArt, type WbStrokes } from "./whiteboard";
import { smoothLine } from "./ipad-ink";
import type { Band, Box, Draft, IpadInk, Kit, Note } from "./ipad";
import type { IpadLook } from "./ipad-look-names";

/**
 * The looks of เขียนบน iPad beside the note book (owner, 2026-12-24: he picked all of เขียนทับใบเสนอ, แบ่งสองฝั่ง,
 * แผนผังความคิด, เช็กลิสต์ from the sample stills, and เส้นเวลาชีวิต comes from the stills he sent after). Each lays out one scene of the same clip from the same notes
 * (ipad.tsx notesOf), so an amount stays with its own age or condition in every look; a scene a look has nothing of its
 * own to say with is written as the note book writes it.
 */

/** what is on the page before the pen comes: type and boxes, in page units */
export type Print =
  | { kind: "box"; x: number; y: number; w: number; h: number; r: number; fill: string; shadow?: true }
  | { kind: "type"; text: string; x: number; y: number; size: number; weight: 400 | 600; fill: string; align: "left" | "right" | "center" };
export interface LookPage { title: string; band: Band; print?: Print[] }

const NAVY = "#0b2558", SOFT = "#4b5565", GOLD = "#77703f", MARKER = "#ffe15a", PANEL = "#e7e3d5";
/** a cell of the quote the pen can mark: what it comes to, and where it stands */
interface Spot { baht: number; x: number; y: number; w: number; size: number; part: "lead" | "sum" | "mark" | "price" | "cover" | "age" }
const num = (s: string) => Number(/\d[\d,]*(?:\.\d+)?/.exec(s)?.[0].replace(/,/g, "") ?? NaN);
/** what is on the page before the pen comes, when the voice comes to a figure before it could be written */
const given = (d: Draft[]): Draft[] => d.map((m) => ({ ...m, lead: true as const }));
const plain = (s: string) => s.replace(/\u2060/g, "").trim();

/** the plan as a person says it: its name without the term, short enough for a bubble or a column's head */
export function planName(f: QuoteVideoFacts): string {
  if (f.product === "IHEALTHY") return `iHealthy ${f.planName ?? ""}`.trim();
  return plain(neutral(f.planLine)).split(/\s*[·|]\s*/)[0].replace(/\s*\(.*\)$/, "").trim();
}

export interface LookArgs { plan: StickPlan; facts: QuoteVideoFacts; arts: WbArt[]; strokes: WbStrokes; kit: Kit }

const whenOf = (sc: StickScene) => (n: Note) => { const s = sc.starts[n.k]; return Number.isFinite(s) ? sc.start + s - 0.1 : sc.start + 0.3; };
/** the notes of a scene after its opening question */
const notesIn = (sc: StickScene, kit: Kit) => { const k0 = Math.min(...sc.shots.filter((x) => !x.opening).map((x) => x.k0)); return kit.notesOf(sc).filter((x) => x.k >= k0); };

function picture({ facts, arts, strokes, kit }: LookArgs, shape: StickScene["shape"], room: Box, ink: IpadInk, key: string, not: Draft[] = []): Draft[] {
  // never the picture that stands on the other side already
  const taken = not.flatMap((m) => (m.kind === "art" ? [m.art.id] : [])), pick = kit.pickArt(taken.length ? arts.filter((x) => !taken.includes(x.id)) : arts, shape, facts, key), a = [pick.person, pick.prop].find((x) => x && strokes[x.id]);
  return a && room.w > 90 && room.h > 110 ? kit.placed(a, room, ink).map((m) => ({ ...m, prep: true as const })) : [];
}

// ------------------------------------------------------------------ เช็กลิสต์
function checkBand(a: LookArgs, sc: StickScene, notes: Note[], y0: number, key: string): Band {
  const { kit } = a, { LEFT, RIGHT, BOTTOM, PAIRS } = kit, when = whenOf(sc), n = notes.length, top = y0 + 6, H = BOTTOM - 14 - top;
  // a short list leaves the page's foot to a large picture; one of four has a small one beside it
  const artW = n === 4 ? 250 : 0, x = LEFT + 104, w = RIGHT - x - (artW ? artW + 16 : 0), free: Draft[] = [], said: Band["said"] = [];
  const row = (note: Note, i: number, z: number, y: number): { marks: Draft[]; box: Draft; h: number } => {
    const [ink, mark] = PAIRS[i % PAIRS.length], bx = LEFT + 6, by = y + 8 * z, bs = 66 * Math.min(1, z), marks: Draft[] = [];
    const lab = note.label ? kit.fit(note.label, 46 * z, w, n < 4 ? 3 : 2, false) : null, val = kit.fit(note.value, 72 * z, w, 1), vw = kit.widthOf(val.lines[0], val.size), left = w - vw - 24;
    const tl = note.tail ? kit.fit(note.tail, 40 * z, Math.max(80, left), 1, false) : null, beside = !!tl && tl.size >= 34;
    let base = y;
    for (const l of lab?.lines ?? []) { base += lab!.size * 1.14; marks.push(kit.text(l, x + kit.widthOf(l, lab!.size, false) / 2, base, lab!.size, "navy", false)); }
    base += val.size * (lab ? 1.14 : 0.9);
    marks.push(kit.text(val.lines[0], x + vw / 2, base, val.size, ink), kit.hi(x - 12, base - val.size * 0.78, vw + 24, val.size * 1.02, mark));
    let h = base - y + val.size * 0.3;
    if (tl) {
      const t = beside ? tl : kit.fit(note.tail, 38 * z, w, 1, false), tw = kit.widthOf(t.lines[0], t.size, false);
      marks.push(kit.text(t.lines[0], beside ? x + vw + 24 + tw / 2 : x + tw / 2, beside ? base : base + t.size * 1.45, t.size, "navy", false));
      if (!beside) h += t.size * 1.45;
    }
    marks.push(kit.line(smoothLine([[bx + bs * 0.18, by + bs * 0.46], [bx + bs * 0.45, by + bs * 0.8], [bx + bs * 1.05, by - bs * 0.12]]), "green", 11 * Math.min(1, z), 0.35));
    return { marks, box: { ...kit.line([[bx, by], [bx + bs, by - 2], [bx + bs + 1, by + bs], [bx - 1, by + bs + 1], [bx, by]], "navy", 6, 0.35), prep: true }, h };
  };
  let z = 1.24;
  const tall = () => notes.reduce((k, note, i) => k + row(note, i, z, 0).h, 0);
  while (z > 0.6 && tall() + 26 * n > (n < 3 ? H * 0.55 : n === 3 ? H * 0.66 : H)) z -= 0.04;
  const gap = Math.min(n < 4 ? 40 : 76, (H - tall()) / n);
  let y = top;
  notes.forEach((note, i) => { const r = row(note, i, z, y); free.push(r.box); said.push({ at: when(note), marks: r.marks }); y += r.h + gap; });
  if (artW) free.push(...picture(a, sc.shape, { x: RIGHT - artW, y: top + 10, w: artW, h: 430 }, "hiBlue", key));
  else if (BOTTOM - y > 250) free.push(...picture(a, sc.shape, { x: LEFT + 90, y: y + 6, w: RIGHT - LEFT - 180, h: BOTTOM - y - 16 }, "hiBlue", key));
  return { free, said };
}

// ------------------------------------------------------------------ แผนผังความคิด
const ring = (cx: number, cy: number, rx: number, ry: number, n = 41): Stroke => Array.from({ length: n }, (_, i) => { const t = ((-100 + (i * 372) / (n - 1)) * Math.PI) / 180; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
interface Branch { note: Note; when: number; sc: number }
function mindBand(a: LookArgs, sc: StickScene, notes: Branch[], y0: number, key: string): { free: Draft[]; said: (Band["said"][number] & { sc: number })[] } {
  const { kit } = a, { LEFT, RIGHT, BOTTOM, PAIRS, PW } = kit, n = notes.length, cx = PW / 2, gap = 26;
  // whose figures they are stands in the bubble, under the plan's name
  const wide = n < 5, name = kit.fit(planName(a.facts), wide ? 60 : 54, wide ? 330 : 236, 2), who = kit.fit(plain(a.facts.insuredWho), wide ? 40 : 38, wide ? 300 : 220, 1, false);
  const rx = Math.min(wide ? 210 : 164, Math.max(...name.lines.map((l) => kit.widthOf(l, name.size))) / 2 + (wide ? 52 : 40)), ry = 44 + name.lines.length * name.size * 0.62 + 20;
  const top = y0 + 8, H = BOTTOM - 8 - top, cy = n <= 2 ? top + ry + 24 : top + H * 0.5, cw = (RIGHT - LEFT - gap) / 2;
  const up: Box = { x: LEFT, y: top, w: cw, h: cy - ry - 74 - top }, low: Box = { x: LEFT, y: cy + ry + 74, w: cw, h: BOTTOM - 8 - (cy + ry + 74) }, sw = cx - rx - 44 - (LEFT - 22);
  const right = (b: Box): Box => ({ ...b, x: b.x + cw + gap }), side: Box = { x: LEFT - 22, y: cy - 124, w: sw, h: 248 }, sideR: Box = { ...side, x: cx + rx + 44 };
  // two branches hang under the bubble and leave the foot to a picture; three to six stand round it
  const short: Box = { ...low, h: Math.min(low.h, 400) };
  const rooms = n === 1 ? [{ ...short, x: LEFT + 120, w: RIGHT - LEFT - 240 }] : n === 2 ? [short, right(short)] : n === 3 ? [up, right(up), { ...low, x: LEFT + 120, w: RIGHT - LEFT - 240 }] : n === 4 ? [up, right(up), low, right(low)] : n === 5 ? [up, right(up), side, sideR, { ...low, x: LEFT + 120, w: RIGHT - LEFT - 240 }] : [up, right(up), side, sideR, low, right(low)];
  const free: Draft[] = given([
    kit.line(ring(cx, cy, rx, ry), "navy", 7, 0.8), kit.fill(ring(cx, cy, rx - 3, ry - 3), "hiYellow", 0.5),
    ...name.lines.map((l, i) => kit.text(l, cx, cy - 22 + name.size * (0.34 + (i - (name.lines.length - 1) / 2) * 1.18), name.size, "navy")),
    kit.text(who.lines[0], cx, cy - 22 + name.size * (0.34 + ((name.lines.length - 1) / 2) * 1.18) + who.size * 1.25, who.size, "navy", false),
  ]);
  const said = notes.slice(0, rooms.length).map(({ note, when, sc: from0 }, i) => {
    const r = rooms[i], [ink] = PAIRS[i % PAIRS.length], got = kit.noteColumn([note], r, PAIRS[i % PAIRS.length], () => when)[0];
    const ys = got.marks.flatMap((m) => (m.kind === "text" ? [m.y - m.size * 0.95, m.y + m.size * 0.3] : [])), mx = r.x + r.w / 2;
    // the branch runs from the bubble's edge to just short of its words
    const above = r.y + r.h / 2 < cy - ry, level = Math.abs(r.y + r.h / 2 - cy) < 20, left = mx < cx - 5, mid = Math.abs(mx - cx) < 6;
    const from: [number, number] = level ? [cx + (left ? -rx : rx) - (left ? 6 : -6), cy] : [cx + (mid ? 0 : left ? -rx * 0.55 : rx * 0.55), cy + (above ? -1 : 1) * ry * (mid ? 1.04 : 0.88)];
    const to: [number, number] = level ? [left ? r.x + r.w + 8 : r.x - 8, cy] : [mid ? cx : cx + (left ? -1 : 1) * Math.min(Math.abs(mx - cx), rx * 0.55 + 90), above ? Math.max(...ys) + 16 : Math.min(...ys) - 14];
    const bend: [number, number] = [(from[0] + to[0]) / 2 + (level || mid ? 0 : left ? 14 : -14), (from[1] + to[1]) / 2];
    return { at: got.at, marks: [...arrow(kit, [from, bend, to], ink), ...got.marks], sc: from0 };
  });
  const foot = low.y + short.h + 16;
  if (n <= 2 && BOTTOM - foot > 300) free.push(...picture(a, sc.shape, { x: LEFT + 90, y: foot, w: RIGHT - LEFT - 180, h: BOTTOM - foot - 8 }, "hiBlue", key));
  return { free, said };
}
/** one map grows through the clip: the scenes share a bubble while it has room for their branches, six at most */
export function mindPages(a: LookArgs): QuotePage[] {
  const { plan, kit } = a, run = plan.scenes.filter((s) => s.key !== "contact" && s.shots.some((x) => !x.opening)), wordsOf = (n: Note) => [n.label, n.value, n.tail].join(" ");
  const startOf = (sc: StickScene) => sc.start + (sc.shots.find((x) => !x.opening)?.at ?? 0), endOf = (sc: StickScene) => sc.start + sc.shots[sc.shots.length - 1].end;
  const own = run.map((sc) => notesIn(sc, kit).filter((n) => n.amount || !/คุณผู้(ชาย|หญิง)อายุ$/.test(n.label)));
  const groups: number[][] = [];
  let seen = new Set<string>();
  run.forEach((_, i) => {
    const fresh = own[i].filter((n) => !seen.has(wordsOf(n)));
    if (!groups.length || seen.size + fresh.length > 6) { groups.push([i]); seen = new Set(own[i].map(wordsOf)); } else { groups[groups.length - 1].push(i); fresh.forEach((n) => seen.add(wordsOf(n))); }
  });
  return groups.flatMap((g) => {
    const scenes = g.map((i) => run[i]), told = new Set<string>(), branches: Branch[] = g.flatMap((i, k) => own[i].filter((n) => !told.has(wordsOf(n)) && told.add(wordsOf(n))).map((note) => ({ note, when: whenOf(run[i])(note), sc: k })));
    if (!branches.length || branches.length > 6) return [];
    const key = `mind-${g[0]}`, title = kit.titleOf(neutral(scenes[0].kicker)), band = mindBand(a, scenes[0], branches, title.bottom + 26, key);
    return [{ key, from: startOf(scenes[0]), to: endOf(scenes[scenes.length - 1]), print: [], scenes: new Set(scenes),
      bands: scenes.map((sc, k) => ({ from: startOf(sc), band: { free: k ? [] : [...title.marks, ...band.free], said: band.said.filter((s) => s.sc === k) } })) }];
  });
}
function arrow(kit: Kit, pts: Stroke, ink: IpadInk): Draft[] {
  const p = smoothLine(pts), e = p[p.length - 1], q = p[Math.max(0, p.length - 5)], d = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1, u = [(e[0] - q[0]) / d, (e[1] - q[1]) / d], v = [-u[1], u[0]];
  return [kit.line(p, ink, 7, 0.3), kit.line([[e[0] - u[0] * 24 + v[0] * 14, e[1] - u[1] * 24 + v[1] * 14], [e[0], e[1]], [e[0] - u[0] * 24 - v[0] * 14, e[1] - u[1] * 24 - v[1] * 14]], ink, 7, 0.15)];
}

// ------------------------------------------------------------------ แบ่งสองฝั่ง
/** the day without the plan, said with no figure: a heading, then what falls to whom */
type Without = { title: string; first: [string, string]; rows: [string, string][] };
const LIFE: Without = { title: "ถ้าวันหนึ่งเราไม่อยู่", first: ["ถ้าเกิดอะไรขึ้น", "ครอบครัวรับไว้เอง"], rows: [["รายได้", "หายไปทันที"], ["หนี้บ้าน หนี้รถ", "ยังต้องผ่อนต่อ"], ["ครอบครัว", "ต้องเริ่มใหม่เอง"]] };
const ILL: Without = { title: "ถ้าวันหนึ่งป่วยหนัก", first: ["ถ้าเจอโรคร้าย", "ต้องเตรียมเงินเอง"], rows: [["ค่ารักษา", "ใช้เงินเก็บตัวเอง"], ["รายได้", "หยุด แต่บิลยังมา"], ["ครอบครัว", "ช่วยกันหาเงิน"]] };
const SAVE: Without = { title: "ถ้ายังไม่เริ่มเก็บ", first: ["ถึงวันที่ต้องใช้เงิน", "ต้องหาเองทั้งหมด"], rows: [["เงินเก็บ", "ถอนใช้ได้ทุกเมื่อ"], ["เป้าหมาย", "เลื่อนไปเรื่อยๆ"], ["ครอบครัว", "ไม่มีเงินก้อนรอ"]] };
export const WITHOUT: Record<QuoteVideoFacts["product"], Without> = {
  LIFEPROTECT: LIFE, LEGACY: LIFE, PLB: LIFE, EASYPROTECT: LIFE, LIFETREASURE: LIFE, CANCER: ILL, CI123: ILL, ISHIELD: ILL, GSAVING: SAVE, TWELVEPL: SAVE,
  PENSION: { title: "วันที่ไม่มีเงินเดือน", first: ["หลังเกษียณ", "ไม่มีเงินเข้าทุกเดือน"], rows: [["รายได้", "หยุดตอนเกษียณ"], ["ค่ากินอยู่", "ยังจ่ายทุกเดือน"], ["เงินเก็บ", "ใช้ไปลดไป"]] },
  IHEALTHY: { title: "ถ้าต้องนอนโรงพยาบาล", first: ["ถ้าต้องเข้าโรงพยาบาล", "ต้องเตรียมเงินเอง"], rows: [["ค่าห้อง", "ต้องเตรียมเอง"], ["ค่ายา ค่าหมอ", "ใช้เงินเก็บ"], ["เงินที่เก็บไว้", "ลดลงทุกครั้ง"]] },
  PA: { title: "ถ้าเกิดอุบัติเหตุ", first: ["ถ้าเกิดอุบัติเหตุ", "ต้องเตรียมเงินเอง"], rows: [["ค่ารักษา", "ต้องเตรียมเอง"], ["ช่วงหยุดงาน", "รายได้สะดุด"], ["ครอบครัว", "รับภาระแทน"]] },
  GROUP: { title: "ถ้าพนักงานป่วย", first: ["ถ้าพนักงานป่วย", "ต้องเตรียมเงินเอง"], rows: [["ค่ารักษา", "ต้องเตรียมเอง"], ["ลางาน", "กังวลเรื่องเงิน"], ["ทีมงาน", "ขาดขวัญกำลังใจ"]] },
} as Record<QuoteVideoFacts["product"], Without>;
const PAID = /^(สรุปแล้ว )?(ออม|จ่าย|รวมจ่าย|เบี้ย|แผนนี้ก็มีมูลค่าเงินสด ออม)/;

function sidesBand(a: LookArgs, sc: StickScene, notes: Note[], y0: number, key: string): Band | null {
  const { kit } = a, { LEFT, RIGHT, BOTTOM, PW } = kit, when = whenOf(sc), without = WITHOUT[a.facts.product], mid = PW / 2, gap = 34, w = mid - gap - LEFT;
  const L: Box = { x: LEFT - 14, y: y0, w: w + 14, h: BOTTOM - 8 - y0 }, R: Box = { x: mid + gap, y: y0, w: RIGHT + 14 - mid - gap, h: L.h };
  const paid = notes.filter((n) => PAID.test(n.label)), got = notes.filter((n) => !PAID.test(n.label)), money = sc.key !== "cover" && sc.key !== "lead" && sc.key !== "price" && paid.length > 0 && got.length > 0;
  // the premium against what it buys: the quote's own headline amount, with the line it is printed under
  const lead = a.facts.lead, buys = sc.key === "price" && lead.baht > 0 && !lead.unit && !/เบี้ย|เริ่ม|ออม|จ่าย/.test(lead.label);
  if (buys) return priceSides(a, sc, notes, y0, key);
  if (!money && (sc.key !== "cover" && sc.key !== "lead" || !without)) return null;
  const headL = kit.fit(money ? (paid.some((n) => /ออม/.test(n.label)) ? "เราออม" : "เราจ่าย") : "ไม่มีแผน", 64, L.w, 1), headR = kit.fit(money ? "เราได้" : "มีแผนนี้", 64, R.w, 1), hy = y0 + 66, hh = 90 + (headR.lines.length - 1) * headR.size * 1.2;
  const free: Draft[] = given([
    kit.line([[mid, y0 + 6], [mid + 2, (y0 + BOTTOM) / 2], [mid - 1, BOTTOM - 10]], "navy", 6, 0.5),
    kit.text(headL.lines[0], L.x + L.w / 2, hy, headL.size, money ? "blue" : "red"),
    ...headR.lines.map((l, i) => kit.text(l, R.x + R.w / 2, hy + i * headR.size * 1.2, headR.size, "green")),
  ]);
  const under = (b: Box): Box => ({ ...b, y: b.y + hh, h: b.h - hh });
  if (money && paid.length < 3 && got.length < 3) {
    const l = under(L), r = under(R);
    const saving = picture(a, "calendar", { ...l, h: 300 }, "hiBlue", `${key}-l`);
    free.push(...saving, ...picture(a, sc.shape, { ...r, h: 300 }, "hiGreen", `${key}-r`, saving));
    return { free, said: [...kit.noteColumn(paid, { ...l, y: l.y + 316, h: l.h - 316 }, ["blue", "hiBlue"], (f) => when(notes.find((n) => n.figure === f)!)), ...kit.noteColumn(got, { ...r, y: r.y + 316, h: r.h - 316 }, ["green", "hiGreen"], (f) => when(notes.find((n) => n.figure === f)!))].sort((p, q) => p.at - q.at) };
  }
  if (money) return { free, said: [...kit.noteColumn(paid.slice(0, 4), under(L), ["blue", "hiBlue"], (f) => when(notes.find((n) => n.figure === f)!)), ...kit.noteColumn(got.slice(0, 4), under(R), ["green", "hiGreen"], (f) => when(notes.find((n) => n.figure === f)!))] };
  const artH = notes.length > 3 ? 210 : notes.length > 2 ? 270 : 360, l0 = under(L), r0 = under(R);
  // the worry on one side, the plan's own picture on the other
  const rows = sc.key === "lead" ? [without.first] : without.rows, ly = l0.y + artH + 16, rh = (BOTTOM - 8 - ly) / rows.length;
  rows.forEach(([what, how], i) => {
    const one = kit.fit(what, 46, L.w, 1, false), two = kit.fit(how, 54, L.w, 1), y = ly + rh * (i + 0.5);
    free.push(...[kit.text(one.lines[0], L.x + L.w / 2, y - 14, one.size, "navy", false), kit.text(two.lines[0], L.x + L.w / 2, y + 52, two.size, "red")].map((m) => ({ ...m, prep: true as const })));
  });
  const worry = picture(a, sc.key === "lead" ? "rain" : "burden", { ...l0, h: artH }, "hiPink", `${key}-l`);
  free.push(...worry, ...picture(a, /^(burden|rain|think|scale)$/.test(sc.shape) ? "shield" : sc.shape, { ...r0, h: artH }, "hiGreen", `${key}-r`, worry));
  return { free, said: kit.noteColumn(notes.slice(0, 5), { ...r0, y: r0.y + artH + 10, h: r0.h - artH - 10 }, ["green", "hiGreen"], (f) => when(notes.find((n) => n.figure === f)!)) };
}

function priceSides(a: LookArgs, sc: StickScene, notes: Note[], y0: number, key: string): Band {
  const { kit, facts: f } = a, { LEFT, RIGHT, BOTTOM, PW } = kit, when = whenOf(sc), mid = PW / 2, gap = 34, top = y0 + 96, h = BOTTOM - 8 - top;
  const L: Box = { x: LEFT - 14, y: top, w: mid - gap - LEFT + 14, h }, R: Box = { x: mid + gap, y: top, w: RIGHT + 14 - mid - gap, h };
  const paid = notes.filter((n) => n.amount || !/คุ้มครอง|ดูแล/.test(n.label)).slice(0, 4), rest = notes.filter((n) => !paid.includes(n)).slice(0, 2), cx = R.x + R.w / 2, artH = rest.length ? 250 : 330;
  const lab = kit.fit(plain(f.lead.label), 48, R.w, 3, false), amt = kit.fit(f.lead.amount, 82, R.w, 1), unit = f.lead.unit ?? "บาท", note = f.lead.note ? kit.fit(plain(f.lead.note), 38, R.w, 3, false) : null;
  let y = R.y + artH + 58;
  const free: Draft[] = given([
    kit.line([[mid, y0 + 6], [mid + 2, (y0 + BOTTOM) / 2], [mid - 1, BOTTOM - 10]], "navy", 6, 0.5),
    kit.text(paid.some((n) => /ออม/.test(n.label)) ? "เราออม" : "เราจ่าย", L.x + L.w / 2, y0 + 66, 64, "blue"), kit.text("เราได้", cx, y0 + 66, 64, "green"),
  ]);
  for (const l of lab.lines) { free.push(kit.text(l, cx, y, lab.size, "navy", false)); y += lab.size * 1.16; }
  y += amt.size * 0.62; const w = kit.widthOf(amt.lines[0], amt.size);
  free.push(kit.text(amt.lines[0], cx, y, amt.size, "green"), kit.hi(cx - w / 2 - 12, y - amt.size * 0.78, w + 24, amt.size * 1.02, "hiGreen"));
  y += 56; free.push(kit.text(unit, cx, y, 44, "navy", false));
  if (note) for (const l of note.lines) { y += note.size * 1.25; free.push(kit.text(l, cx, y, note.size, "navy", false)); }
  free.push(...picture(a, sc.shape, { ...R, h: artH }, "hiGreen", key));
  const col = (ns: Note[], b: Box, pen: [IpadInk, IpadInk]) => (ns.length ? kit.noteColumn(ns, b, pen, (g) => when(notes.find((n) => n.figure === g)!)) : []);
  return { free, said: [...col(paid, L, ["blue", "hiBlue"]), ...col(rest, { ...R, y: y + 20, h: BOTTOM - 8 - y - 20 }, ["green", "hiGreen"])].sort((p, q) => p.at - q.at) };
}

// ------------------------------------------------------------------ เส้นเวลาชีวิต
/** where on the line of years a note belongs: an age, the middle of the years it covers, or nowhere */
function yearOf(n: Note, r: { from: number; to: number; legs: { from: number; to: number; tone: string }[] }, before: number | null): { at: number; age?: true; pay?: true } | null {
  const v = n.figure.value, inside = (x: number) => x >= r.from && x <= r.to, said = `${n.label} ${n.tail}`;
  if (!n.amount && /อายุ$/.test(n.label) && inside(v)) return { at: v, age: true };
  const span = /อายุ (\d+) ถึง (?:อายุ )?(\d+)/.exec(said), until = /ก่อน(?:อายุ)? ?(\d+)/.exec(said), at = /อายุ (\d+)/.exec(said);
  if (span && inside(+span[1])) return { at: (+span[1] + Math.min(r.to, +span[2])) / 2 };
  if (until && inside(+until[1])) return { at: (r.from + +until[1]) / 2 };
  if (at && inside(+at[1])) return { at: +at[1] };
  if (/^หลังจากนั้น/.test(n.label) && before !== null) return { at: (before + r.to) / 2 };
  const pay = r.legs.find((l) => l.tone === "pay");
  return pay && /^(หรือ|ออม|จ่าย|ตก|เบี้ย|ค่าใช้จ่าย|เท่าเดิม|สรุปแล้ว ออม)/.test(n.label) && !/คุ้มครอง|ได้/.test(n.label) ? { at: (pay.from + pay.to) / 2, pay: true } : null;
}
function lifeBand(a: LookArgs, sc: StickScene, notes: Note[], y0: number, key: string): Band | null {
  const { kit, plan } = a, { LEFT, RIGHT, BOTTOM, PAIRS } = kit, when = whenOf(sc), r = plan.road;
  if (!r || r.to - r.from < 5) return null;
  const x0 = LEFT + 36, x1 = RIGHT - 36, y = y0 + 128, X = (g: number) => x0 + ((g - r.from) / (r.to - r.from)) * (x1 - x0);
  let edge: number | null = null;
  const placed = notes.map((n) => { const p = yearOf(n, r, edge), e = /ก่อน(?:อายุ)? ?(\d+)/.exec(n.label); if (e) edge = +e[1]; return { n, p }; });
  const ages = placed.filter((q) => q.p?.age), hung = placed.filter((q) => q.p && !q.p.age).sort((p, q) => p.p!.at - q.p!.at), loose = placed.filter((q) => !q.p);
  if (hung.length > 4 || loose.length > 3) return null;
  // the ages on the line: those the voice names, then its own ends and turns where there is room
  const named: number[] = [];
  for (const g of [...ages.map((q) => q.p!.at), r.from, r.to, ...hung.flatMap((q) => { const m = /อายุ (\d+)/.exec(q.n.label); return m ? [+m[1]] : []; }), ...r.legs.flatMap((l) => [l.from, l.to])]) if (g >= r.from && g <= r.to && !named.some((q) => Math.abs(X(q) - X(g)) < 68)) named.push(g);
  const base: Draft[] = [kit.line([[x0, y], [x1, y + 2]], "navy", 8, 0.5)];
  r.legs.forEach((l, i) => {
    const [ink, mark] = l.tone === "pay" ? PAIRS[0] : PAIRS[2], w = X(l.to) - X(l.from);
    if (w < 24) return;
    base.push(kit.hi(X(l.from) + 5, y - 17, w - 10, 34, mark));
    const t = kit.fit(plain(l.word), 42, Math.max(w - 12, 330), 1), ww = kit.widthOf(t.lines[0], t.size);
    base.push(kit.text(t.lines[0], Math.max(LEFT + ww / 2, Math.min(RIGHT - ww / 2, (X(l.from) + X(l.to)) / 2)), y - 40 - (r.legs.length > 1 && i % 2 && w < ww ? 50 : 0), t.size, ink));
  });
  for (const g of named) base.push(kit.line([[X(g), y - 24], [X(g) + 1, y + 24]], "navy", 8, 0.12), kit.text(String(g), X(g), y + 78, 54, "navy"));
  const said: Band["said"] = [], small: number[] = [];
  for (const q of ages) {
    const g = q.p!.at, word = plain(q.n.label.replace(/อายุ$/, "")), marks: Draft[] = [kit.line(ring(X(g), y + 60, 52, 36), "red", 6, 0.5)], t = word ? kit.fit(word, 34, 250, 1, false) : null;
    if (t && !small.some((o) => Math.abs(o - X(g)) < 240)) { const w = kit.widthOf(t.lines[0], t.size, false); small.push(X(g)); marks.push(kit.text(t.lines[0], Math.max(LEFT + w / 2, Math.min(RIGHT - w / 2, X(g))), y + 134, t.size, "red", false)); }
    said.push({ at: when(q.n), marks });
  }
  const top = y + 150, rowH = !hung.length ? 0 : hung.length > 2 ? 470 : 430, cols = hung.length, cw = (RIGHT - LEFT) / Math.max(1, cols);
  hung.forEach((q, i) => {
    // under its own year where the room allows; what is paid over the same years shares one arrow
    const half = Math.min(cw, 460) / 2 - 10, cx = cols === 1 ? Math.max(LEFT + 260, Math.min(RIGHT - 260, X(q.p!.at))) : LEFT + cw * (i + 0.5), box: Box = { x: cols === 1 ? cx - 260 : cx - half, y: top + 40, w: cols === 1 ? 520 : half * 2, h: rowH - 40 };
    const got = kit.noteColumn([q.n], box, PAIRS[i % PAIRS.length], () => when(q.n))[0], ys = got.marks.flatMap((m) => (m.kind === "text" ? [m.y - m.size * 0.95] : [])), gx = X(q.p!.at), near = named.some((g) => Math.abs(X(g) - gx) < 60);
    const from: [number, number] = [gx, y + (near ? (small.some((o) => Math.abs(o - gx) < 130) ? 146 : 92) : 26)], to: [number, number] = [cx, Math.min(...ys) - 14];
    said.push({ at: got.at, marks: [...(to[1] - from[1] > 34 && !(q.p!.pay && hung.slice(0, i).some((o) => o.p!.pay)) ? arrow(kit, [from, [(from[0] + to[0]) / 2 + (cx - gx) * 0.12, (from[1] + to[1]) / 2], to], PAIRS[i % PAIRS.length][0]) : []), ...got.marks] });
  });
  let foot = top + rowH;
  if (loose.length) {
    const w = (RIGHT - LEFT) / loose.length, h = Math.min(330, BOTTOM - 8 - foot);
    if (h < 180) return null;
    loose.forEach((q, i) => said.push(...kit.noteColumn([q.n], { x: LEFT + w * i + 10, y: foot, w: w - 20, h }, PAIRS[(hung.length + i) % PAIRS.length], () => when(q.n))));
    foot += h;
  }
  const free = given(base);
  if (BOTTOM - foot > 250) free.push(...picture(a, sc.shape, { x: LEFT + 90, y: foot + 6, w: RIGHT - LEFT - 180, h: BOTTOM - foot - 16 }, "hiBlue", key));
  return { free, said: said.sort((p, q) => p.at - q.at) };
}

/** a scene in the look asked for; null where the note book's own page tells it better */
export function lookScene(look: IpadLook, a: LookArgs, sc: StickScene, key: string): LookPage | null {
  if (look === "quote" || look === "mind") return null;
  const notes = notesIn(sc, a.kit);
  if (!notes.length) return null;
  const without = WITHOUT[a.facts.product], title = look === "sides" && sc.key === "cover" && without ? without.title : neutral(sc.kicker);
  const y0 = a.kit.titleOf(title).bottom + 26;
  if (notes.length > 6) return null;
  const band = look === "check" ? checkBand(a, sc, notes, y0, key) : look === "life" ? lifeBand(a, sc, notes, y0, key) : sidesBand(a, sc, notes, y0, key);
  return band && { title, band };
}

// ------------------------------------------------------------------ เขียนทับใบเสนอ
/** the quote as the card draws it (the same facts, rows and colours), set for a page the pen writes on */
export function quoteSheet(f: QuoteVideoFacts, kit: Kit, to: number): { print: Print[]; spots: Spot[]; bottom: number } {
  const X = 40, Y = 92, W = kit.PW - 80, P = 42, x0 = X + P, x1 = X + W - P, cover = f.cover.slice(0, 6);
  for (let z = 1; ; z -= 0.04) {
    const print: Print[] = [], spots: Spot[] = [];
    const type = (text: string, x: number, y: number, size: number, weight: 400 | 600, fill: string, align: "left" | "right" | "center" = "left", most = x1 - x0) => {
      let s = size * z;
      while (kit.typeWidth(text, s, weight) > most && s > 20) s *= 0.95;
      const w = kit.typeWidth(text, s, weight); print.push({ kind: "type", text, x, y, size: s, weight, fill, align });
      return { x: align === "right" ? x - w : align === "center" ? x - w / 2 : x, w, size: s };
    };
    const mark = (at: { x: number; w: number; size: number }, y: number) => { print.splice(print.length - 1, 0, { kind: "box", x: at.x - 12, y: y - at.size * 0.86, w: at.w + 24, h: at.size * 1.2, r: 3, fill: MARKER }); };
    let y = Y + 60 * z;
    const who = type(f.insuredWho, x1, y, 42, 600, NAVY, "right", 330);
    type(plain(f.planLine), x0, y, 36, 600, GOLD, "left", who.x - x0 - 24);
    if (f.insuredLine) {
      y += 46 * z; const all = plain(f.insuredLine), at = type(all, x0, y, 32, 400, SOFT), sum = /^(.*?ทุน\s*)(\d[\d,]*)/.exec(all);
      if (sum) spots.push({ baht: num(sum[2]), x: x0 + kit.typeWidth(sum[1], at.size, 400), w: kit.typeWidth(sum[2], at.size, 400), size: at.size, y, part: "sum" });
    }
    y += 58 * z; type(plain(f.lead.label), x0, y, 34, 400, SOFT);
    y += 100 * z; const lead = type(f.lead.amount, x0, y, 108, 600, NAVY, "left", 700); spots.push({ ...lead, baht: f.lead.baht, y, part: "lead" });
    type(f.lead.unit ?? "บาท", lead.x + lead.w + 18, y, 36, 400, SOFT);
    if (f.lead.note) { y += 50 * z; type(plain(f.lead.note), x0, y, 32, 400, SOFT); }
    if (f.leadMark) { y += 54 * z; const m = type(plain(f.leadMark), x0, y, 34, 400, NAVY); mark(m, y); spots.push({ ...m, baht: num(f.leadMark), y, part: "mark" }); }
    y += 34 * z;
    const boxAt = print.length, by = y; y += 52 * z;
    type(plain(f.priceTitle), x0 + 24, y, 34, 400, NAVY);
    for (const r of f.prices.slice(0, 4)) {
      y += (r.main ? 68 : 54) * z;
      type(plain(r.label), x0 + 24, y, r.main ? 38 : 34, r.main ? 600 : 400, NAVY, "left", 380);
      const am = type(`${r.amount} บาท`, x1 - 24, y, r.main ? 52 : 36, r.main ? 600 : 400, NAVY, "right", 440); spots.push({ ...am, baht: num(r.amount), y, part: "price" });
    }
    y += 34 * z; print.splice(boxAt, 0, { kind: "box", x: x0 - 6, y: by, w: x1 - x0 + 12, h: y - by, r: 18, fill: PANEL });
    y += 58 * z; type(plain(f.coverTitle), x0, y, 34, 400, SOFT);
    for (const r of cover) {
      y += 60 * z;
      const amount = /^\d[\d,.]*$/.test(r.amount.trim()) ? `${r.amount} บาท` : plain(r.amount), am = type(amount, x1, y, 40, 600, "#14181f", "right", 420);
      type(plain(r.label), x0, y, 34, 400, r.mark ? NAVY : SOFT, "left", am.x - x0 - 20); spots.push({ ...am, baht: num(r.amount), y, part: "cover" });
    }
    y += 50 * z; type("ข้อมูลเพื่อการศึกษาเท่านั้น ไม่ได้เป็นส่วนหนึ่งของกรมธรรม์", x0, y, 25, 400, "#7a828f");
    y += 34 * z;
    if (y <= to || z < 0.62) return { print: [{ kind: "box", x: X, y: Y, w: W, h: y - Y, r: 6, fill: "#ffffff", shadow: true }, ...print], spots: spots.filter((s) => Number.isFinite(s.baht)), bottom: y };
  }
}

/** the plan's value table, the years the voice speaks of among its rows */
function valueSheet(f: QuoteVideoFacts, kit: Kit, ages: number[], to: number): { print: Print[]; spots: Spot[]; bottom: number } | null {
  const rows = f.rows ?? [];
  if (rows.length < 4) return null;
  const last = f.lastPayAge ?? rows[0].age, keep = new Set([rows[0].age, ...ages, last]);
  for (const step of [10, 5]) for (const r of rows) if (keep.size < 9 && r.age % step === 0 && r.age <= Math.max(last, ...ages) + 6) keep.add(r.age);
  const shown = rows.filter((r) => keep.has(r.age)).slice(0, 10), X = 40, Y = 92, W = kit.PW - 80, P = 42, x0 = X + P, x1 = X + W - P, print: Print[] = [], spots: Spot[] = [];
  const cols = [x0 + 110, x0 + 390, x0 + 640, x1 - 8], heads = ["อายุ", "ออมสะสม", "ขอคืนได้", "คุ้มครอง"], rowH = Math.min(88, (to - Y - 230) / shown.length);
  const put = (text0: string | null | undefined, x: number, y: number, size: number, weight: 400 | 600, fill: string) => { const text = text0 ?? ""; print.push({ kind: "type", text, x, y, size, weight, fill, align: "right" }); const w = kit.typeWidth(text, size, weight); return { x: x - w, w, size }; };
  let y = Y + 62;
  print.push({ kind: "type", text: plain(f.planLine), x: x0, y, size: 36, weight: 600, fill: GOLD, align: "left" }, { kind: "type", text: f.insuredWho, x: x1, y, size: 40, weight: 600, fill: NAVY, align: "right" });
  y += 74; print.push({ kind: "box", x: x0 - 6, y: y - 48, w: x1 - x0 + 12, h: 68, r: 10, fill: PANEL });
  heads.forEach((h, i) => put(h, cols[i], y, 34, 600, NAVY));
  shown.forEach((r, i) => {
    y += rowH;
    if (i % 2) print.push({ kind: "box", x: x0 - 6, y: y - rowH * 0.66, w: x1 - x0 + 12, h: rowH, r: 4, fill: "#f5f3ec" });
    const a = put(String(r.age), cols[0], y, 38, 600, NAVY); spots.push({ ...a, baht: r.age, y, part: "age" });
    put(r.paid ?? f.totalPaid, cols[1], y, 36, 400, SOFT);
    const c = put(r.cash, cols[2], y, 38, 600, "#14181f"); spots.push({ ...c, baht: num(r.cash ?? ""), y, part: "cover" });
    put(r.cover, cols[3], y, 36, 400, SOFT);
  });
  y += rowH * 0.5 + 26; print.push({ kind: "type", text: "หน่วยเป็นบาท ข้อมูลเพื่อการศึกษาเท่านั้น ไม่ได้เป็นส่วนหนึ่งของกรมธรรม์", x: x0, y, size: 25, weight: 400, fill: "#7a828f", align: "left" });
  y += 34;
  return { print: [{ kind: "box", x: X, y: Y, w: W, h: y - Y, r: 6, fill: "#ffffff", shadow: true }, ...print], spots, bottom: y };
}

/** a cell marked the way its part of the quote is spoken of: ringed, underlined twice, or underlined with a tick */
function marked(kit: Kit, s: Spot): Draft[] {
  const under = (dy: number, ink: IpadInk): Draft => kit.line(smoothLine([[s.x - 6, s.y + dy], [s.x + s.w / 2, s.y + dy - 5], [s.x + s.w + 8, s.y + dy + 1]]), ink, 6, 0.3);
  if (s.part === "price" || s.part === "mark") return [under(14, "blue"), under(24, "blue")];
  if (s.part === "sum") return [under(12, "blue")];
  if (s.part === "cover") return [under(13, "green"), kit.line(smoothLine([[s.x - 50, s.y - s.size * 0.34], [s.x - 36, s.y - s.size * 0.06], [s.x - 12, s.y - s.size * 0.74]]), "green", 8, 0.25)];
  return [kit.line(ring(s.x + s.w / 2, s.y - s.size * 0.36, s.w / 2 + 24, s.size * (s.part === "age" ? 0.62 : 0.52)), "red", 7, 0.7)];
}

export interface QuotePage { key: string; from: number; to: number; print: Print[]; bands: { band: Band; from: number }[]; scenes: Set<StickScene> }
/** the pages that hold the quote: the scenes that speak of it share one, and the value table's scene has its own */
export function quotePages(a: LookArgs): QuotePage[] {
  const { plan, facts, kit } = a, { LEFT, RIGHT, BOTTOM, PAIRS, PW } = kit, out: QuotePage[] = [];
  const startOf = (sc: StickScene) => sc.start + (sc.shots.find((x) => !x.opening)?.at ?? 0), endOf = (sc: StickScene) => sc.start + sc.shots[sc.shots.length - 1].end;
  const page = (key: string, scenes: StickScene[], sheet: { print: Print[]; spots: Spot[]; bottom: number }, slots: number): QuotePage | null => {
    const used = new Set<Spot>(), all: { at: number; note: Note; sc: number }[] = [], bands = scenes.map((sc) => ({ band: { free: [], said: [] } as Band, from: startOf(sc) }));
    scenes.forEach((sc, i) => {
      const when = whenOf(sc);
      // an amount is marked where that scene's part of the quote prints it, never on a line that means something else
      const order: Spot["part"][] = sc.key === "price" ? ["price", "mark", "sum"] : sc.key === "lead" ? ["sum", "lead", "mark", "price"] : ["cover", "sum"];
      for (const note of notesIn(sc, kit)) {
        const v = note.amount ? bahtOf(note.figure) : note.figure.value, fits = sheet.spots.filter((s) => !used.has(s) && (note.amount ? s.part !== "age" : s.part === "age" && /อายุ$/.test(note.label)) && s.baht === v);
        const insured = /ทุน/.test(note.label);
        const own = fits.some((s) => s.part === "sum"), spot = note.amount ? order.map((o) => fits.find((s) => s.part === o && (o !== "sum" || insured) && (o !== "lead" || !insured || !own))).find(Boolean) : fits[0];
        if (spot) { used.add(spot); bands[i].band.said.push({ at: when(note), marks: marked(kit, spot) }); }
        // the table's cell is told again in full under it: an amount stands with its own age
        if (!spot || (key.startsWith("value") && note.amount)) all.push({ at: when(note) + (spot ? 0.01 : 0), note, sc: i });
      }
    });
    // what the quote does not print is written under it, amounts before the rest; more of them than there is room for is another page's
    const wordsOf = (n: Note) => [n.label, n.value, n.tail].filter(Boolean).join(" "), lines = all.filter((l, i) => all.findIndex((x) => wordsOf(x.note) === wordsOf(l.note)) === i), amounts = lines.filter((l) => l.note.amount);
    if (amounts.length > slots) return null;
    const rest = lines.filter((l) => !l.note.amount && !/คุณผู้(ชาย|หญิง)อายุ$/.test(l.note.label)), kept = [...amounts, ...rest.slice(0, slots - amounts.length)].sort((p, q) => p.at - q.at);
    // a line too long to read at a phone's size is written as two
    const top = sheet.bottom + 14, room = BOTTOM - 4 - top;
    const setIn = (w: number) => {
      const set = kept.map((l) => { const one = kit.fit(wordsOf(l.note), 58, w, 1); return one.size >= 43 ? [one] : [kit.fit(l.note.label, 50, w, 2, false), kit.fit([l.note.value, l.note.tail].filter(Boolean).join(" "), 62, w, 1)]; });
      const rows = set.map((x) => (x.length > 1 ? 0.9 + 0.72 * x[0].lines.length : 1)), n = rows.reduce((k, x) => k + x, 0);
      return { set, rows, h: Math.min(100, room / Math.max(1, n)), n };
    };
    // the pen has time between two figures: a picture stands beside the lines where both have room
    const beside = setIn(RIGHT - LEFT - 330), pic = room > 230 && beside.h >= 74 ? picture(a, scenes[0].shape, { x: LEFT, y: top + 8, w: 300, h: room - 14 }, "hiBlue", key) : [];
    const { set, rows, h, n } = pic.length ? beside : setIn(RIGHT - LEFT), mid = pic.length ? (LEFT + 330 + RIGHT) / 2 : PW / 2, z = Math.min(1, h / 84);
    bands[0].band.free.push(...pic);
    let y = top + (room - h * n) / 2;
    kept.forEach((l, i) => {
      const [ink, mark] = PAIRS[i % PAIRS.length], two = set[i].length > 1, marks: Draft[] = [], tall = h * rows[i];
      set[i].forEach((t, j) => {
        const size = t.size * z, big = !two || j === 1, base = y + (two ? (j ? tall - h * 0.26 : h * 0.6) : h * 0.7), w = kit.widthOf(t.lines[0], size, big);
        marks.push(...t.lines.map((s, k) => kit.text(s, mid, base + k * h * 0.66, size, big ? ink : "navy", big)), ...(big && i === 0 ? [kit.hi(mid - w / 2 - 12, base - size * 0.78, w + 24, size * 1.02, mark)] : []));
      });
      bands[l.sc].band.said.push({ at: l.at, marks }); y += tall;
    });
    for (const b of bands) b.band.said.sort((p, q) => p.at - q.at);
    return { key, from: startOf(scenes[0]), to: endOf(scenes[scenes.length - 1]), print: sheet.print, bands, scenes: new Set(scenes) };
  };
  const first = plan.scenes.findIndex((s) => s.key !== "contact"), run = plan.scenes.slice(first, plan.scenes.findIndex((s) => s.key === "contact") >>> 0), sheet = quoteSheet(facts, kit, 1170);
  // as many of the first scenes as the margin has room for, from the opening on
  for (let n = Math.min(3, run.length); n >= 1 && !out.length; n--) { const p = page("quote", run.slice(0, n), sheet, 3); if (p) out.push(p); }
  for (const sc of run) {
    if (out.some((p) => p.scenes.has(sc))) continue;
    const back = notesIn(sc, kit).filter((n) => n.amount && /(ขอคืนได้|มูลค่าเงินสด)$/.test(n.label));
    if (!back.length) continue;
    const ages = notesIn(sc, kit).flatMap((n) => [...`${n.label} ${n.amount ? "" : n.value}`.matchAll(/อายุ (\d+)/g)].map((m) => Number(m[1]))), t = valueSheet(facts, kit, ages, 1110), p = t && page(`value-${out.length}`, [sc], t, 2);
    if (p) out.push(p);
  }
  return out;
}
