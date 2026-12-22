import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanCredit, creditOf, CREDIT_MAX } from "@/lib/quote-video/credit";
import { kineticFrame } from "@/lib/quote-video/kinetic";

/** the agent's own credit line in place of "Application by www.advisortool.app" (owner, 2026-12-21) */
describe("agent credit line", () => {
  it("cleans to one line of at most 60 characters", () => {
    expect(cleanCredit("  ศิริพร\n 081-234-5678 ")).toBe("ศิริพร 081-234-5678");
    expect(cleanCredit("")).toBe("");
    expect(cleanCredit("ก".repeat(CREDIT_MAX))).toBe("ก".repeat(CREDIT_MAX));
    expect(cleanCredit("ก".repeat(CREDIT_MAX + 1))).toBeNull();
  });

  it("draws nothing when none is set", () => {
    expect(creditOf(null)).toBeNull();
    expect(creditOf({})).toBeNull();
    expect(creditOf({ credit: "  " })).toBeNull();
    expect(creditOf({ credit: " ศิริพร " })).toBe("ศิริพร");
  });

  it("puts the agent's line at a kinetic clip's foot, and never the site's", () => {
    const sc = { voice: "สวัสดีครับ", voiceSec: 2, index: 0 };
    const bare = renderToStaticMarkup(<>{kineticFrame(sc, 1, 1080, 1920)}</>);
    expect(bare).not.toContain("advisortool");
    const own = renderToStaticMarkup(<>{kineticFrame({ ...sc, credit: "ศิริพร · 081" }, 1, 1080, 1920)}</>);
    expect(own).toContain(">ศิริพร · 081</div>");
  });
});
