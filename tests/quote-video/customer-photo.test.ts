import { beforeEach, describe, expect, it, vi } from "vitest";
import { CUSTOMER_PHOTO_MAX, PHOTO_BAD, PHOTO_BIG, PHOTO_TASK, polishCustomerPhoto, readCustomerPhoto } from "@/lib/quote-video/customer-photo";

/** the bucket as a map of path → bytes */
const files = new Map<string, Buffer>();
const store = {
  createSignedUrl: vi.fn(async (path: string) => (files.has(path)
    ? { data: { signedUrl: `https://store.test/${path}?token=t` }, error: null }
    : { data: null, error: { message: "Object not found" } })),
  download: vi.fn(async (path: string) => (files.has(path) ? { data: new Blob([new Uint8Array(files.get(path)!)]), error: null } : { data: null, error: { message: "not found" } })),
  upload: vi.fn(async (path: string, body: Buffer) => { files.set(path, body); return { data: {}, error: null }; }),
  remove: vi.fn(async (paths: string[]) => { paths.forEach((p) => files.delete(p)); return { data: [], error: null }; }),
};
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ storage: { from: () => store } }) }));
const { customerPhotoFor, photoPolishPrice } = await import("@/lib/quote-video/make");
const { DEFAULT_PRICES, PRICE_ITEMS } = await import("@/lib/wallet/prices");

const jpeg = (n: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n - 6, 7), Buffer.from([0xff, 0xd9])]);
const url = (b: Buffer) => `data:image/jpeg;base64,${b.toString("base64")}`;
const redrawn = { bytes: jpeg(5000), mimeType: "image/jpeg" };

beforeEach(() => { files.clear(); vi.clearAllMocks(); });

describe("รูปลูกค้า: what the board sends", () => {
  it("takes a small JPEG data URL as its bytes", () => {
    const b = jpeg(40_000);
    expect(readCustomerPhoto(url(b))).toEqual(b);
  });
  it("refuses anything that is not a JPEG data URL", () => {
    expect(readCustomerPhoto(undefined)).toBe(PHOTO_BAD);
    expect(readCustomerPhoto("https://example.com/face.jpg")).toBe(PHOTO_BAD);
    expect(readCustomerPhoto(`data:image/png;base64,${jpeg(1000).toString("base64")}`)).toBe(PHOTO_BAD);
    expect(readCustomerPhoto(url(Buffer.alloc(5000, 1)))).toBe(PHOTO_BAD);
    expect(readCustomerPhoto("data:image/jpeg;base64,not*base64")).toBe(PHOTO_BAD);
  });
  it("refuses one too big", () => {
    expect(readCustomerPhoto(url(jpeg(CUSTOMER_PHOTO_MAX + 10_000)))).toBe(PHOTO_BIG);
  });
});

describe("รูปลูกค้า: the AI's redraw", () => {
  it("asks for the same person on white, square, with the photo as its reference", async () => {
    const draw = vi.fn(async () => redrawn);
    expect(await polishCustomerPhoto(jpeg(3000), draw)).toEqual(redrawn);
    const asked = (draw.mock.calls[0] as unknown as [{ task: string; prompt: string; aspect: string; references: unknown[] }])[0];
    expect(asked.task).toBe(PHOTO_TASK);
    expect(asked.aspect).toBe("1:1");
    expect(asked.references).toHaveLength(1);
    expect(asked.prompt).toMatch(/same person/);
    expect(asked.prompt).toMatch(/pure white/);
  });
  it("gives null, never an error, when the AI cannot", async () => {
    expect(await polishCustomerPhoto(jpeg(3000), async () => { throw new Error("ไม่มีโมเดลวาดรูปที่ใช้ได้ในตอนนี้"); })).toBeNull();
    expect(await polishCustomerPhoto(jpeg(3000), async () => ({ bytes: Buffer.alloc(10), mimeType: "image/jpeg" }))).toBeNull();
  });
});

