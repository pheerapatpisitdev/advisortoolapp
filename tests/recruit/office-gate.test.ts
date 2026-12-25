import { afterEach, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ gatePage: vi.fn(), requireStaff: vi.fn() }));
vi.mock("@/lib/auth/viewer", () => who);
const { gateOffice, requireOffice } = await import("@/lib/recruit/office-gate");

afterEach(() => { vi.unstubAllEnvs(); who.gatePage.mockReset(); who.requireStaff.mockReset(); });

it("asks for the Super Admin in a production build even with the trial switched on", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("RECRUIT_TEST", "1");
  await gateOffice("/admin/library");
  await requireOffice();
  expect(who.gatePage).toHaveBeenCalledWith("/admin/library", "backoffice");
  expect(who.requireStaff).toHaveBeenCalledWith("backoffice");
});
it("asks on the owner's Mac too, unless the trial is on", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("RECRUIT_TEST", "");
  await requireOffice();
  expect(who.requireStaff).toHaveBeenCalledTimes(1);
  vi.stubEnv("RECRUIT_TEST", "1");
  await requireOffice();
  expect(who.requireStaff).toHaveBeenCalledTimes(1);
});
