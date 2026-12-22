// a contact sheet of the built library (art/), for the owner to look over: node remotion/whiteboard/sheet.mjs out.jpg
import sharp from "sharp";
import { readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(join(HERE, "art")).filter((f) => f.endsWith(".png")).sort();
const CW = 220, CH = 300, COLS = 8, rows = Math.ceil(files.length / COLS);
const tiles = await Promise.all(files.map(async (f, i) => ({
  input: await sharp(join(HERE, "art", f)).resize({ width: CW - 20, height: CH - 50, fit: "contain", background: "#ffffff" }).png().toBuffer(),
  left: (i % COLS) * CW + 10, top: Math.floor(i / COLS) * CH + 10,
})));
const labels = Buffer.from(`<svg width="${COLS * CW}" height="${rows * CH}">${files.map((f, i) => `<text x="${(i % COLS) * CW + CW / 2}" y="${Math.floor(i / COLS) * CH + CH - 14}" font-family="Helvetica" font-size="18" text-anchor="middle" fill="#555">${f.replace(".png", "")}</text>`).join("")}</svg>`);
await sharp({ create: { width: COLS * CW, height: rows * CH, channels: 3, background: "#ffffff" } })
  .composite([...tiles, { input: labels, left: 0, top: 0 }]).jpeg({ quality: 80 }).toFile(process.argv[2] ?? "/tmp/wb-sheet.jpg");
console.log(`${files.length} pictures`);
