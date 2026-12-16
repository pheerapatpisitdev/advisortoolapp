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
