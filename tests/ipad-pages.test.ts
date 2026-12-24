import { describe, expect, it } from "vitest";
import { quoteVideoFacts, quoteVideoScript, type VideoInput } from "@/lib/quote-video/script";
import { spokenFigures } from "@/lib/quote-video/classic-fill";
import { stickPlan } from "@/lib/quote-video/stick-plan";
import { LIBRARY } from "@/lib/quote-video/whiteboard-library";
import type { WbArt } from "@/lib/quote-video/whiteboard";
import { fit, ipadArts, penFigures, ipadPages, ipadPenTimes, timed } from "@/lib/quote-video/ipad";
import { inkOf, letterOrder, shownAlpha, tipAt } from "@/lib/quote-video/ipad-ink";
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
  it("writes figures whole: weeks named, one in so many together, a plan's own number left out", () => {
    const words = "PA Platinum 2 รับ 1 ล้านบาท หรือ 1 ล้านบาท ตรวจพบ 1 ใน 31 โรค สูงสุด 52 สัปดาห์".split(" ");
    const out = penFigures({ words } as never, spokenFigures(words)).map((f) => [(f as { before?: string }).before ?? "", f.value, f.unit].join(""));
    expect(out).toEqual(["1ล้านบาท", "1ล้านบาท", "1 ใน 31โรค", "52สัปดาห์"]);
    const choice = "เลือกระยะได้ 5, 10, 12 หรือ 15 ปี".split(" ");
    expect(penFigures({ words: choice } as never, spokenFigures(choice))).toMatchObject([{ k: 1, before: "5, 10, 12 หรือ ", value: 15, unit: "ปี", label: "เลือกระยะได้" }]);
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