describe("รูปลูกค้า: the link the render gets", () => {
  it("links the clip's own photo for the card", async () => {
    files.set("c1/customer.jpg", jpeg(3000));
    expect(await customerPhotoFor({ id: "c1", input: { customerPhoto: true } })).toEqual({ url: "https://store.test/c1/customer.jpg?token=t" });
  });
  it("gives none without one, for แอนิเมชันแบบใหม่, or once it is deleted (the portrait is drawn)", async () => {
    expect(await customerPhotoFor({ id: "c2", input: {} })).toBeUndefined();
    expect(await customerPhotoFor({ id: "c3", input: { customerPhoto: true, art: "stick" } })).toBeUndefined();
    expect(store.createSignedUrl).not.toHaveBeenCalled();
    expect(await customerPhotoFor({ id: "gone", input: { customerPhoto: true } })).toBeUndefined();
  });
  it("asked for, has the AI redraw it once, files that in place of the photo sent, and says it is cut", async () => {
    files.set("c4/customer.jpg", jpeg(3000));
    const draw = vi.fn(async () => redrawn);
    expect(await customerPhotoFor({ id: "c4", input: { customerPhoto: true, customerPhotoAi: true } }, draw)).toEqual({ url: "https://store.test/c4/customer-ai.jpg?token=t", cut: true });
    expect(files.has("c4/customer.jpg")).toBe(false);
    expect(files.get("c4/customer-ai.jpg")).toEqual(redrawn.bytes);
    // drawn again (a recut): the redraw already filed is used, not paid for twice
    expect(await customerPhotoFor({ id: "c4", input: { customerPhoto: true, customerPhotoAi: true } }, draw)).toEqual({ url: "https://store.test/c4/customer-ai.jpg?token=t", cut: true });
    expect(draw).toHaveBeenCalledTimes(1);
  });
  it("falls back to the photo as sent when the AI cannot redraw it", async () => {
    files.set("c5/customer.jpg", jpeg(3000));
    const draw = vi.fn(async () => { throw new Error("budget"); });
    const drop = vi.fn(async () => undefined);
    const row = { id: "c5", input: { customerPhoto: true as const, customerPhotoAi: true as const }, hold_id: "h5", held_satang: 800 };
    expect(await customerPhotoFor(row, draw, drop)).toEqual({ url: "https://store.test/c5/customer.jpg?token=t" });
    // not redrawn: its price comes off what the wallet takes (owner, 2026-12-21)
    expect(drop).toHaveBeenCalledWith(row);
  });
  it("takes nothing off when the redraw worked, or when none was asked", async () => {
    files.set("c6/customer.jpg", jpeg(3000));
    const drop = vi.fn(async () => undefined);
    await customerPhotoFor({ id: "c6", input: { customerPhoto: true, customerPhotoAi: true } }, vi.fn(async () => redrawn), drop);
    files.set("c7/customer.jpg", jpeg(3000));
    await customerPhotoFor({ id: "c7", input: { customerPhoto: true } }, vi.fn(async () => redrawn), drop);
    expect(drop).not.toHaveBeenCalled();
  });
});

describe("รูปลูกค้า: what the AI's redraw costs the agent (owner, 2026-12-21: หักจากตัวแทน)", () => {
  it("is the owner's photoPolish price, only when asked", () => {
    expect(photoPolishPrice({ customerPhoto: true, customerPhotoAi: true } as never, DEFAULT_PRICES)).toBe(DEFAULT_PRICES.photoPolish);
    expect(photoPolishPrice({ customerPhoto: true } as never, DEFAULT_PRICES)).toBe(0);
    expect(photoPolishPrice({ customerPhoto: true, customerPhotoAi: true } as never, { ...DEFAULT_PRICES, photoPolish: 450 })).toBe(450);
  });
  it("is on the owner's price list, above what one Gemini picture costs", () => {
    const item = PRICE_ITEMS.find((i) => i.key === "photoPolish");
    expect(item?.group).toBe("picture");
    expect(DEFAULT_PRICES.photoPolish / 100).toBeGreaterThan(item!.costThb);
  });
});
