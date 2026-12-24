import { describe, expect, it } from "vitest";
import { quoteVideoFacts, quoteVideoScript, type VideoInput } from "@/lib/quote-video/script";
import { stickPlan } from "@/lib/quote-video/stick-plan";
import { LIBRARY } from "@/lib/quote-video/whiteboard-library";
import type { WbArt } from "@/lib/quote-video/whiteboard";
import { fit, ipadArts, notesOf, ipadPages, ipadPenTimes, timed } from "@/lib/quote-video/ipad";
import { inkOf, letterOrder, shownAlpha, tipAt } from "@/lib/quote-video/ipad-ink";
import { IPAD_LOOKS, looksFor } from "@/lib/quote-video/ipad-look-names";
import { checked } from "@/lib/quote-video/check-input";
import type { Stroke } from "@/lib/quote-video/whiteboard-trace";

const TODAY = new Date("2026-12-24T12:00:00+07:00");
const CONTACT = { name: "ภีรพัฒน์ ตัวอย่าง", phone: "081-234-5678", line: "@unitclub" };
const ARTS: WbArt[] = LIBRARY.map((a) => ({ id: a.id, kind: a.kind, fits: a.fits, plans: a.plans ?? [], w: 600, h: 900, url: `x/${a.id}.png`, strokesUrl: `x/${a.id}.json` }));
const STROKES = Object.fromEntries(ARTS.map((a) => [a.id, [[[0, 0], [100, 100], [300, 50]] as Stroke]]));

/** a clip's scenes laid end to end, each word said at an even pace */
function planOf(input: VideoInput) {
  const f = quoteVideoFacts(input, TODAY)!;
  let t = 0;
  const scenes = quoteVideoScript(f, "", "F", "full", {}).map((s) => { const dur = Math.max(4, s.voice.length * 0.075), sc = { key: s.key, voice: s.voice, start: t, dur }; t += dur; return sc; });
  const starts = scenes.map((sc) => sc.voice.split(" ").filter(Boolean).map((_, k, all) => 0.3 + (k / all.length) * (sc.dur - 0.8)));
  return { f, plan: stickPlan(f, scenes, starts, 0) };
}

const PLANS = [
  { product: "PENSION", age: 35, sex: "M", annuityAge: 60, pay: "untilAnnuity", sumAssured: 1_000_000 },
  { product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000 },
  { product: "ISHIELD", variant: "WLCI10", age: 35, sex: "F", sumAssured: 1_000_000 },
  { product: "IHEALTHY", age: 35, sex: "M", plan: "GOLD", compare: [] },
  { product: "GSAVING", age: 35, sex: "M", premium: 50_000, rate: 3 },
  { product: "PA", plan: "PAP02", cls: 1 },
] as unknown as VideoInput[];

