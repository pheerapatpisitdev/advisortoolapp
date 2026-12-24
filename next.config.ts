import path from "node:path";
import type { NextConfig } from "next";

/**
 * The build for Cloudflare Workers (npm run cf:build, OpenNext; Cloudflare move step 3). A Worker
 * loads neither native modules nor Chrome, so the drawing, the crop and the PDF are only ever asked
 * of the draw service there: their local fallbacks are swapped for src/lib/cloudflare/here-off.ts.
 */
const CLOUDFLARE = process.env.CF_BUILD === "1";
const HERE_ONLY = /^@\/lib\/(draw\/core|content\/crop-here|quote-pdf\/print)$/;
const NATIVE = ["satori", "@resvg/resvg-js", "puppeteer-core", "@sparticuz/chromium"];

/**
 * what drawing a content poster reads off disk at run time: the Thai faces and satori's hb.wasm
 * (resvg's native build is a package the tracer follows by itself, since 2026-10-19)
 */
const POSTER_FILES = [
  "./src/app/api/card/*.ttf",
  "./node_modules/harfbuzzjs/hb.wasm",
];

const nextConfig: NextConfig = {
  // Production builds write to a separate folder so verifying a build never clobbers the
  // dev server's .next (which leaves it throwing "Cannot find module './xxx.js'").
  // Use `npm run verify`, which sets NEXT_DIST_DIR=.next-build.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // the content posters draw with satori 0.33, which loads hb.wasm from node_modules at run
  // time; bundled, its path is rewritten and the deployed function fails with ENOENT on hb.wasm
  // (the owner's Maryjane project hit exactly this); resvg's native build is a .node binary the
  // bundler must leave alone, and so is Chrome for the quote PDF
  serverExternalPackages: CLOUDFLARE ? [] : NATIVE,
  // the quote cards draw Thai text, and the drawing library needs the font files themselves —
  // the health card reads the same two faces from where the other one keeps them
  outputFileTracingIncludes: {
    // and since 2026-10-09 every picture draws with satori 0.33 and resvg (src/lib/draw-png.ts),
    // so each drawing route needs their .wasm files as well as the faces
    "/api/card": [...POSTER_FILES, "./public/card/family.jpg"],
    "/api/card/**": POSTER_FILES,
    // ใบเสนอแบบสวย's own backgrounds (src/lib/line/fancy-quote.ts)
    "/api/card/fancy": [...POSTER_FILES, "./public/card/fancy-*.jpg"],
    "/api/ihealthy-card": POSTER_FILES,
    "/api/ihealthy-card/**": POSTER_FILES,
    // the LINE menus' pictures are drawn in the same faces, for a preview and for the build
    "/api/line/menu-image": POSTER_FILES,
    "/api/line/rich-menu": POSTER_FILES,
    // the content posters borrow the quote card's Thai faces rather than keep a second copy
    "/api/content-poster": POSTER_FILES,
    // posting draws the poster inside the page the owner pressed from — the workbench and the
    // calendar — so those pages need the same files; without them every post from the
    // calendar failed with ENOENT on index_bg.wasm (2026-09-25)
    "/studio": POSTER_FILES,
    "/studio/**": POSTER_FILES,
    // the API routes that reuse Studio's actions import the drawing too, and satori starts
    // loading hb.wasm the moment its module loads: without the file that is an unhandled
    // rejection that ends the whole process mid-request — a picture drawn, paid for and lost
    // (2026-10-01, /api/content-draw and -generate)
    "/api/content-*": POSTER_FILES,
    // the quote PDF launches the bundled Chrome, whose brotli-packed binary is read from disk
    "/api/quote-pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  // Sentry reports the Node server only (src/instrumentation.ts), but the edge build bundles
  // whatever the instrumentation file can import, and it put 140 kB of an SDK that never runs
  // there in front of every page request: in the edge build it resolves to nothing
  webpack(config, { nextRuntime, webpack }) {
    if (nextRuntime === "edge") {
      config.resolve.alias = { ...config.resolve.alias, "@sentry/nextjs": false };
    }
    if (CLOUDFLARE) {
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(HERE_ONLY, (r: { request: string }) => {
        r.request = path.join(__dirname, "src/lib/cloudflare/here-off.ts");
      }));
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^\.\/sentry\.server$/, (r: { request: string }) => {
        r.request = path.join(__dirname, "src/lib/cloudflare/sentry-off.ts");
      }));
      config.resolve.alias = { ...config.resolve.alias, "@sentry/nextjs": false };
    }
    return config;
  },
  // the workbench was /content until the owner renamed it Studio (2026-09-27); old bookmarks
  // and links keep working, query and all (?open=…, ?hook=…)
  async redirects() {
    return [
      { source: "/content", destination: "/studio", permanent: true },
      { source: "/content/:path*", destination: "/studio/:path*", permanent: true },
      // the workbench alone, without the menu, until the owner took it out (2026-09-27)
      { source: "/maryjane", destination: "/studio", permanent: true },
      // the plain planner, until the owner took it out (2026-10-01): the health check asks the
      // same questions first and ends on the same plan
      { source: "/plan", destination: "/fhc", permanent: true },
      // จัดแบบเอง, the build-it-yourself calculator, until the owner took it out (2026-10-13):
      // old chat replies linked to it, and asking the chat is how a price is had now
      { source: "/other-plans", destination: "/home", permanent: false },
      // MCP / API, the keys for other systems, until the owner took it out (2026-10-15)
      { source: "/admin/api", destination: "/admin", permanent: false },
      // the Super Admin's own door, until the owner took it out (2026-10-15): they sign in with
      // the Google button on the front page
      { source: "/backoffice", destination: "/", permanent: false },
      { source: "/backoffice/:path*", destination: "/", permanent: false },
      // เสียงของฉัน, the agent's own cloned voice, until the owner took it out (2026-10-17)
      { source: "/studio/voice", destination: "/studio/quote-video", permanent: false },
      // ตัดต่อคลิป removed (owner chose ก + 1, 2026-11-15): an old link, ?open= kept, opens the Reel in Organic Studio
      { source: "/studio/clip-edit", destination: "/studio/write", permanent: false },
      { source: "/admin/voices", destination: "/admin", permanent: false },
    ];
  },
};

export default nextConfig;
