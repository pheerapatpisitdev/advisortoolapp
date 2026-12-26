import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cardArt, homesArt, sceneArt, type SceneArt } from "@/lib/recruit/art";
import { applyPatch, tickedDeck, type Deck } from "@/lib/recruit/deck";
import { goalTable } from "@/lib/recruit/goals";
import { casesForGoal, DEFAULT_INPUT, monthIncome } from "@/lib/recruit/income";
import { SAMPLE_FIGURES } from "@/lib/recruit/sample";
import * as T from "@/lib/recruit/ticks";
import { detectIncome } from "./words";

const NAT: T.Brief = { nick: "นัท", a: { job: ["salary"], pay: ["b"], time: ["eve"], good: ["talk", "care"], mind: ["50"], want: ["money", "passive", "grow"], fear: ["sell", "busy"] } };
const keys = (b: T.Brief, o = { story: true, money: true }) => T.pagesOf(b, o).map((p) => p.key);
const want = T.QUESTIONS.find((q) => q.id === "want")!;
const fear = T.QUESTIONS.find((q) => q.id === "fear")!;

describe("ticking a card", () => {
  it("replaces a single answer, and stops several at the most", () => {
    expect(T.tick(T.QUESTIONS[0], ["salary"], "biz")).toEqual(["biz"]);
    expect(T.tick(want, ["money", "time", "trip"], "help")).toEqual(["money", "time", "trip"]);
    expect(T.tick(want, ["money", "time"], "money")).toEqual(["time"]);
  });
  it("lets ยังไม่มีเรื่องกังวล stand alone", () => {
    expect(T.tick(fear, ["sell", "busy", "home"], "none")).toEqual(["none"]);
    expect(T.tick(fear, ["none"], "sell")).toEqual(["sell"]);
  });
});

describe("what comes from a browser", () => {
  it("is refused with a question unanswered, and answers nobody offered are dropped", () => {
    expect(T.cleanBrief(null)).toBeNull();
    expect(T.cleanBrief({ nick: "x", a: { ...NAT.a, pay: ["zzz"] } })).toBeNull();
    expect(T.cleanBrief({ nick: ` นัท\n${"ก".repeat(40)}`, a: { ...NAT.a, job: ["salary", "biz"], want: ["money", "zzz", "time", "trip", "help"], extra: ["x"] } }))
      .toEqual({ nick: `นัท ${"ก".repeat(16)}`, a: { ...NAT.a, job: ["biz"], want: ["money", "time", "trip"] } });
  });
});

describe("the pages the ticks make", () => {
  it("opens on the worth of the work, before any income", () => {
    const k = keys(NAT);
    expect(k.slice(0, 4)).toEqual(["cover", "story", "help", "claim"]);
    expect(k.indexOf("help")).toBeLessThan(k.indexOf("goal"));
    expect(k).toHaveLength(15);
  });
  it("follows the answers", () => {
    expect(keys(NAT)).not.toContain("mind");
    expect(keys({ ...NAT, a: { ...NAT.a, mind: ["75"] } })).toContain("mind");
    expect(keys({ ...NAT, a: { ...NAT.a, job: ["biz"] } })).not.toContain("versus");
    expect(keys({ ...NAT, a: { ...NAT.a, want: ["boss"] } })).toContain("versus");
    expect(keys({ ...NAT, a: { ...NAT.a, want: ["trip"] } })).not.toContain("path");
    expect(keys({ ...NAT, a: { ...NAT.a, fear: ["none"] } })).not.toContain("fear");
  });
  it("leaves out an unwritten story, and the income page of a year with no figures", () => {
    expect(keys(NAT, { story: false, money: false })).not.toEqual(expect.arrayContaining(["story"]));
    const bare = T.pagesOf(NAT, { story: false, money: false });
    expect(bare.map((p) => p.key)).not.toContain("goal");
    expect(bare.find((p) => p.key === "homes")!.title).not.toContain("ตัวเลข");
  });
  it("draws and says something for every answer there is", () => {
    for (const q of T.QUESTIONS) for (const o of q.options) {
      expect(cardArt(T.artOf(q.id, o.id)), `${q.id} ${o.id}`).toMatch(/<(path|g|rect x)[ =]/);
      const b: T.Brief = { ...NAT, a: { ...NAT.a, [q.id]: [o.id] } };
      for (const p of T.pagesOf(b, { story: true, money: true })) { expect(p.title && p.why && p.ask).toBeTruthy(); expect(cardArt(p.art)).toMatch(/<(path|g|rect x)[ =]/); }
      for (const t of [...T.toldOf(b, "good"), ...T.toldOf(b, "want"), ...T.toldOf(b, "fear")]) expect(t.text).toBeTruthy();
      expect(T.nextSteps(b).every(Boolean)).toBe(true);
      expect(T.startGoal(b)).toBeGreaterThan(0);
    }
    for (const s of ["salary", "free", "biz", "new", "meet", "story", "bye"] as SceneArt[]) expect(sceneArt(s).body).not.toMatch(/undefined|NaN/);
    expect(homesArt(36).body.match(/scale\(1\)/g)).toHaveLength(36);
  });
});

