import { it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { companyKey } from "@/lib/career.mjs";
import { useCompanyLinks } from "@/app/use-company-links";
vi.mock("@/lib/jobplanet-browser", () => ({
  lookupJobplanet: vi.fn(),
  publishJobplanetProgress: vi.fn(),
}));
import {
  lookupJobplanet,
  publishJobplanetProgress,
} from "@/lib/jobplanet-browser";
const rows = [
  {
    company: "자동연결샘플",
    position: "개발",
    source: "manual",
    applicationId: "1",
    status: "지원완료",
    appliedAt: "",
    url: "",
    notes: "",
    revision: 1,
  },
  {
    company: "자동연결샘플",
    position: "디자인",
    source: "manual",
    applicationId: "2",
    status: "지원완료",
    appliedAt: "",
    url: "",
    notes: "",
    revision: 1,
  },
];
it("finishes all automatic searches before selecting deferred companies in order", async () => {
  vi.useFakeTimers();
  const fetch = vi.mocked(lookupJobplanet)
    .mockResolvedValueOnce({ state: "deferred" })
    .mockResolvedValueOnce({ state: "ok", matched: true, rating: 4, url: "https://www.jobplanet.co.kr/companies/2" })
    .mockResolvedValueOnce({ state: "deferred" })
    .mockResolvedValueOnce({ state: "missing" })
    .mockResolvedValueOnce({ state: "missing" });
  const companies = [rows[0], { ...rows[0], company: "두번째", applicationId: "3" }, { ...rows[0], company: "세번째", applicationId: "4" }];
  const save = vi.fn(async () => true);
  const { result } = renderHook(() => useCompanyLinks(companies, true, false, save));
  act(() => result.current.retry());
  for (let i = 0; i < 5; i++) {
    await act(async () => { await vi.advanceTimersByTimeAsync(1300); });
    if (i === 0) {
      expect(save).not.toHaveBeenCalled();
      expect(result.current.progress.completed).toBe(0);
    }
    expect(result.current.progress).toMatchObject([
      { automaticCompleted: 0, manualRemaining: 1 },
      { automaticCompleted: 1, manualRemaining: 1 },
      { automaticCompleted: 1, manualRemaining: 2 },
      { automaticCompleted: 1, manualRemaining: 1 },
      { automaticCompleted: 1, manualRemaining: 0 },
    ][i]);
  }
  expect(fetch.mock.calls.map(([input]) => [input.company, input.mode])).toEqual([
    [companies[0].company, "automatic"],
    [companies[1].company, "automatic"],
    [companies[2].company, "automatic"],
    [companies[0].company, "manual"],
    [companies[2].company, "manual"],
  ]);
  expect(save).toHaveBeenCalledTimes(3);
  expect(result.current.progress.completed).toBe(3);
  expect(result.current.progress.linkedCompleted).toBe(1);
  expect(result.current.progress.automaticChecked).toBe(3);
  expect(fetch.mock.calls[3][0].progress).toMatchObject({ phase: "manual", automaticChecked: 3, total: 3 });
  expect(result.current.paused).toBe(true);
});
it("starts direct selection without automatic discovery and tracks remaining choices", async () => {
  vi.useFakeTimers();
  vi.mocked(lookupJobplanet).mockResolvedValue({ state: "ok", matched: true, rating: 4, url: "https://www.jobplanet.co.kr/companies/1" });
  const { result } = renderHook(() => useCompanyLinks(rows, true, false, vi.fn(async () => true)));
  act(() => result.current.retry(undefined, "direct"));
  expect(result.current.progress).toMatchObject({ phase: "manual", directSelection: true, manualRemaining: 1 });
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  expect(lookupJobplanet).toHaveBeenCalledWith(expect.objectContaining({ mode: "direct" }));
  expect(result.current.progress).toMatchObject({ automaticChecked: 0, automaticCompleted: 0, linkedCompleted: 1, manualRemaining: 0 });
});

it("queries each company once and applies the match to all applications", async () => {
  vi.useFakeTimers();
  const fetch = vi.mocked(lookupJobplanet).mockResolvedValue({
      state: "ok",
      matched: true,
      url: "https://www.jobplanet.co.kr/companies/123",
      rating: 4.1,
      reviewCount: 20,
    }),
    save = vi.fn(async (_rows: any[]) => true);
  const { result } = renderHook(() => useCompanyLinks(rows, true, false, save));
  act(() => result.current.retry());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1300);
  });
  expect(fetch).toHaveBeenCalledOnce();
  expect(save).toHaveBeenCalledOnce();
  expect(
    save.mock.calls[0][0].every(
      (row: any) =>
        row.jobplanet.url.endsWith("/123") && row.jobplanet.reviewCount === 20,
    ),
  ).toBe(true);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(fetch).toHaveBeenCalledOnce();
});
it("halts on blocked discovery without marking companies absent or saving", async () => {
  vi.useFakeTimers();
  vi.mocked(lookupJobplanet).mockResolvedValue({ state: "blocked" });
  const save = vi.fn(async (_rows: any[]) => true);
  const { result } = renderHook(() => useCompanyLinks(rows, true, false, save));
  act(() => result.current.retry());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1300);
  });
  expect(result.current.paused).toBe(true);
  expect(result.current.loading).toBe(false);
  expect(save).not.toHaveBeenCalled();
});
it("cancels queued work when the page unmounts", async () => {
  vi.useFakeTimers();
  const fetch = vi.mocked(lookupJobplanet);
  const { unmount } = renderHook(() =>
    useCompanyLinks(
      rows,
      true,
      false,
      vi.fn(async () => true),
    ),
  );
  unmount();
  await vi.advanceTimersByTimeAsync(2000);
  expect(fetch).not.toHaveBeenCalled();
});

