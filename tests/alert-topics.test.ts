import { describe, expect, it } from "vitest";
import { quoted, topicLine, TOPIC_MAX } from "@/lib/ai/activity-alert";
import { asWho, currentWho, nameRound } from "@/lib/ai/who";
import { clipTopic } from "@/lib/quote-video/topic";

describe("a topic in the owner's message", () => {
  it("keeps the first line and cuts it at 40 characters", () => {
    expect(TOPIC_MAX).toBe(40);
    expect(topicLine("\n  หัวข้อแรก  \nบรรทัดสอง")).toBe("หัวข้อแรก");
    const long = "ก".repeat(50);
    expect(topicLine(long)).toBe(`${"ก".repeat(40)}…`);
    // a Thai vowel counts with its letter, and a cut does not break a number
    expect(topicLine("ที่".repeat(45))).toBe(`${"ที่".repeat(40)}…`);
    expect(topicLine("ค่าห้อง 1,000,000 บาท", 12)).toBe("ค่าห้อง…");
    expect(topicLine(null)).toBe("");
  });

  it("quotes once, even when the words bring their own quote marks", () => {
    expect(quoted("“รู้ไหมครับว่า… เงินภาษี”")).toBe("“รู้ไหมครับว่า… เงินภาษี”");
    expect(quoted("   ")).toBe("");
    expect(quoted(undefined)).toBe("");
  });
});

describe("what a clip was", () => {
  it("names a วิดีโอนำเสนอ by its plan and hook", () => {
    const t = clipTopic({ product: "ISHIELD", lines: { hook: "93 บาทต่อวัน เปลี่ยนเป็นเงินก้อน 1,000,000 บาทได้จริงไหมคะ ถ้าคุณเป็นเจ้า" } });
    expect(t.startsWith("วิดีโอนำเสนอ iShield · “93 บาทต่อวัน เปลี่ยนเป็นเงินก้อน 1,000,000")).toBe(true);
    expect(t.endsWith("…”")).toBe(true);
    expect(t).not.toContain("ถ้าคุณ");
  });

  it("names an ad clip, a คลิปตามโจทย์ by its title or brief, a เล่าเรื่อง and an FHC", () => {
    expect(clipTopic({ product: "IHEALTHY", ad: { hook: "ค่าห้องแพงขึ้นทุกปี" } })).toBe("วิดีโอโฆษณา iHealthy Ultra · “ค่าห้องแพงขึ้นทุกปี”");
    expect(clipTopic({ product: "FREESTORY", title: "วางแผนภาษีด้วยประกัน", brief: "ยาว ๆ" })).toBe("คลิปตามโจทย์ · “วางแผนภาษีด้วยประกัน”");
    expect(clipTopic({ product: "FREESTORY", brief: "บทเล่าเรื่องสำหรับคลิปสั้น\nฉากที่ 1" })).toBe("คลิปตามโจทย์ · “บทเล่าเรื่องสำหรับคลิปสั้น”");
    expect(clipTopic({ product: "STORY" })).toBe("คลิปเล่าเรื่อง");
    expect(clipTopic({ product: "FHC", fhc: { any: 1 } })).toBe("สรุป FHC");
    expect(clipTopic({ product: "GSAVING" })).toBe("วิดีโอนำเสนอ Global Savings");
    expect(clipTopic(null)).toBe("วิดีโอนำเสนอ");
  });

  it("never reads the customer's name", () => {
    const t = clipTopic({ product: "IHEALTHY", lines: { hook: "ค่ารักษา" }, customer_name: "สมหญิง ใจดี", customerName: "สมหญิง" });
    expect(t).not.toContain("สมหญิง");
  });
});

describe("naming the round", () => {
  it("sets the running round's topic, and does nothing outside one", async () => {
    nameRound("นอกรอบ");
    expect(currentWho()).toBeUndefined();
    const seen = await asWho("agent-1", async () => {
      nameRound("โพสต์ iShield");
      nameRound("   ");
      return currentWho()?.topic;
    });
    expect(seen).toBe("โพสต์ iShield");
  });
});

