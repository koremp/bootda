// @vitest-environment node
import { beforeEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  resolve: vi.fn(),
  crawl: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: mocks.getUser } }),
}));
vi.mock("@/lib/jobplanet.mjs", () => ({
  resolveCompany: mocks.resolve,
  crawlCompany: mocks.crawl,
}));
beforeEach(() => {
  vi.resetModules();
  mocks.getUser.mockResolvedValue({ data: { user: { id: "route-user" } } });
  mocks.resolve.mockResolvedValue({ state: "blocked" });
});
function request(
  origin = "https://boot-da-good-job.vercel.app",
  body = { company: "샘플" },
) {
  return new Request("https://boot-da-good-job.vercel.app/api/jobplanet", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "X-Boot-Da-Good-Job": "1",
    },
    body: JSON.stringify(body),
  });
}
it("rejects cross-origin requests before checking identity or fetching companies", async () => {
  const { POST } = await import("@/app/api/jobplanet/route");
  expect((await POST(request("https://evil.example"))).status).toBe(403);
  expect(mocks.getUser).not.toHaveBeenCalled();
  expect(mocks.resolve).not.toHaveBeenCalled();
});
it("requires a verified user for automatic company discovery", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  const { POST } = await import("@/app/api/jobplanet/route");
  expect((await POST(request())).status).toBe(401);
  expect(mocks.resolve).not.toHaveBeenCalled();
});
it("throttles repeated queries for the same user and keeps blocked separate from missing", async () => {
  const { POST } = await import("@/app/api/jobplanet/route");
  const first = await POST(request());
  expect(await first.json()).toEqual({ state: "blocked" });
  expect((await POST(request())).status).toBe(429);
  expect(mocks.resolve).toHaveBeenCalledOnce();
});
it("validates malformed request bodies without external calls", async () => {
  const { POST } = await import("@/app/api/jobplanet/route");
  const response = await POST(
    new Request("https://boot-da-good-job.vercel.app/api/jobplanet", {
      method: "POST",
      headers: {
        Origin: "https://boot-da-good-job.vercel.app",
        "Content-Type": "application/json",
        "X-Boot-Da-Good-Job": "1",
      },
      body: "{bad",
    }),
  );
  expect(response.status).toBe(400);
  expect(mocks.resolve).not.toHaveBeenCalled();
});