it("preserves a personal rating saved while Jobplanet selection is pending", async () => {
  vi.useFakeTimers();
  let select!: (value: any) => void;
  vi.mocked(lookupJobplanet).mockImplementation(
    () =>
      new Promise((resolve) => {
        select = resolve;
      }),
  );
  const save = vi.fn(async (_rows: any[]) => true);
  const { result, rerender } = renderHook(
    ({ current, saving }) => useCompanyLinks(current, true, saving, save),
    { initialProps: { current: rows as any[], saving: false } },
  );
  act(() => result.current.retry());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1300);
  });
  const current = rows.map((row) => ({
    ...row,
    jobplanet: { personalRating: 2.5, state: "unlinked" },
  }));
  rerender({ current, saving: true });
  rerender({ current, saving: false });
  await act(async () =>
    select({
      state: "ok",
      matched: true,
      rating: 4.8,
      url: "https://www.jobplanet.co.kr/companies/123",
    }),
  );
  expect(save).toHaveBeenCalledOnce();
  expect(
    save.mock.calls[0][0].every(
      (row: any) =>
        row.jobplanet.personalRating === 2.5 && row.jobplanet.rating === 4.8,
    ),
  ).toBe(true);
});

it("counts distinct companies and advances only after successful storage", async () => {
  vi.useFakeTimers();
  let resolveSelection!: (result: any) => void;
  vi.mocked(lookupJobplanet).mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveSelection = resolve;
      }),
  );
  const save = vi.fn(async () => true);
  const companies = [
    ...rows,
    { ...rows[0], company: "두번째 회사", applicationId: "3" },
  ];
  const { result } = renderHook(() =>
    useCompanyLinks(companies, true, false, save),
  );
  act(() => result.current.retry());
  expect(result.current.progress).toMatchObject({ total: 2, completed: 0 });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1300);
  });
  expect(result.current.progress.current).toBe(1);
  expect(lookupJobplanet).toHaveBeenLastCalledWith(
    expect.objectContaining({
      progress: expect.objectContaining({ total: 2, completed: 0, current: 1 }),
    }),
  );
  await act(async () => resolveSelection({ state: "missing" }));
  expect(result.current.progress.completed).toBe(1);
  expect(publishJobplanetProgress).toHaveBeenLastCalledWith(
    expect.objectContaining({ total: 2, completed: 1 }),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1300);
  });
  expect(result.current.progress.current).toBe(2);
  save.mockResolvedValue(false);
  await act(async () => resolveSelection({ state: "missing" }));
  expect(result.current.progress.completed).toBe(1);
  expect(result.current.paused).toBe(true);
});

