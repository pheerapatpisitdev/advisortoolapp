import { describe, expect, it } from "vitest";
import {
  ACTION_NAMES, CAMERA_NAMES, PLACE_NAMES, PROP_NAMES, SHOT_LIMITS, STAGE_ACTIONS, STAGE_CAMERAS, STAGE_PLACES, STAGE_PROPS,
  plainShot, readStageLook, shotTimes,
} from "@/lib/prompt-story/types";

describe("ละครตัวเส้น shot library", () => {
  it("has the spec's ids in order", () => {
    expect([...STAGE_ACTIONS]).toEqual("stand walk run sit clutch kneel lie cry sad cheer phone think point carry".split(" "));
    expect([...STAGE_PLACES]).toEqual("shop hospital home office street empty".split(" "));
    expect([...STAGE_PROPS]).toEqual("box bill number phone umbrella shield money closed cloud heart".split(" "));
    expect([...STAGE_CAMERAS]).toEqual("wide zoomIn zoomOut follow split".split(" "));
  });
  it("names every id in Thai as the spec", () => {
    expect(ACTION_NAMES).toEqual({
      stand: "ยืน", walk: "เดิน", run: "วิ่ง", sit: "นั่ง", clutch: "เจ็บหน้าอก", kneel: "คุกเข่า", lie: "นอน", cry: "ร้องไห้",
      sad: "เศร้า", cheer: "ดีใจ", phone: "โทรศัพท์", think: "คิด", point: "ชี้", carry: "ยกกล่อง",
    });
    expect(PLACE_NAMES).toEqual({ shop: "ร้านค้า", hospital: "โรงพยาบาล", home: "บ้าน", office: "ออฟฟิศ", street: "ถนน", empty: "เวทีว่าง" });
    expect(PROP_NAMES).toEqual({
      box: "กล่องพัสดุ", bill: "บิลค่ารักษา", number: "ตัวเลขใหญ่", phone: "โทรศัพท์", umbrella: "ร่ม", shield: "โล่", money: "กองเงิน",
      closed: "ป้ายปิดร้าน", cloud: "เมฆฝน", heart: "หัวใจ",
    });
    expect(CAMERA_NAMES).toEqual({ wide: "ภาพกว้าง", zoomIn: "ซูมเข้า", zoomOut: "ซูมออก", follow: "เลื่อนตามตัวละคร", split: "แบ่งจอเทียบ" });
  });
  it("limits", () => {
    expect(SHOT_LIMITS).toEqual({ small: 22, big: 22, label: 16, word: 12, unit: 10, cast: 2, props: 2, shots: 3 });
  });
});

describe("shotTimes", () => {
  it("splits a scene equally", () => {
    expect(shotTimes(3, 9)).toEqual([{ at: 0, dur: 3 }, { at: 3, dur: 3 }, { at: 6, dur: 3 }]);
    expect(shotTimes(1, 4)).toEqual([{ at: 0, dur: 4 }]);
  });
});

describe("readStageLook", () => {
  it("reads anything but dark as white", () => {
    expect(readStageLook(undefined)).toBe("white");
    expect(readStageLook("dark")).toBe("dark");
    expect(readStageLook("white")).toBe("white");
    expect(readStageLook("x")).toBe("white");
  });
});

describe("plainShot", () => {
  it("is an empty-stage stand with the screen as heading", () => {
    const s = plainShot("ป่วยหนักครั้งเดียว ร้านไปต่อได้ไหม");
    expect(s.place).toBe("empty");
    expect(s.cast).toHaveLength(1);
    expect(s.cast[0].action).toBe("stand");
    expect(s.props).toEqual([]);
    expect(s.words).toBeDefined();
    const [a, b] = s.words!;
    expect([...a].length).toBeLessThanOrEqual(SHOT_LIMITS.small);
    expect([...b].length).toBeLessThanOrEqual(SHOT_LIMITS.big);
    expect(`${a} ${b}`.trim()).toBe("ป่วยหนักครั้งเดียว ร้านไปต่อได้ไหม");
  });
  it("keeps a short screen whole in the big line", () => {
    expect(plainShot("ปลอดภัย").words).toEqual(["", "ปลอดภัย"]);
  });
});
