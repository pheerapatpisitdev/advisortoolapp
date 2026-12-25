import { afterEach, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ gatePage: vi.fn(), requireStaff: vi.fn() }));
vi.mock("@/lib/auth/viewer", () => who);
const { gateLibrary, requireLibrary } = await import("@/lib/web-library/gate");

afterEach(() => { vi.unstubAllEnvs(); who.gatePage.mockReset(); who.requireStaff.mockReset(); });

it("asks for the Super Admin in a production build even with the trial switched on", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("RECRUIT_TEST", "1");
  await gateLibrary();
  await requireLibrary();
  expect(who.gatePage).toHaveBeenCalledWith("/admin/library", "backoffice");
  expect(who.requireStaff).toHaveBeenCalledWith("backoffice");
});
it("asks on the owner's Mac too, unless the trial is on", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("RECRUIT_TEST", "");
  await requireLibrary();
  expect(who.requireStaff).toHaveBeenCalledTimes(1);
  vi.stubEnv("RECRUIT_TEST", "1");
  await requireLibrary();
  expect(who.requireStaff).toHaveBeenCalledTimes(1);
});
