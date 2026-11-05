import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Ledger from "@/app/ledger";

const mock = vi.hoisted(() => ({
  rows: [] as any[],
  save: vi.fn(),
  setError: vi.fn(),
  retry: vi.fn(),
}));
vi.mock("@/app/use-cloud-ledger", () => ({
  useCloudLedger: () => ({
    rows: mock.rows,
    ready: true,
    saving: false,
    refreshing: false,
    error: "",
    save: mock.save,
    setError: mock.setError,
    changeStatus: vi.fn(),
    importRows: vi.fn(),
    refresh: vi.fn(),
  }),
}));
vi.mock("@/app/use-company-links", () => ({
  useCompanyLinks: () => ({
    status: "검색 준비",
    paused: true,
    progress: { total: 0 },
    retry: mock.retry,
  }),
}));

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(globalThis, "fetch").mockRejectedValue(Error("offline"));
  mock.save.mockResolvedValue(true);
  const base = {
    source: "manual",
    company: "샘플",
    position: "개발",
    status: "지원완료",
    appliedAt: "",
    url: "",
    notes: "원래 메모",
    revision: 1,
  };
  mock.rows = [
    {
      ...base,
      applicationId: "1",
      jobplanet: { personalRating: 0, note: "개인 메모" },
    },
    {
      ...base,
      applicationId: "2",
      position: "기획",
      jobplanet: {
        rating: 4.8,
        url: "https://www.jobplanet.co.kr/companies/123",
        state: "ok",
      },
    },
    {
      ...base,
      applicationId: "3",
      company: "다른회사",
      jobplanet: { rating: 3.1, personalRating: 3 },
    },
  ];
});
it("shows separate columns and saves only personal ratings across the same company", async () => {
  render(<Ledger userId="test" />);
  expect(
    screen.getByRole("columnheader", { name: "잡플래닛 별점" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("columnheader", { name: "주관적 별점" }),
  ).toBeInTheDocument();
  expect(screen.getAllByText("4.8")).toHaveLength(2);
  const quickSelect = screen.getAllByLabelText(
    "샘플 주관적 별점 빠른 선택",
  )[0] as HTMLSelectElement;
  expect(
    Array.from(quickSelect.options, (option) => option.textContent),
  ).toEqual(["미평가", "0", "1", "2", "3", "4", "5"]);
  fireEvent.change(screen.getAllByLabelText("샘플 주관적 별점 빠른 선택")[0], {
    target: { value: "2" },
  });
  await waitFor(() => expect(mock.save).toHaveBeenCalledOnce());
  const next = mock.save.mock.calls[0][0];
  expect(next[0].jobplanet).toEqual({ personalRating: 2, note: "개인 메모" });
  expect(next[1].jobplanet).toMatchObject({
    personalRating: 2,
    rating: 4.8,
    url: "https://www.jobplanet.co.kr/companies/123",
  });
  expect(next[2]).toEqual(mock.rows[2]);
  expect(next[0].notes).toBe("원래 메모");
});
it("clears a personal rating while retaining the Jobplanet rating", async () => {
  render(<Ledger userId="test" />);
  fireEvent.change(screen.getAllByLabelText("샘플 주관적 별점 빠른 선택")[0], {
    target: { value: "" },
  });
  await waitFor(() => expect(mock.save).toHaveBeenCalledOnce());
  const next = mock.save.mock.calls[0][0];
  expect(next[0].jobplanet.personalRating).toBeUndefined();
  expect(next[1].jobplanet.rating).toBe(4.8);
});
it("retains the stored rating and displays an error if saving fails", async () => {
  mock.save.mockResolvedValue(false);
  render(<Ledger userId="test" />);
  fireEvent.change(screen.getAllByLabelText("샘플 주관적 별점 빠른 선택")[0], {
    target: { value: "2" },
  });
  await waitFor(() =>
    expect(mock.setError).toHaveBeenCalledWith(
      "주관적 별점을 저장하지 못했습니다. 다시 입력하거나 선택해주세요.",
    ),
  );
  expect(screen.getAllByLabelText("샘플 주관적 별점 빠른 선택")[0]).toHaveValue(
    "0",
  );
});

it("shows no Jobplanet rating after a missing result while preserving a personal rating", () => {
  mock.rows = [
    { ...mock.rows[0], jobplanet: { state: "missing", personalRating: 3 } },
  ];
  render(<Ledger userId="test" />);
  expect(screen.getAllByText("잡플래닛 평점 없음").length).toBeGreaterThan(0);
  expect(screen.getByLabelText("샘플 주관적 별점 빠른 선택")).toHaveValue("3");
});
it("keeps an unsearched company available for linking and displays a zero rating", () => {
  mock.rows = [
    { ...mock.rows[0], jobplanet: undefined },
    { ...mock.rows[2], jobplanet: { state: "ok", rating: 0 } },
  ];
  render(<Ledger userId="test" />);
  expect(
    screen.getByRole("button", { name: "잡플래닛 연결" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "0.0" })).toBeInTheDocument();
  expect(screen.queryByText("잡플래닛 평점 없음")).not.toBeInTheDocument();
});

it("shows the Jobplanet rating with the review count including zero reviews", () => {
  mock.rows = [
    {
      ...mock.rows[0],
      jobplanet: { state: "ok", rating: 3.5, reviewCount: 20 },
    },
    { ...mock.rows[2], jobplanet: { state: "ok", rating: 0, reviewCount: 0 } },
  ];
  render(<Ledger userId="test" />);
  expect(screen.getByRole("button", { name: "3.5/20개" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "0.0/0개" })).toBeInTheDocument();
});

it("starts a targeted rating search from the selected application company", () => {
  render(<Ledger userId="test" />);
  fireEvent.click(screen.getAllByLabelText("샘플 개발 선택")[0]);
  fireEvent.click(
    screen.getAllByRole("button", { name: "선택한 회사 1개 평점 재검색" })[0],
  );
  expect(mock.retry).not.toHaveBeenCalled();
  expect(
    screen.getByRole("dialog", { name: "잡플래닛 검색 시작 확인" }),
  ).toHaveTextContent("1개 회사의 잡플래닛 평점을 검색할까요?");
  fireEvent.click(
    screen.getByRole("button", { name: "검색 시작" }),
  );
  expect(mock.retry).toHaveBeenCalledOnce();
  expect(mock.retry.mock.calls[0][0]).toEqual(["샘플"]);
});

it("cancels the search confirmation without launching a lookup", () => {
  render(<Ledger userId="test" />);
  fireEvent.click(
    screen.getByRole("button", { name: "미연결 회사 평점 검색" }),
  );
  expect(
    screen.getByRole("dialog", { name: "잡플래닛 검색 시작 확인" }),
  ).toBeVisible();
  expect(mock.retry).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  expect(
    screen.queryByRole("dialog", { name: "잡플래닛 검색 시작 확인" }),
  ).not.toBeInTheDocument();
  expect(mock.retry).not.toHaveBeenCalled();
});

it("refreshes previously linked companies with missing review counts once per company", () => {
  mock.rows = [
    ...mock.rows,
    { ...mock.rows[1], applicationId: "4", jobplanet: {
      url: "https://www.jobplanet.co.kr/companies/123", state: "linked",
    } },
    { ...mock.rows[2], applicationId: "5", company: "리뷰 있는 회사", jobplanet: {
      url: "https://www.jobplanet.co.kr/companies/456", state: "ok", rating: 0, reviewCount: 0,
    } },
  ];
  render(<Ledger userId="test" />);
  fireEvent.click(screen.getByRole("button", { name: "연결한 회사 평점·리뷰 수 갱신" }));
  expect(screen.getByRole("dialog", { name: "잡플래닛 검색 시작 확인" }))
    .toHaveTextContent("2개 회사의 잡플래닛 평점을 검색할까요?");
  expect(mock.retry).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "검색 시작" }));
  expect(mock.retry).toHaveBeenCalledWith(expect.arrayContaining(["샘플", "리뷰있는회사"]), "automatic");
  expect(mock.retry.mock.calls[0][0]).toHaveLength(2);
});