describe("what the round cost", () => {
  it("adds the AI cost as its own line, and leaves it out when nothing was spent", async () => {
    const { activityText, bahtText } = await import("@/lib/ai/activity-alert");
    const at = new Date("2026-12-15T04:41:00Z");
    expect(bahtText(4.8249)).toBe("฿4.82");
    expect(bahtText(1204.5)).toBe("฿1,204.50");
    expect(activityText("สมชาย", { icon: "🎨", did: "สร้างรูปภาพด้วย AI" }, at, "รูปประกอบ iShield", 0.42))
      .toBe("🎨 สมชาย สร้างรูปภาพด้วย AI · 11:41 น.\n📌 รูปประกอบ iShield\n💰 ค่า AI ฿0.42");
    expect(activityText("สมชาย", { icon: "💬", did: "ถาม AI" }, at, null, 0)).toBe("💬 สมชาย ถาม AI · 11:41 น.");
  });

  it("counts a clip's earlier steps in, and sends the message once the round is over", async () => {
    const { noteActivity } = await import("@/lib/ai/activity-alert");
    const order: string[] = [];
    let seen: { topic?: string; spentThb?: number } | undefined;
    await asWho("agent-1", async () => {
      nameRound("วิดีโอนำเสนอ iShield", { spentBefore: 3.5 });
      const w = currentWho()!;
      w.spentThb = (w.spentThb ?? 0) + 0.77; // the render's line, as recordUsage adds it
      expect(await noteActivity(w, "quote-video-render")).toBe(true);
      const sent = w.atEnd!;
      w.atEnd = async () => { order.push("sent"); seen = { topic: w.topic, spentThb: w.spentThb }; return sent(); };
      order.push("work");
    });
    expect(order).toEqual(["work", "sent"]);
    expect(seen?.topic).toBe("วิดีโอนำเสนอ iShield");
    expect(seen?.spentThb).toBeCloseTo(4.27);
  });

  it("still ends the round when it throws", async () => {
    let ended = false;
    await expect(asWho("agent-1", async () => {
      currentWho()!.atEnd = async () => { ended = true; };
      throw new Error("boom");
    })).rejects.toThrow("boom");
    expect(ended).toBe(true);
  });
});

describe("what the person paid", () => {
  it("adds the wallet's take under the AI's cost, or why nothing was taken", async () => {
    const { activityText, chargeLine } = await import("@/lib/ai/activity-alert");
    const at = new Date("2026-12-15T04:41:00Z");
    expect(activityText("สมชาย", { icon: "🎬", did: "สร้างวิดีโอเสร็จ" }, at, "วิดีโอนำเสนอ iShield", 2.24, { satang: 1075 }))
      .toBe("🎬 สมชาย สร้างวิดีโอเสร็จ · 11:41 น.\n📌 วิดีโอนำเสนอ iShield\n💰 ค่า AI ฿2.24\n💳 หักจากตัวแทน ฿10.75");
    expect(chargeLine({ satang: 0, why: "free" })).toBe("💳 หักจากตัวแทน ฿0.00 (ใช้รอบฟรี)");
    expect(chargeLine({ satang: 0, why: "staff" })).toBe("💳 ไม่หักเงิน (ทีมงาน)");
    expect(chargeLine({ satang: 0, why: "free-tool" })).toBe("💳 ไม่หักเงิน (ใช้ฟรี)");
    expect(chargeLine(undefined)).toBe("");
  });

  it("notes the charge on the running round only", async () => {
    const { noteCharge } = await import("@/lib/ai/who");
    noteCharge(500);
    expect(currentWho()).toBeUndefined();
    const got = await asWho("agent-1", async () => { noteCharge(1075.4); noteCharge(-1); return currentWho()?.charge; });
    expect(got).toEqual({ satang: 1075 });
  });

  it("reads a finished clip's take", async () => {
    const { clipCharge } = await import("@/lib/quote-video/rows");
    expect(clipCharge({ paid_by: "wallet", charged_satang: null }, 1075)).toEqual([1075]);
    expect(clipCharge({ paid_by: "free", charged_satang: null }, null)).toEqual([0, "free"]);
    expect(clipCharge({ paid_by: "staff", charged_satang: null }, null)).toEqual([0, "staff"]);
    // cut again: settled at its first finish, so this finish says nothing about money
    expect(clipCharge({ paid_by: "wallet", charged_satang: 1075 }, null)).toEqual([null]);
  });
});

