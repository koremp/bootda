import { it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCompanyLinks } from "@/app/use-company-links";
vi.mock("@/lib/jobplanet-browser", () => ({ lookupJobplanet: vi.fn() }));
import { lookupJobplanet } from "@/lib/jobplanet-browser";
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
it("queries each company once and applies the match to all applications", async () => {
  vi.useFakeTimers();
  const fetch = vi.mocked(lookupJobplanet).mockResolvedValue({
      state: "ok",
      matched: true,
      url: "https://www.jobplanet.co.kr/companies/123",
      rating: 4.1,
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
    save.mock.calls[0][0].every((row: any) =>
      row.jobplanet.url.endsWith("/123"),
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
