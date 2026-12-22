// Adds up the counts of the suite's parts (.github/workflows/ship.yml) for the run's page: node scripts/ship-count.mjs <file.json>…
// Node reads them, not jq: some tests' names carry half an emoji, which jq refuses.
import { readFileSync } from "node:fs";

const parts = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, "utf8")));
const sum = (k) => parts.reduce((n, p) => n + p[k], 0);
const files = parts.reduce((n, p) => n + p.testResults.length, 0);
console.log(`ทดสอบ ${sum("numTotalTests")} ข้อ จาก ${files} ไฟล์ · ผ่าน ${sum("numPassedTests")} · ข้าม ${sum("numPendingTests")} · ไม่ผ่าน ${sum("numFailedTests")}`);
for (const p of parts) for (const f of p.testResults) {
  if (f.status === "failed" && !f.assertionResults.length) console.log(`- ไฟล์นี้รันไม่ได้: ${f.name.split("/").slice(-3).join("/")}`);
  for (const t of f.assertionResults) if (t.status === "failed") console.log(`- ไม่ผ่าน: ${t.fullName}`);
}
