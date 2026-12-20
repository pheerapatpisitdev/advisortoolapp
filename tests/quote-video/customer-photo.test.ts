import { describe, expect, it, vi } from "vitest";
import { CUSTOMER_PHOTO_MAX, PHOTO_BAD, PHOTO_BIG, readCustomerPhoto } from "@/lib/quote-video/customer-photo";

const createSignedUrl = vi.fn(async (path: string) => (path.startsWith("gone/")
  ? { data: null, error: { message: "Object not found" } }
  : { data: { signedUrl: `https://store.test/${path}?token=t` }, error: null }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ storage: { from: () => ({ createSignedUrl }) } }) }));
const { customerPhotoLink } = await import("@/lib/quote-video/make");

const jpeg = (n: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n - 6, 7), Buffer.from([0xff, 0xd9])]);
const url = (b: Buffer) => `data:image/jpeg;base64,${b.toString("base64")}`;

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

describe("รูปลูกค้า: the link the render gets", () => {
  it("links the clip's own photo for the card", async () => {
    expect(await customerPhotoLink({ id: "c1", input: { customerPhoto: true } })).toBe("https://store.test/c1/customer.jpg?token=t");
  });
  it("gives none without one, for แอนิเมชันแบบใหม่, or once it is deleted (the portrait is drawn)", async () => {
    createSignedUrl.mockClear();
    expect(await customerPhotoLink({ id: "c2", input: {} })).toBeUndefined();
    expect(await customerPhotoLink({ id: "c3", input: { customerPhoto: true, art: "stick" } })).toBeUndefined();
    expect(createSignedUrl).not.toHaveBeenCalled();
    expect(await customerPhotoLink({ id: "gone", input: { customerPhoto: true } })).toBeUndefined();
  });
});
