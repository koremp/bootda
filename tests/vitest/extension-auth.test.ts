// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  extensionFlowCookie,
  extensionReturnUrl,
  extensionOrigin,
} from "@/lib/extension-auth";
const mocks = vi.hoisted(() => ({
  values: new Map<string, string>(),
  set: vi.fn(),
  oauth: vi.fn(),
  exchange: vi.fn(),
  imports: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => ({ value: mocks.values.get(name) }),
    set: mocks.set,
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signInWithOAuth: mocks.oauth,
      exchangeCodeForSession: mocks.exchange,
    },
  }),
}));
vi.mock("@/app/api/applications/route", () => ({ POST: mocks.imports }));
const origin = "https://boot-da.vercel.app";
const returnUrl = "https://" + "a".repeat(32) + ".chromiumapp.org/callback";
const state = "12345678-1234-4234-8234-123456789abc";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.values.clear();
  mocks.oauth.mockResolvedValue({
    data: { url: "https://example.supabase.co/auth/v1/authorize" },
    error: null,
  });
  mocks.exchange.mockResolvedValue({ error: null });
  mocks.imports.mockResolvedValue(Response.json({ ok: true }));
});
it("allows only exact Chrome identity callbacks and extension origins", () => {
  expect(extensionReturnUrl(returnUrl)?.href).toBe(returnUrl);
  for (const value of [
    returnUrl + "?evil=1",
    returnUrl.replace("https:", "http:"),
    returnUrl.replace("chromiumapp.org", "chromiumapp.org.evil.test"),
    "https://evil.test/",
  ])
    expect(extensionReturnUrl(value)).toBeNull();
  expect(extensionOrigin("chrome-extension://" + "a".repeat(32))).toBe(true);
  expect(extensionOrigin("https://" + "a".repeat(32))).toBe(false);
});
it("starts Google PKCE on the current app origin and stores a short-lived HTTP-only return context", async () => {
  const { GET } = await import("@/app/auth/extension/route");
  const response = await GET(
    new NextRequest(
      origin +
        "/auth/extension?" +
        new URLSearchParams({ return_url: returnUrl, state }),
    ),
  );
  expect(response.status).toBe(307);
  expect(mocks.oauth).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "google",
      options: expect.objectContaining({
        redirectTo: origin + "/auth/extension/callback",
        queryParams: { scope: "openid email", prompt: "select_account" },
      }),
    }),
  );
  expect(mocks.set).toHaveBeenCalledWith(
    extensionFlowCookie,
    expect.any(String),
    expect.objectContaining({ httpOnly: true, secure: true, maxAge: 600 }),
  );
});
it("refuses malicious return URLs before starting OAuth", async () => {
  const { GET } = await import("@/app/auth/extension/route");
  expect(
    (
      await GET(
        new NextRequest(
          origin +
            "/auth/extension?return_url=https://evil.test&state=" +
            state,
        ),
      )
    ).status,
  ).toBe(400);
  expect(mocks.oauth).not.toHaveBeenCalled();
});
it("exchanges code server-side and returns only completion and state to Chrome", async () => {
  mocks.values.set(
    extensionFlowCookie,
    JSON.stringify({ returnUrl, state, at: Date.now() }),
  );
  const { GET } = await import("@/app/auth/extension/callback/route");
  const response = await GET(
    new NextRequest(origin + "/auth/extension/callback?code=private-code"),
  );
  expect(mocks.exchange).toHaveBeenCalledWith("private-code");
  const result = new URL(response.headers.get("location")!);
  expect(result.origin).toBe(new URL(returnUrl).origin);
  expect([...result.searchParams.keys()].sort()).toEqual(["ok", "state"]);
  expect(result.searchParams.get("state")).toBe(state);
  expect(mocks.set).toHaveBeenCalledWith(
    extensionFlowCookie,
    "",
    expect.objectContaining({ maxAge: 0 }),
  );
});
it("rejects expired callbacks and returns provider failures without leaking error details", async () => {
  const { GET } = await import("@/app/auth/extension/callback/route");
  mocks.values.set(
    extensionFlowCookie,
    JSON.stringify({ returnUrl, state, at: Date.now() - 700000 }),
  );
  expect(
    (await GET(new NextRequest(origin + "/auth/extension/callback?code=x")))
      .status,
  ).toBe(400);
  expect(mocks.exchange).not.toHaveBeenCalled();
  mocks.values.set(
    extensionFlowCookie,
    JSON.stringify({ returnUrl, state, at: Date.now() }),
  );
  mocks.exchange.mockResolvedValue({ error: { message: "private error" } });
  const response = await GET(
    new NextRequest(origin + "/auth/extension/callback?code=x"),
  );
  expect(response.headers.get("location")).toContain("error=callback");
  expect(response.headers.get("location")).not.toContain("private");
});
it.each(["X-Boot-Da", "X-Boot-Da-Good-Job"])("extension import bridge preserves identity checks with %s", async (headerName) => {
  const { POST } = await import("@/app/api/extension/applications/route");
  const body = {
    mode: "import",
    fromExtension: true,
    expectedUserId: "user-a",
    records: [],
  };
  const request = (source: string, data = body) =>
    new Request(origin + "/api/extension/applications", {
      method: "POST",
      headers: {
        Origin: source,
        "Content-Type": "application/json",
        [headerName]: "1",
      },
      body: JSON.stringify(data),
    });
  expect((await POST(request("https://evil.test"))).status).toBe(403);
  expect(
    (
      await POST(
        request("chrome-extension://" + "a".repeat(32), {
          ...body,
          mode: "mutate",
        }),
      )
    ).status,
  ).toBe(400);
  expect(mocks.imports).not.toHaveBeenCalled();
  await POST(request("chrome-extension://" + "a".repeat(32)));
  const forwarded = mocks.imports.mock.calls[0][0] as Request;
  expect(forwarded.headers.get("origin")).toBe(origin);
  expect(await forwarded.json()).toEqual(body);
});
