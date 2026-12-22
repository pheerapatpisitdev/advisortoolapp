import { defineConfig } from "vitest/config";
import path from "node:path";

/** Draws คลังรูปไวท์บอร์ด in the app's own code (WB_DRAW=1 npx vitest run --config remotion/whiteboard/vitest.config.ts). */
const app = path.resolve(__dirname, "../..");
export default defineConfig({
  root: app,
  resolve: { alias: { "@": path.join(app, "src") } },
  css: { postcss: {} },
  esbuild: { jsx: "automatic" },
  test: { include: ["remotion/whiteboard/*.test.ts"], environment: "node", testTimeout: 3_600_000 },
});