describe("เขียนบน iPad", () => {
  for (const input of PLANS) {
    it(`writes ${input.product} page by page, one thing at a time, inside each page's time`, () => {
      const { f, plan } = planOf(input);
      const pages = ipadPages(plan, f, CONTACT, ARTS, STROKES);
      expect(pages.length).toBeGreaterThanOrEqual(plan.scenes.length);
      for (const p of pages) {
        expect(p.marks.length).toBeGreaterThan(0);
        p.marks.forEach((m, i) => {
          expect(m.at).toBeGreaterThanOrEqual(p.start - 1e-6);
          expect(m.at + m.dur).toBeLessThanOrEqual(p.end + 1e-6);
          // one pen: nothing starts before the last is done
          if (i && !p.marks[i - 1].ready) expect(m.at).toBeGreaterThanOrEqual(p.marks[i - 1].at + p.marks[i - 1].dur - 1e-6);
          // and nothing under the bar or the tray, or off the page's sides
          if (m.kind === "text") { expect(m.y - m.size).toBeGreaterThan(60); expect(m.y).toBeLessThan(1412); expect(m.x).toBeGreaterThan(30); expect(m.x).toBeLessThan(1030); }
        });
      }
      const runs = ipadPenTimes(pages);
      runs.forEach(([a, b], i) => { expect(b).toBeGreaterThan(a); if (i) expect(a).toBeGreaterThanOrEqual(runs[i - 1][1]); });
    });
  }
  it("writes only figures the voice says or the quote's own table holds", () => {
    const { f, plan } = planOf(PLANS[1]);
    const known = [...plan.scenes.map((s) => s.words.join(" ")), ...(plan.table?.cover.flatMap((r) => [r.label, r.amount]) ?? []), ...(plan.table?.rows?.flatMap((r) => [String(r.age), r.cash]) ?? []), f.planLine, f.priceTitle, f.coverTitle, CONTACT.phone, ...(plan.road ? [plan.road.from, plan.road.to, ...plan.road.legs.flatMap((l) => [l.from, l.to, l.word])].map(String) : [])].join(" ").replace(/\u2060/g, "");
    for (const p of ipadPages(plan, f, CONTACT, ARTS, STROKES)) for (const m of p.marks) if (m.kind === "text") for (const n of m.text.match(/\d[\d,.]*\d|\d/g) ?? []) expect(known, `${n} in "${m.text}"`).toContain(n);
  });
  const said = (voice: string) => notesOf({ words: voice.split(" ").filter(Boolean), hookWords: 0 }).map((x) => [x.label, x.value, x.tail].filter(Boolean).join(" | "));
  it("keeps an amount with the age it starts at", () => {
    expect(said("ยิ่งอายุมาก ยิ่งได้มากขึ้นค่ะ อายุ 76 เพิ่มเป็นปีละ 200,000 บาท อายุ 81 ปีละ 250,000 บาท และตั้งแต่ 86 ได้ปีละ 300,000 บาทค่ะ")).toEqual(["อายุ 76 เพิ่มเป็นปีละ | 200,000 บาท", "อายุ 81 ปีละ | 250,000 บาท", "ตั้งแต่อายุ 86 ได้ปีละ | 300,000 บาท"]);
    expect(said("ที่ชอบที่สุดคือ บำนาญ 15 ปีแรกรับประกันจ่าย ถ้าเป็นอะไรไปก่อน ครอบครัวยังได้ส่วนที่เหลือ รวมรับบำนาญถึงอายุ 95 ประมาณ 7.7 ล้านบาทค่ะ")).toEqual(["บำนาญ | 15 ปีแรก | รับประกันจ่าย", "รวมรับบำนาญถึงอายุ 95 ประมาณ | 7.7 ล้านบาท"]);
    expect(said("เริ่มที่ 2,500 บาท เพิ่มขึ้นจนได้ปีละ 10,000 บาท ตั้งแต่ปีที่ 17 พอครบอายุ 85 รับก้อนใหญ่อีก 1,160,000 บาทค่ะ")).toEqual(["เริ่มที่ | 2,500 บาท", "เพิ่มขึ้นจนได้ปีละ | 10,000 บาท | ตั้งแต่ปีที่ 17", "พอครบอายุ 85 รับก้อนใหญ่อีก | 1,160,000 บาท"]);
  });
  it("keeps an amount with the stage or the case it is paid for", () => {
    expect(said("เจอระยะเริ่มต้น 20 โรค รับก่อนเลยโรคละ 250,000 เป็นคนละโรคก็เคลมได้อีก ถ้าถึงระยะรุนแรง 50 โรค รับรวมสูงสุด 1 ล้าน อยู่ครบอายุ 85 ก็รับคืน 1 ล้านค่ะ")).toEqual(["เจอระยะเริ่มต้น 20 โรค รับก่อนเลยโรคละ | 250,000", "ถ้าถึงระยะรุนแรง 50 โรค รับรวมสูงสุด | 1 ล้าน", "อยู่ครบอายุ 85 ก็รับคืน | 1 ล้าน"]);
    expect(said("ถ้าตรวจพบโรคร้ายแรง 1 ใน 31 โรค รับเงินก้อนไว้รักษาตัวเอง 850,000 บาทค่ะ")).toEqual(["ถ้าตรวจพบโรคร้ายแรง 1 ใน 31 โรค รับเงินก้อนไว้รักษาตัวเอง | 850,000 บาท"]);
    expect(said("และระยะลุกลามรับเต็มทุน 500,000 บาท หักส่วนที่รับไปแล้วค่ะ")).toEqual(["ระยะลุกลามรับเต็มทุน | 500,000 บาท | หักส่วนที่รับไปแล้ว"]);
  });
  it("writes a choice, a term and what is not promised as they are said", () => {
    expect(said("เลือกระยะได้ 5, 10, 12 หรือ 15 ปี อย่างแผนนี้ 12 ปี รวมจ่ายทั้งหมด 65,640 บาทค่ะ")).toEqual(["เลือกระยะได้ | 5, 10, 12 หรือ 15 ปี", "อย่างแผนนี้ | 12 ปี", "รวมจ่ายทั้งหมด | 65,640 บาท"]);
    expect(said("เลือกจ่าย 6 ปี 12 ปี หรือ 18 ปีก็ได้ค่ะ")).toEqual(["เลือกจ่าย | 6, 12 หรือ 18 ปี"]);
    expect(said("รับสัปดาห์ละ 2,000 บาท สูงสุด 52 สัปดาห์ค่ะ")).toEqual(["รับสัปดาห์ละ | 2,000 บาท", "สูงสุด | 52 สัปดาห์"]);
    expect(said("ถ้าดัชนีโตเฉลี่ยปีละ 3% รับโบนัสสิ้นปีที่ 10 ประมาณ 37,143 บาท ส่วนโบนัสนี้ไม่การันตีนะคะ")).toEqual(["ถ้าดัชนีโตเฉลี่ยปีละ 3% รับโบนัสสิ้นปีที่ 10 ประมาณ | 37,143 บาท | ไม่การันตี"]);
  });
  const onPage = (t: string) => (t.match(/\d[\d,]*(?:\.\d+)?(?: ?ล้าน)?/g) ?? []).map((x) => parseFloat(x.replace(/,/g, "")) * (/ล้าน/.test(x) ? 1e6 : 1));
  for (const look of [undefined, ...IPAD_LOOKS.map((l) => l.id)]) for (const input of PLANS) it(`shows every amount the voice says, in time and on the page: ${look ?? "note book"}, ${input.product}`, () => {
    const { f, plan } = planOf(input), pages = ipadPages(plan, f, CONTACT, ARTS, STROKES, look);
    for (const sc of plan.scenes) {
      const end = sc.start + sc.shots[sc.shots.length - 1].end, seen = pages.filter((p) => p.start < end - 0.01 && p.end > sc.start + 0.01).flatMap((p) => [...p.marks.flatMap((m) => (m.kind === "text" ? onPage(m.text) : [])), ...(p.print ?? []).flatMap((q) => (q.kind === "type" ? onPage(q.text) : []))]);
      for (const n of notesOf(sc)) if (n.amount) for (const v of onPage(n.value)) expect(seen, `${n.label} ${n.value}`).toContain(v);
    }
    for (const p of pages) for (const [i, m] of p.marks.entries()) {
      expect(m.at + m.dur).toBeLessThanOrEqual(p.end + 1e-6);
      if (i && !p.marks[i - 1].ready) expect(m.at).toBeGreaterThanOrEqual(p.marks[i - 1].at + p.marks[i - 1].dur - 1e-6);
      if (m.kind === "text") { expect(m.y - m.size).toBeGreaterThan(60); expect(m.y).toBeLessThan(1424); expect(m.x).toBeGreaterThan(30); expect(m.x).toBeLessThan(1030); }
    }
  });
  it("marks an amount on the quote where the quote prints it, and the sum insured where the sum is", () => {
    const { f, plan } = planOf(PLANS[1]), page = ipadPages(plan, f, CONTACT, ARTS, STROKES, "quote")[0];
    expect(page.print?.some((p) => p.kind === "type" && p.text === f.lead.amount)).toBe(true);
    // "ทำทุน 1 ล้าน" underlines the sum in the head, not the 1,000,000 a family gets after 60
    const sum = page.print!.find((p) => p.kind === "type" && /^ทุน/.test(p.text))!, first = page.marks.find((m) => m.kind === "line")!;
    expect(first.kind === "line" && Math.abs(first.pts[0][1] - sum.y) < 30).toBe(true);
  });
  it("keeps the page asked for only where the plan can be told in it", () => {
    const ask = (x: object) => checked({ ...PLANS[1], style: "classic", size: "portrait", length: "full", ...x } as VideoInput) as VideoInput;
    expect(ask({ art: "ipad", pad: "life", padDark: true })).toMatchObject({ art: "ipad", pad: "life", padDark: true });
    expect(ask({ art: "ipad", pad: "quote", padDark: true })).not.toHaveProperty("padDark");
    expect(ask({ art: "ipad", pad: "x" })).not.toHaveProperty("pad");
    expect(ask({ art: "whiteboard", pad: "life" })).not.toHaveProperty("pad");
    expect(looksFor("PA").some((l) => l.id === "life")).toBe(false);
  });
  it("tells a woman's clip with no lone man, and never one picture on both sides", () => {
    const lone = ["think", "savings", "calendar", "ci-bill", "rain", "burden", "shield", "hospital", "walk", "phone"];
    for (const look of [undefined, ...IPAD_LOOKS.map((l) => l.id)]) {
      const { f, plan } = planOf(PLANS[2]), pages = ipadPages(plan, f, CONTACT, ARTS, STROKES, look);
      const ids = pages.map((p) => p.marks.flatMap((m) => (m.kind === "art" ? [m.art.id] : [])));
      expect(ids.flat().length).toBeGreaterThan(0);
      for (const id of ids.flat()) expect(lone, look).not.toContain(id);
      if (look === "sides") for (const on of ids) expect(new Set(on).size).toBe(on.length);
    }
    const { f, plan } = planOf(PLANS[1]);
    expect(ipadArts(plan, f, ARTS).some((a) => lone.includes(a.id))).toBe(true);
  });
  it("grows one mind map through the scenes, the amounts of a whole plan round its name", () => {
    const { f, plan } = planOf(PLANS[3]), pages = ipadPages(plan, f, CONTACT, ARTS, STROKES, "mind"), maps = pages.filter((p) => p.key.startsWith("mind"));
    expect(maps.length).toBeLessThan(plan.scenes.length - 1);
    expect(maps[0].marks.filter((m) => m.kind === "text" && /บาท|ล้าน/.test(m.text)).length).toBeGreaterThanOrEqual(5);
    expect(maps[0].marks.some((m) => m.kind === "text" && m.text.includes("35"))).toBe(true);
  });
  it("fetches only the pictures a clip draws", () => {
    const { f, plan } = planOf(PLANS[0]);
    const used = ipadArts(plan, f, ARTS);
    expect(used.length).toBeGreaterThan(0);
    expect(used.length).toBeLessThan(ARTS.length);
  });
  it("leaves no line ending on a plan's dot or an open bracket", () => {
    expect(fit("iShield · iShield 10 (ชำระเบี้ย 10 ปี)", 80, 700, 2).lines.every((l) => !/[·(]$/.test(l))).toBe(true);
  });
  it("leaves out what only decorates before it hurries the rest", () => {
    const text = (t: string, spare?: true) => ({ kind: "text", text: t, x: 0, y: 0, size: 40, ink: "navy", bold: true, dur: 1, ...(spare ? { spare } : {}) }) as never;
    const out = timed([{ from: 0, free: [text("a"), text("ลาย", true), text("b")], said: [] }], 0, 1.3);
    expect(out.map((m) => (m.kind === "text" ? m.text : ""))).toEqual(["a", "b"]);
  });
});

describe("the ink", () => {
  const w = 40, h = 10, alpha = new Uint8ClampedArray(w * h).fill(200);
  const ink = inkOf([[[0, 5], [39, 5]]], alpha, w, h, 100, 50);
  it("comes out from under the pen, left to right", () => {
    const out = new Uint8ClampedArray(w * h);
    shownAlpha(ink, 0.5, out, 0, 1);
    expect(out[5 * w + 4]).toBe(200);
    expect(out[5 * w + 36]).toBe(0);
    shownAlpha(ink, 1, out, 0, 1);
    expect(out.every((v) => v === 200)).toBe(true);
    shownAlpha(ink, 0, out, 0, 1);
    expect(out.every((v) => v === 0)).toBe(true);
  });
  it("has the pen where the ink ends", () => {
    expect(tipAt(ink, 0)).toEqual([100, 55]);
    const [x, y] = tipAt(ink, 1);
    expect(x).toBeCloseTo(139, 0);
    expect(y).toBeCloseTo(55, 0);
  });
  it("writes a Thai letter's body first, then the vowel over it, then the tone mark", () => {
    const body: Stroke = [[0, 60], [20, 100]], vowel: Stroke = [[2, 40], [20, 40]], tone: Stroke = [[10, 20], [12, 28]], under: Stroke = [[8, 108], [14, 116]];
    expect(letterOrder([tone, vowel, under, body], 100, 70)).toEqual([body, under, vowel, tone]);
  });
});
