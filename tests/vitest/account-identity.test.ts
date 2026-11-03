// @vitest-environment node
import { beforeEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: mocks.getUser } }),
}));
vi.mock("@/lib/supabase/config", () => ({
  supabaseConfig: () => ({ url: "https://example.supabase.co", key: "do-not-return" }),
}));
beforeEach(() => mocks.getUser.mockReset());
it("returns verified account and public database identity without credentials", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "user-a", email: "a@example.test" } }, error: null });
  const { GET } = await import("@/app/api/account/route");
  const response = await GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ userId: "user-a", email: "a@example.test", databaseUrl: "https://example.supabase.co" });
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("does not disclose account or database identity without verified authentication", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("expired") });
  const { GET } = await import("@/app/api/account/route");
  const response = await GET();
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "웹앱에 로그인해주세요." });
});