describe("what is said to a candidate", () => {
  const words = readFileSync("src/lib/recruit/ticks.ts", "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "") + readFileSync("src/app/recruit/ui/TickedShow.tsx", "utf8");
  it("promises no income: the only baht written down are the fees", () => {
    expect(detectIncome(words.replace(T.KNOW_FIRST[1], ""))).toBe(false);
    expect(words).not.toMatch(/ไร้เพดาน|ไม่มีความเสี่ยง|รายได้ไม่จำกัด/);
  });
  it("never mentions persistency, on the pages or under the sums", () => {
    expect(words).not.toContain("ยั่งยืน");
    expect(goalTable({ ...DEFAULT_INPUT, persistencyPct: 50 }, SAMPLE_FIGURES).notes.join()).not.toContain("ยั่งยืน");
  });
});

describe("the goals", () => {
  const table = goalTable(DEFAULT_INPUT, SAMPLE_FIGURES);
  it("has every one the buttons reach, and each start is among them", () => {
    expect(table.steps.map((s) => s.goal)).toEqual(Array.from({ length: 20 }, (_, i) => (i + 1) * 5000));
  });
  it("agrees with the calculator, slower and busier month beside it", () => {
    const s = table.steps.find((x) => x.goal === 15_000)!;
    expect(s.cases).toBe(casesForGoal(15_000, DEFAULT_INPUT, SAMPLE_FIGURES));
    expect(s.three[1]).toEqual({ cases: s.cases, total: monthIncome({ ...DEFAULT_INPUT, cases: s.cases! }, SAMPLE_FIGURES).total });
    expect(s.three).toHaveLength(3);
  });
  it("says so when no number of cases gets there, and sends no rate", () => {
    const low = goalTable({ ...DEFAULT_INPUT, premium: 5_000, ratePct: 1 }, SAMPLE_FIGURES);
    expect(low.steps[0].cases).toBeNull();
    expect(Object.keys(table.steps[0]).sort()).toEqual(["cases", "goal", "three"]);
  });
});

describe("kept as a presentation", () => {
  it("is called by the nickname, or by the work when there is none, and a change elsewhere keeps the ticks", () => {
    expect(tickedDeck(NAT, 2569).name).toBe("คุณนัท");
    expect(tickedDeck({ ...NAT, nick: "" }, 2569).name).toBe("พนักงานเงินเดือน");
    const deck: Deck = { ...tickedDeck(NAT, 2569), id: "x", updatedAt: "" };
    expect(applyPatch(deck, { income: { ...deck.income, premium: 30_000 } })).toMatchObject({ brief: NAT, income: { premium: 30_000 } });
  });
  it("keeps the story to its three short lines", () => {
    expect(T.cleanStory({ was: " ก \n ข ", why: 5, proud: "ค".repeat(200), x: 1 })).toEqual({ was: "ก ข", why: "", proud: "ค".repeat(120) });
    expect(T.hasStory(T.EMPTY_STORY)).toBe(false);
  });
});

describe("the story's table", () => {
  const sql = readFileSync("supabase/migrations/20270104_recruit_story.sql", "utf8").replace(/--.*$/gm, "");
  it("is new, touches no other and is closed to the browser's keys", () => {
    expect([...new Set([...sql.matchAll(/public\.(\w+)/g)].map((m) => m[1]))]).toEqual(["ins_recruit_stories"]);
    expect(sql).not.toMatch(/\b(drop|delete|update|truncate|insert)\b/i);
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("from anon, authenticated");
  });
});
