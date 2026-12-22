import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "vitest";
import { LIBRARY } from "@/lib/quote-video/whiteboard-library";

/**
 * คลังรูปไวท์บอร์ด's first pictures into the live library (ins_wb_art and the quote-video bucket's wb-library/), each
 * with the group the owner sees on /admin/whiteboard. A picture already there is written again (upsert), so a rerun
 * after a redraw replaces it. No AI. Run once the pictures are built (build.mjs):
 *   WB_SEED=1 npx vitest run --config remotion/whiteboard/vitest.config.ts
 */
const HERE = __dirname;

/** the owner's groups, as the list was put to him on 2026-12-21 */
const GROUP: Record<string, string> = {
  think: "เปิดเรื่อง", rain: "เปิดเรื่อง", clock: "เปิดเรื่อง", phone: "เปิดเรื่อง", walk: "เปิดเรื่อง", dream: "เปิดเรื่อง",
  family: "ครอบครัว", burden: "ครอบครัว", house: "ครอบครัว", umbrella: "ครอบครัว", hug: "ครอบครัว",
  hospital: "สุขภาพ", shield: "สุขภาพ",
  savings: "ออมเงินและเกษียณ", road: "ออมเงินและเกษียณ", bench: "ออมเงินและเกษียณ", tree: "ออมเงินและเกษียณ", mountain: "ออมเงินและเกษียณ", calendar: "ออมเงินและเกษียณ",
  team: "อื่น ๆ", talk: "อื่น ๆ", answer: "อื่น ๆ", desk: "อื่น ๆ", contact: "อื่น ๆ", advisor: "อื่น ๆ", graduate: "ออมเงินและเกษียณ", tax: "ออมเงินและเกษียณ",
};
const groupOf = (id: string, kind: string) => (id.startsWith("ci-") ? "โรคร้ายแรง" : kind === "prop" ? "สิ่งของ" : GROUP[id] ?? "อื่น ๆ");

it("puts the built pictures into the live library", async () => {
  if (process.env.WB_SEED !== "1") return;
  process.loadEnvFile(existsSync(".env.local") ? ".env.local" : "../Advisortoolapp/.env.local");
  const { saveArt } = await import("@/lib/quote-video/whiteboard-store");
  let n = 0;
  for (const f of readdirSync(join(HERE, "art")).filter((x) => x.endsWith(".png"))) {
    const id = f.replace(/\.png$/, "");
    const a = LIBRARY.find((x) => x.id === id);
    if (!a) { console.log(`${id}: not in the library list, skipped`); continue; }
    const { w, h, strokes } = JSON.parse(readFileSync(join(HERE, "strokes", `${id}.json`), "utf8"));
    await saveArt({ id, kind: a.kind, label_th: a.th, fits: a.fits, plans: a.plans ?? [], tags: [groupOf(id, a.kind)], w, h, strokes, source: "built-in", prompt: a.prompt }, readFileSync(join(HERE, "art", f)));
    n++;
  }
  console.log(`${n} pictures in the live library`);
});
