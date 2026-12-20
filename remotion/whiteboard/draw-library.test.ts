import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "vitest";
import { drawList } from "@/lib/quote-video/whiteboard-library";

/**
 * คลังรูปไวท์บอร์ด's one paid step (owner, 2026-12-21): asks the AI for each library picture once, through the app's
 * own drawImage (lane รูปภาพ, recorded in ins_usage_ledger as task "whiteboard-library"), into raw/. A picture already
 * in raw/ is never drawn again, so a rerun after a failure pays only for what is missing. Not part of the suite:
 *   WB_DRAW=1 npx vitest run --config remotion/whiteboard/vitest.config.ts
 * Then `node remotion/whiteboard/build.mjs` (free) cuts the sheets and traces the strokes.
 */
const RAW = join(__dirname, "raw");

it("draws the missing library pictures", async () => {
  if (process.env.WB_DRAW !== "1") { console.log("set WB_DRAW=1 to draw (paid)"); return; }
  // a worktree has no .env.local of its own: the main checkout's, read in place
  process.loadEnvFile(existsSync(".env.local") ? ".env.local" : "../Advisortoolapp/.env.local");
  const { drawImage } = await import("@/lib/ai/client");
  mkdirSync(RAW, { recursive: true });
  const want = drawList().filter((d) => !existsSync(join(RAW, `${d.id}.png`)));
  const only = process.env.WB_ONLY?.split(",");
  let spent = 0;
  for (const d of only ? want.filter((x) => only.includes(x.id)) : want) {
    try {
      const got = await drawImage({ task: "whiteboard-library", prompt: d.prompt, aspect: d.id.startsWith("sheet-") ? "16:9" : "9:16" });
      writeFileSync(join(RAW, `${d.id}.png`), got.bytes);
      spent += got.costThb;
      console.log(`${d.id}: ${got.model} ฿${got.costThb.toFixed(2)}`);
    } catch (e) {
      console.log(`${d.id}: failed ${e instanceof Error ? e.message : e}`);
    }
  }
  console.log(`spent ฿${spent.toFixed(2)}`);
});
