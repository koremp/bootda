// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/ledger-filters/route";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), updateUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: mocks }),
}));
const filters = {
  query: "개발",
  filter: "합격",
  dateFrom: "2026-11-01",
  dateTo: "2026-11-03",
};
beforeEach(() => {
  mocks.getUser.mockResolvedValue({
    data: {
      user: {
        id: "a",
        user_metadata: { ledger_filters: filters, name: "keep" },
      },
    },
    error: null,
  });
  mocks.updateUser.mockResolvedValue({ error: null });
});
const request = (body: unknown, origin = "https://example.com") =>
  new Request("https://example.com/api/ledger-filters", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "X-Boot-Da": "1",
    },
    body: JSON.stringify(body),
  });

it("reads account filters without caching and saves only the preferences metadata", async () => {
  const response = await GET();
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ userId: "a", filters });
  const saved = await POST(request({ expectedUserId: "a", filters }));
  expect(saved.status).toBe(200);
  expect(mocks.updateUser).toHaveBeenCalledWith({
    data: { ledger_filters: filters },
  });
});
it("rejects anonymous requests, foreign origins and account changes", async () => {
  expect(
    (
      await POST(
        request({ expectedUserId: "a", filters }, "https://evil.example"),
      )
    ).status,
  ).toBe(403);
  expect((await POST(request({ expectedUserId: "b", filters }))).status).toBe(
    409,
  );
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
  expect((await GET()).status).toBe(401);
  expect((await POST(request({ expectedUserId: "a", filters }))).status).toBe(
    401,
  );
  expect(mocks.updateUser).not.toHaveBeenCalled();
});
it("rejects invalid dates, reversed ranges and oversized strings", async () => {
  for (const patch of [
    { dateFrom: "2026-02-30" },
    { dateFrom: "2026-11-04" },
    { query: "x".repeat(2001) },
  ]) {
    expect(
      (
        await POST(
          request({ expectedUserId: "a", filters: { ...filters, ...patch } }),
        )
      ).status,
    ).toBe(400);
  }
  expect(mocks.updateUser).not.toHaveBeenCalled();
});
it("reports storage failures and allows an account with no saved preference", async () => {
  mocks.updateUser.mockResolvedValue({ error: { message: "failed" } });
  expect((await POST(request({ expectedUserId: "a", filters }))).status).toBe(
    500,
  );
  mocks.getUser.mockResolvedValue({
    data: { user: { id: "a", user_metadata: {} } },
    error: null,
  });
  expect(await (await GET()).json()).toEqual({ userId: "a", filters: null });
});

it("saves platform preferences and rejects invalid platform values", async () => {
  const selected = { ...filters, source: "wanted" };
  expect(
    (await POST(request({ expectedUserId: "a", filters: selected }))).status,
  ).toBe(200);
  expect(mocks.updateUser).toHaveBeenCalledWith({
    data: { ledger_filters: selected },
  });
  expect(
    (
      await POST(
        request({ expectedUserId: "a", filters: { ...filters, source: 123 } }),
      )
    ).status,
  ).toBe(400);
});

it("saves multiple platforms and rejects malformed selections", async () => {
  const selected = { ...filters, sources: ["wanted", "saramin"] };
  expect(
    (await POST(request({ expectedUserId: "a", filters: selected }))).status,
  ).toBe(200);
  expect(mocks.updateUser).toHaveBeenCalledWith({
    data: { ledger_filters: selected },
  });
  for (const sources of ["wanted", [123], [""], Array(101).fill("wanted")]) {
    expect(
      (
        await POST(
          request({ expectedUserId: "a", filters: { ...filters, sources } }),
        )
      ).status,
    ).toBe(400);
  }
});
