import { readFile } from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

const calculators = ["EasyProtect", "IHealthy", "IShield", "LifeProtect", "LifeTreasure"];
const studio = ["ContentStudio", "ads/WriteForm", "library/LibraryBoard", "prompt-story/PromptStoryBoard"];

// Server actions are references in the browser. Only follow the imports that
// can actually ship to the client, including shared UI and formatting helpers.
it("keeps the full rate registry out of calculator and Studio clients", async () => {
  const root = path.resolve(__dirname, "../..");
  const entryPoints = [
    ...calculators.map((name) => `src/components/${name}Calculator.tsx`),
    ...studio.map((name) => `src/app/studio/${name}.tsx`),
  ];
  const result = await build({
    absWorkingDir: root, entryPoints, outdir: "out", write: false, bundle: true,
    format: "esm", packages: "external", metafile: true, logLevel: "silent",
    plugins: [{
      name: "server-actions",
      setup(builder) {
        builder.onLoad({ filter: /\.tsx?$/ }, async ({ path: file }) => {
          if (/^\s*["']use server["']/.test(await readFile(file, "utf8"))) {
            return { contents: "module.exports = {}" };
          }
        });
      },
    }],
  });
  for (const [file, output] of Object.entries(result.metafile.outputs)) {
    const heavy = Object.entries(output.inputs)
      .filter(([name, input]) => input.bytesInOutput > 0 && /^(data\/rates\/|src\/calc\/plans\/registry\.ts$)/.test(name))
      .map(([name]) => name);
    expect(heavy, file).toEqual([]);
  }
}, 30_000);
