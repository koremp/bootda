// @vitest-environment node
import { it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ claims: vi.fn() }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims: mocks.claims } }),
}));
vi.mock("@/lib/supabase/config", () => ({
  supabaseConfig: () => ({
    url: "https://example.supabase.co",
    key: "test-publishable-key",
  }),
}));
it("redirects unauthenticated page requests before loading UI can stream", async () => {
  mocks.claims.mockResolvedValue({ data: null, error: null });
  const { proxy } = await import("@/proxy");
  for (const path of ["/", "/kanban"]) {
    const response = await proxy(
      new NextRequest("https://boot-da.vercel.app" + path),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://boot-da.vercel.app" + (path === "/" ? "/intro" : "/login"),
    );
    expect(response.headers.get("cache-control")).toContain("no-store");
  }
});
it("keeps authenticated requests and API requests on their normal paths", async () => {
  const { proxy } = await import("@/proxy");
  mocks.claims.mockResolvedValue({
    data: { claims: { sub: "test-user" } },
    error: null,
  });
  expect(
    (await proxy(new NextRequest("https://boot-da.vercel.app/"))).status,
  ).toBe(200);
  expect(
    (await proxy(new NextRequest("https://boot-da.vercel.app/kanban"))).status,
  ).toBe(200);
  mocks.claims.mockResolvedValue({ data: null, error: null });
  expect(
    (
      await proxy(
        new NextRequest("https://boot-da.vercel.app/api/applications"),
      )
    ).headers.get("location"),
  ).toBeNull();
});
it("keeps the intro public and sends invalid home sessions to the intro", async () => {
  const { proxy } = await import("@/proxy");
  mocks.claims.mockResolvedValue({
    data: null,
    error: new Error("Expired session"),
  });
  expect(
    (await proxy(new NextRequest("https://boot-da.vercel.app/"))).headers.get(
      "location",
    ),
  ).toBe("https://boot-da.vercel.app/intro");
  expect(
    (
      await proxy(new NextRequest("https://boot-da.vercel.app/intro"))
    ).headers.get("location"),
  ).toBeNull();
});