describe("how a clip looks (owner chose ข, 2026-12-22)", () => {
  it("says a วิดีโอนำเสนอ's look, length and size in the board's words", async () => {
    const { clipLook } = await import("@/lib/quote-video/topic");
    expect(clipLook({ product: "IHEALTHY", style: "classic", length: "full", size: "portrait" })).toBe("ปกติ · เต็ม · แนวตั้ง 9:16");
    expect(clipLook({ product: "LIFEPROTECT", style: "classic", art: "stick", length: "long" })).toBe("แอนิเมชัน · 90 วิ · แนวตั้ง 9:16");
    expect(clipLook({ product: "PENSION", style: "classic", art: "whiteboard", length: "full", customerPhoto: true })).toBe("ไวท์บอร์ด · เต็ม · แนวตั้ง 9:16");
    expect(clipLook({ product: "PENSION", style: "classic", art: "ipad", length: "full" })).toBe("เขียนบน iPad · เต็ม · แนวตั้ง 9:16");
    expect(clipLook({ product: "PENSION", style: "classic", art: "ipad", pad: "life", padDark: true, length: "full" })).toBe("เขียนบน iPad เส้นเวลาชีวิต พื้นดำ · เต็ม · แนวตั้ง 9:16");
    expect(clipLook({ product: "IHEALTHY", style: "motion", allPlans: "year", length: "full", size: "landscape" })).toBe("Motion · เทียบ 4 แผน · เต็ม · แนวนอน 16:9");
    expect(clipLook({ product: "LIFEPROTECT", style: "motion", recipe: "life", length: "full" })).toBe("Motion · เส้นชีวิต · แนวตั้ง 9:16");
    expect(clipLook({ product: "ISHIELD", style: "classic", length: "short", size: "square", ad: { hook: "x" } })).toBe("ปกติ · สั้น · จัตุรัส 1:1");
  });

  it("names the customer's photo, never shows it, and leaves it out of แอนิเมชัน", async () => {
    const { clipLook } = await import("@/lib/quote-video/topic");
    expect(clipLook({ product: "IHEALTHY", style: "classic", length: "full", customerPhoto: true, customer_name: "สมหญิง" })).toBe("ปกติ · เต็ม · แนวตั้ง 9:16 · รูปลูกค้า");
    expect(clipLook({ product: "IHEALTHY", style: "classic", art: "stick", length: "full", customerPhoto: true })).not.toContain("รูปลูกค้า");
  });

  it("says a คลิปตามโจทย์'s own look, a เล่าเรื่อง's size and an FHC's", async () => {
    const { clipLook } = await import("@/lib/quote-video/topic");
    expect(clipLook({ product: "FREESTORY", style: "board", design: "stage", size: "portrait" })).toBe("ละครตัวเส้น · แนวตั้ง 9:16");
    expect(clipLook({ product: "FREESTORY", style: "neon" })).toBe("นีออน · แนวตั้ง 9:16");
    expect(clipLook({ product: "STORY", style: "story", size: "square" })).toBe("จัตุรัส 1:1");
    expect(clipLook({ product: "FHC", fhc: { any: 1 } })).toBe("Motion · แนวตั้ง 9:16");
    expect(clipLook(null)).toBe("ปกติ · เต็ม · แนวตั้ง 9:16");
  });

  it("goes on its own line under 📌 in the done alert, and under the clip in the failed one", async () => {
    const { activityText } = await import("@/lib/ai/activity-alert");
    const { clipFailedText } = await import("@/lib/quote-video/fail-alert");
    const at = new Date("2026-12-22T05:22:00Z");
    expect(activityText("กันตรัตน์", { icon: "🎬", did: "สร้างวิดีโอเสร็จ" }, at, "วิดีโอนำเสนอ iHealthy Ultra", 1.08, { satang: 500 }, "ปกติ · เต็ม · แนวตั้ง 9:16"))
      .toBe("🎬 กันตรัตน์ สร้างวิดีโอเสร็จ · 12:22 น.\n📌 วิดีโอนำเสนอ iHealthy Ultra\n🎞️ ปกติ · เต็ม · แนวตั้ง 9:16\n💰 ค่า AI ฿1.08\n💳 หักจากตัวแทน ฿5.00");
    const failed = clipFailedText({ what: "วิดีโอนำเสนอ · Life Protect", look: "Motion · เส้นชีวิต · แนวตั้ง 9:16", who: "x", at: "2026-12-22T05:22:00Z", reason: "r", paidBy: null, heldSatang: null, link: "l" });
    expect(failed.split("\n").slice(1, 3)).toEqual(["วิดีโอนำเสนอ · Life Protect", "🎞️ Motion · เส้นชีวิต · แนวตั้ง 9:16"]);
  });

  it("is carried by the round to the message", async () => {
    const look = await asWho("agent-1", async () => {
      nameRound("วิดีโอนำเสนอ iShield", { look: "ปกติ · เต็ม · แนวตั้ง 9:16" });
      return currentWho()?.look;
    });
    expect(look).toBe("ปกติ · เต็ม · แนวตั้ง 9:16");
  });
});