it("passes only the current company's saved original posting URLs", async () => {
  vi.useFakeTimers();
  vi.mocked(lookupJobplanet).mockImplementation(() => new Promise(() => {}));
  const current = [
    { ...rows[0], url: "https://www.saramin.co.kr/jobs/123" },
    { ...rows[1], url: "https://www.wanted.co.kr/wd/456" },
    {
      ...rows[0],
      company: "다른 회사",
      applicationId: "3",
      url: "https://www.wanted.co.kr/wd/999",
    },
  ];
  const { result } = renderHook(() =>
    useCompanyLinks(
      current,
      true,
      false,
      vi.fn(async () => true),
    ),
  );
  act(() => result.current.retry());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1300);
  });
  expect(lookupJobplanet).toHaveBeenLastCalledWith(
    expect.objectContaining({
      postings: [
        { title: "개발", url: "https://www.saramin.co.kr/jobs/123" },
        { title: "디자인", url: "https://www.wanted.co.kr/wd/456" },
      ],
    }),
  );
});

it("refreshes only selected companies including linked rows and preserves personal data", async () => {
  vi.useFakeTimers();
  vi.mocked(lookupJobplanet).mockResolvedValue({
    state: "ok",
    matched: true,
    rating: 3.5,
    reviewCount: 20,
    url: "https://www.jobplanet.co.kr/companies/222",
  });
  const current = [
    {
      ...rows[0],
      jobplanet: {
        state: "ok",
        rating: 4.8,
        reviewCount: 10,
        url: "https://www.jobplanet.co.kr/companies/111",
        personalRating: 2,
        note: "메모",
      },
    },
    { ...rows[1], jobplanet: { state: "missing", personalRating: 3 } },
    { ...rows[0], company: "검색 제외 회사", applicationId: "3" },
  ];
  const save = vi.fn(async (_rows: any[]) => true);
  const { result } = renderHook(() =>
    useCompanyLinks(current, true, false, save),
  );
  act(() =>
    result.current.retry([
      companyKey(rows[0].company),
      companyKey(rows[1].company),
    ]),
  );
  expect(result.current.progress.total).toBe(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1300);
  });
  expect(lookupJobplanet).toHaveBeenCalledOnce();
  const saved = save.mock.calls[0][0];
  expect(saved[0].jobplanet).toMatchObject({
    rating: 3.5,
    reviewCount: 20,
    url: "https://www.jobplanet.co.kr/companies/222",
    personalRating: 2,
    note: "메모",
  });
  expect(saved[1].jobplanet).toMatchObject({ rating: 3.5, personalRating: 3 });
  expect(saved[2]).toEqual(current[2]);
  expect(result.current.progress.completed).toBe(1);
  expect(result.current.paused).toBe(true);
});
it("does not search every company when the explicit selection is empty", async () => {
  vi.useFakeTimers();
  const { result } = renderHook(() =>
    useCompanyLinks(
      rows,
      true,
      false,
      vi.fn(async () => true),
    ),
  );
  act(() => result.current.retry([]));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(lookupJobplanet).not.toHaveBeenCalled();
  expect(result.current.progress.total).toBe(0);
  expect(result.current.progress).toMatchObject({ automaticCompleted: 0, manualRemaining: 0 });
});
