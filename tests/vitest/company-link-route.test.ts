// @vitest-environment node
import { beforeEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  range: vi.fn(),
  rpc: vi.fn(),
  eq: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const query: any = {
      select: () => query,
      eq: (...args: any[]) => {
        mocks.eq(...args);
        return query;
      },
      order: () => query,
      range: mocks.range,
    };
    return {
      auth: { getUser: mocks.getUser },
      from: () => query,
      rpc: mocks.rpc,
    };
  },
}));
beforeEach(() => {
  mocks.getUser.mockResolvedValue({
    data: { user: { id: "user-a" } },
    error: null,
  });
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.range.mockResolvedValue({
    error: null,
    data: [
      {
        record_key: "a".repeat(64),
        revision: 2,
        data: {
          source: "manual",
          applicationId: "1",
          company: "샘플(주)",
          position: "개발",
          status: "면접예정",
          notes: "keep",
          jobplanet: {
            note: "my review",
            rating: 1,
            url: "https://www.jobplanet.co.kr/companies/999",
          },
        },
      },
      {
        record_key: "b".repeat(64),
        revision: 3,
        data: {
          source: "manual",
          applicationId: "2",
          company: "주식회사 샘플",
          position: "디자인",
          status: "합격",
          notes: "keep2",
        },
      },
      {
        record_key: "c".repeat(64),
        revision: 1,
        data: {
          source: "manual",
          applicationId: "3",
          company: "다른회사",
          position: "개발",
          status: "지원완료",
        },
      },
    ],
  });
});
function request(body: any, origin = "https://boot-da.vercel.app") {
  return new Request("https://boot-da.vercel.app/api/company-link", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "X-Boot-Da": "1",
    },
    body: JSON.stringify(body),
  });
}
it.each([1020, 0])("saves the company page rating and %i reviews for every matching application", async (reviewCount) => {
  const { POST } = await import("@/app/api/company-link/route");
  const response = await POST(request({
    company: "샘플", expectedUserId: "user-a",
    url: "https://www.jobplanet.co.kr/companies/123", rating: 0, reviewCount,
  }));
  expect(response.status).toBe(200);
  const actions = mocks.rpc.mock.calls[0][1].p_rows;
  expect(actions).toHaveLength(2);
  for (const action of actions) expect(action.data.jobplanet).toMatchObject({
    state: "ok", rating: 0, reviewCount, checkedAt: expect.any(String),
  });
});
it("rejects invalid review counts without saving", async () => {
  const { POST } = await import("@/app/api/company-link/route");
  const response = await POST(request({
    company: "샘플", expectedUserId: "user-a",
    url: "https://www.jobplanet.co.kr/companies/123", rating: 4, reviewCount: -1,
  }));
  expect(response.status).toBe(400);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("links all dates and positions in the same company while preserving notes and status", async () => {
  const { POST } = await import("@/app/api/company-link/route");
  const response = await POST(
    request({
      company: "샘플",
      expectedUserId: "user-a",
      url: "https://www.jobplanet.co.kr/companies/123/reviews/name",
    }),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    matchedRows: 2,
    userId: "user-a",
  });
  expect(mocks.eq).toHaveBeenCalledWith("user_id", "user-a");
  const actions = mocks.rpc.mock.calls[0][1].p_rows;
  expect(actions).toHaveLength(2);
  expect(actions[0]).toMatchObject({
    revision: 2,
    previousKey: "a".repeat(64),
    data: {
      status: "면접예정",
      notes: "keep",
      jobplanet: {
        url: "https://www.jobplanet.co.kr/companies/123",
        state: "linked",
        note: "my review",
      },
    },
  });
  expect(actions[0].data.jobplanet.rating).toBeUndefined();
});
it("rejects account switches and cross-origin submissions without writing", async () => {
  const { POST } = await import("@/app/api/company-link/route");
  expect(
    (
      await POST(
        request({
          company: "샘플",
          expectedUserId: "user-b",
          url: "https://www.jobplanet.co.kr/companies/1",
        }),
      )
    ).status,
  ).toBe(409);
  expect((await POST(request({}, "https://evil.example"))).status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("does not create a fake company if the target record has disappeared", async () => {
  const { POST } = await import("@/app/api/company-link/route");
  expect(
    (
      await POST(
        request({
          company: "없는회사",
          expectedUserId: "user-a",
          url: "https://www.jobplanet.co.kr/companies/1",
        }),
      )
    ).status,
  ).toBe(404);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("rejects offsite company URLs and anonymous users", async () => {
  const { POST } = await import("@/app/api/company-link/route");
  expect(
    (
      await POST(
        request({
          company: "샘플",
          expectedUserId: "user-a",
          url: "https://evil.example/companies/1",
        }),
      )
    ).status,
  ).toBe(400);
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  expect((await POST(request({}))).status).toBe(401);
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("preserves ratings and their actual lookup timestamp when relinking the same company id", async () => {
  mocks.range.mockResolvedValue({
    error: null,
    data: [
      {
        record_key: "d".repeat(64),
        revision: 1,
        data: {
          source: "manual",
          applicationId: "4",
          company: "샘플",
          position: "개발",
          status: "지원완료",
          notes: "keep",
          jobplanet: {
            url: "https://www.jobplanet.co.kr/companies/123/reviews/name",
            rating: 4.1,
            reviewCount: 100,
            checkedAt: "2026-11-01T00:00:00.000Z",
            state: "ok",
          },
        },
      },
    ],
  });
  const { POST } = await import("@/app/api/company-link/route");
  const response = await POST(
    request({
      company: "샘플",
      expectedUserId: "user-a",
      url: "https://www.jobplanet.co.kr/companies/123",
    }),
  );
  expect(response.status).toBe(200);
  expect(mocks.rpc.mock.calls[0][1].p_rows[0].data.jobplanet).toMatchObject({
    rating: 4.1,
    reviewCount: 100,
    checkedAt: "2026-11-01T00:00:00.000Z",
    state: "ok",
    url: "https://www.jobplanet.co.kr/companies/123",
  });
});
