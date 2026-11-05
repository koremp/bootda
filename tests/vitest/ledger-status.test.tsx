import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import Ledger from "@/app/ledger";

const mock = vi.hoisted(() => ({
  save: vi.fn(),
  changeStatus: vi.fn(),
  saving: false,
  error: "",
  rows: [
    {
      source: "manual",
      applicationId: "1",
      company: "가회사",
      position: "개발",
      status: "합격",
      appliedAt: "",
      notes: "원래 메모",
      url: "",
      revision: 1,
    },
    {
      source: "manual",
      applicationId: "2",
      company: "나회사",
      position: "개발",
      status: "지원완료",
      appliedAt: "",
      notes: "",
      url: "",
      revision: 2,
    },
    {
      source: "manual",
      applicationId: "3",
      company: "다회사",
      position: "기획",
      status: "면접예정",
      appliedAt: "",
      notes: "",
      url: "",
      revision: 3,
    },
  ],
}));
vi.mock("@/app/use-cloud-ledger", () => ({
  useCloudLedger: () => ({
    rows: mock.rows,
    ready: true,
    saving: mock.saving,
    refreshing: false,
    error: mock.error,
    setError: vi.fn(),
    save: mock.save,
    changeStatus: mock.changeStatus,
    importRows: vi.fn(),
    refresh: vi.fn(),
  }),
}));
vi.mock("@/app/use-company-links", () => ({
  useCompanyLinks: () => ({ status: "" }),
}));
function selectFilterDate(label: string, date: string) {
  const [year, month, day] = date.split("-").map(Number);
  fireEvent.click(screen.getByRole("button", { name: label }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(
    within(dialog).getByRole("combobox", { name: "연도 선택" }),
    { target: { value: String(year) } },
  );
  fireEvent.change(within(dialog).getByRole("combobox", { name: "월 선택" }), {
    target: { value: String(month - 1) },
  });
  fireEvent.click(
    within(dialog).getByRole("button", {
      name: new RegExp(`${year}년 ${month}월 ${day}일`),
    }),
  );
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
  mock.save.mockResolvedValue(true);
  mock.saving = false;
  mock.error = "";
});

it("opens summary filters and returns to all records or company view", () => {
  const original = mock.rows;
  mock.rows = original.map((row, index) => ({
    ...row,
    status:
      index === 0
        ? "서류 불합격"
        : index === 1
          ? "1차 면접 불합격"
          : "면접예정",
  }));
  try {
    render(<Ledger userId="test" />);
    fireEvent.change(screen.getByLabelText("상태 필터"), {
      target: { value: "면접예정" },
    });
    fireEvent.click(screen.getByRole("button", { name: "불합격 보기" }));
    expect(screen.getByLabelText("상태 필터")).toHaveValue("불합격 전체");
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(
      screen.queryByRole("button", { name: "다회사 편집" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "전체 지원 보기" }));
    expect(screen.getAllByRole("row")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "지원한 회사 보기" }));
    expect(
      screen.getByRole("button", { name: "지원한 회사 보기" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "전체 지원 보기" }),
    ).toHaveAttribute("aria-pressed", "false");
  } finally {
    mock.rows = original;
  }
});

it("filters repeated companies using all records and resets the condition", async () => {
  mock.rows.push({
    ...mock.rows[0],
    applicationId: "repeat",
    source: "wanted",
    status: "지원완료",
  });
  try {
    render(<Ledger userId="test" />);
    fireEvent.click(screen.getByLabelText("여러 번 지원한 회사만"));
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(
      screen.queryByRole("button", { name: "나회사 편집" }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("상태 필터"), {
      target: { value: "합격" },
    });
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "가회사 편집" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "필터 초기화" }));
    expect(screen.getByLabelText("여러 번 지원한 회사만")).not.toBeChecked();
    expect(screen.getAllByRole("row")).toHaveLength(5);
  } finally {
    mock.rows.pop();
  }
});

it("saves account filters and restores them in another browser with no local cache", async () => {
  let saved: unknown = null;
  vi.mocked(fetch).mockImplementation(async (_url, options) => {
    if (options?.method === "POST")
      saved = JSON.parse(String(options.body)).filters;
    return Response.json({ userId: "test", filters: saved });
  });
  const view = render(<Ledger userId="test" />);
  await screen.findByText(
    "현재 조건을 계정에 저장하면 다른 기기에서도 사용할 수 있습니다.",
  );
  fireEvent.change(screen.getByLabelText("검색"), {
    target: { value: "가회사" },
  });
  fireEvent.change(screen.getByLabelText("상태 필터"), {
    target: { value: "합격" },
  });
  selectFilterDate("지원일 시작", "2026-11-01");
  fireEvent.click(screen.getByRole("button", { name: "계정에 필터 저장" }));
  await screen.findByText(
    "계정에 필터를 저장했습니다. 다른 기기에서 접속하면 적용됩니다.",
  );
  expect(saved).toEqual({
    query: "가회사",
    filter: "합격",
    dateFrom: "2026-11-01",
    dateTo: "",
  });
  view.unmount();
  localStorage.clear();
  render(<Ledger userId="test" board />);
  await screen.findByText("계정에 저장된 필터를 적용했습니다.");
  expect(screen.getByLabelText("검색")).toHaveValue("가회사");
  expect(screen.getByLabelText("상태 필터")).toHaveValue("합격");
  expect(screen.getByLabelText("지원일 시작")).toHaveTextContent("2026.11.01");
});

it("preserves edits made while account filters load and reports failed saves", async () => {
  let resolve!: (response: Response) => void;
  vi.mocked(fetch).mockImplementationOnce(
    () =>
      new Promise<Response>((done) => {
        resolve = done;
      }),
  );
  render(<Ledger userId="test" />);
  fireEvent.change(screen.getByLabelText("검색"), {
    target: { value: "나회사" },
  });
  resolve(
    Response.json({
      userId: "test",
      filters: { query: "가회사", filter: "", dateFrom: "", dateTo: "" },
    }),
  );
  await waitFor(() =>
    expect(screen.getByText("검색 결과 총 1건")).toBeInTheDocument(),
  );
  expect(screen.getByLabelText("검색")).toHaveValue("나회사");
  fireEvent.click(screen.getByRole("button", { name: "계정에 필터 저장" }));
  await screen.findByText("offline");
  expect(screen.getByLabelText("검색")).toHaveValue("나회사");
  expect(
    screen.getByRole("button", { name: "계정에 필터 저장" }),
  ).toBeEnabled();
});

it("separates rejected interviews from active interviews and filters all rejections", () => {
  const original = mock.rows;
  mock.rows = original.map((row, i) => ({
    ...row,
    status: ["1차 면접 불합격", "컬쳐핏 면접 불합격", "2차 면접 결과 대기"][i],
  }));
  try {
    render(<Ledger userId="interview-test" board />);
    const rejected = screen
      .getByRole("heading", { name: /^불합격\s*2$/ })
      .closest("section")!;
    expect(within(rejected).getByText("가회사")).toBeInTheDocument();
    expect(within(rejected).getByText("나회사")).toBeInTheDocument();
    const active = screen
      .getByRole("heading", { name: /^면접 진행\s*1$/ })
      .closest("section")!;
    expect(within(active).getByText("다회사")).toBeInTheDocument();
    expect(screen.getByLabelText("다회사 지원 상태")).toHaveValue(
      "2차 면접 결과 대기",
    );
    fireEvent.change(screen.getByLabelText("다회사 지원 상태"), {
      target: { value: "2차 면접 불합격" },
    });
    expect(mock.changeStatus).toHaveBeenCalledWith(
      JSON.stringify(["manual", "3"]),
      "2차 면접 불합격",
    );
    fireEvent.change(screen.getByLabelText("상태 필터"), {
      target: { value: "불합격 전체" },
    });
    expect(screen.getByText("검색 결과 총 2건")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("상태 필터"), {
      target: { value: "면접 진행 전체" },
    });
    expect(screen.getByText("검색 결과 총 1건")).toBeInTheDocument();
  } finally {
    mock.rows = original;
  }
});

it("filters inclusive application dates, restores search conditions and isolates accounts", async () => {
  const original = mock.rows;
  mock.rows = original.map((row, i) => ({
    ...row,
    appliedAt: ["2026-11-01", "2026-11-03", ""][i],
  }));
  try {
    const view = render(<Ledger userId="date-test" />);
    expect(screen.getByText("검색 결과 총 3건")).toBeInTheDocument();
    selectFilterDate("지원일 시작", "2026-11-01");
    selectFilterDate("지원일 종료", "2026-11-03");
    expect(screen.getByText("검색 결과 총 2건")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("검색"), {
      target: { value: "가회사" },
    });
    await waitFor(() =>
      expect(screen.getByText("검색 결과 총 1건")).toBeInTheDocument(),
    );
    view.unmount();
    const restored = render(<Ledger userId="date-test" board />);
    expect(screen.getByLabelText("검색")).toHaveValue("가회사");
    expect(screen.getByLabelText("지원일 시작")).toHaveTextContent(
      "2026.11.01",
    );
    expect(screen.getByLabelText("지원일 종료")).toHaveTextContent(
      "2026.11.03",
    );
    expect(screen.getByText("검색 결과 총 1건")).toBeInTheDocument();
    restored.rerender(<Ledger userId="other-user" board />);
    expect(screen.getByText("검색 결과 총 3건")).toBeInTheDocument();
    restored.rerender(<Ledger userId="date-test" />);
    fireEvent.click(screen.getByRole("button", { name: "회사별 보기" }));
    expect(
      screen.getByText("검색 결과 총 1건 · 지원 기록 1건"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "필터 초기화" }));
    expect(
      screen.getByText("검색 결과 총 3건 · 지원 기록 3건"),
    ).toBeInTheDocument();
    restored.unmount();
    render(<Ledger userId="date-test" />);
    expect(screen.getByLabelText("지원일 시작")).toHaveTextContent("날짜 선택");
    expect(screen.getByLabelText("검색")).toHaveValue("");
  } finally {
    mock.rows = original;
  }
});

it("accepts another drop while saving and displays failures as an alert", () => {
  mock.saving = true;
  mock.error = "나회사 → 합격: DB 저장 실패";
  const { container } = render(<Ledger userId="test" board />);
  expect(screen.getByLabelText("나회사 지원 상태")).toBeEnabled();
  expect(container.querySelector("article")).toHaveAttribute(
    "draggable",
    "true",
  );
  const column = screen
    .getByRole("heading", { name: /^합격\s*1$/ })
    .closest("section")!;
  fireEvent.drop(column, {
    dataTransfer: { getData: () => JSON.stringify(["manual", "2"]) },
  });
  expect(mock.changeStatus).toHaveBeenCalledWith(
    JSON.stringify(["manual", "2"]),
    "합격",
  );
  expect(screen.getByRole("alert")).toHaveTextContent(mock.error);
});

it("saves selected cards from multiple companies in one batch and preserves other fields", async () => {
  render(<Ledger userId="test" board />);
  fireEvent.click(screen.getByLabelText("가회사 개발 선택"));
  fireEvent.click(screen.getByLabelText("나회사 개발 선택"));
  fireEvent.change(screen.getByLabelText("일괄 변경할 지원 상태"), {
    target: { value: "서류통과" },
  });
  fireEvent.click(screen.getByRole("button", { name: "선택 상태 변경" }));
  await waitFor(() => expect(mock.save).toHaveBeenCalledTimes(1));
  expect(mock.save.mock.calls[0][0]).toEqual([
    { ...mock.rows[0], status: "서류통과" },
    { ...mock.rows[1], status: "서류통과" },
    mock.rows[2],
  ]);
  await waitFor(() =>
    expect(screen.queryByText("2건 선택")).not.toBeInTheDocument(),
  );
});

it("keeps the selection when saving fails", async () => {
  mock.save.mockResolvedValue(false);
  render(<Ledger userId="test" board />);
  fireEvent.click(screen.getByLabelText("현재 검색 결과 전체 선택"));
  fireEvent.change(screen.getByLabelText("일괄 변경할 지원 상태"), {
    target: { value: "불합격" },
  });
  fireEvent.click(screen.getByRole("button", { name: "선택 상태 변경" }));
  await waitFor(() => expect(mock.save).toHaveBeenCalledTimes(1));
  expect(screen.getByText("3건 선택")).toBeInTheDocument();
});

it("sorts the table by stage in both directions while editing the correct record", () => {
  render(<Ledger userId="test" />);
  const companies = () =>
    within(screen.getByRole("table"))
      .getAllByRole("row")
      .slice(1)
      .map((row) => row.textContent);
  fireEvent.change(screen.getByLabelText("지원 상태 정렬"), {
    target: { value: "asc" },
  });
  expect(companies()[0]).toContain("나회사");
  expect(companies()[2]).toContain("가회사");
  fireEvent.change(screen.getByLabelText("나회사 지원 상태"), {
    target: { value: "서류통과" },
  });
  expect(mock.save.mock.calls[0][0][1].status).toBe("서류통과");
  expect(mock.save.mock.calls[0][0][0]).toEqual(mock.rows[0]);
  fireEvent.change(screen.getByLabelText("지원 상태 정렬"), {
    target: { value: "desc" },
  });
  expect(companies()[0]).toContain("가회사");
  expect(companies()[2]).toContain("나회사");
});

it("cycles header sorting and keeps the status menu in sync", () => {
  render(<Ledger userId="test" />);
  const companies = () =>
    within(screen.getByRole("table"))
      .getAllByRole("row")
      .slice(1)
      .map((row) => row.textContent);
  const header = screen.getByRole("button", { name: "지원 상태" });
  fireEvent.click(header);
  expect(companies()[0]).toContain("나회사");
  expect(header.closest("th")).toHaveAttribute("aria-sort", "ascending");
  expect(screen.getByLabelText("지원 상태 정렬")).toHaveValue("asc");
  fireEvent.click(header);
  expect(companies()[0]).toContain("가회사");
  expect(header.closest("th")).toHaveAttribute("aria-sort", "descending");
  fireEvent.click(header);
  expect(companies()[1]).toContain("나회사");
  expect(screen.getByLabelText("지원 상태 정렬")).toHaveValue("default");
  fireEvent.click(screen.getByRole("button", { name: "회사 / 직무" }));
  expect(companies()[0]).toContain("가회사");
  fireEvent.click(screen.getByRole("button", { name: "회사 / 직무" }));
  expect(companies()[0]).toContain("다회사");
  expect(mock.save).not.toHaveBeenCalled();
});

it("sorts dates in both directions with missing dates last and edits the original row", () => {
  const original = mock.rows.map((row) => row.appliedAt);
  mock.rows[0].appliedAt = "2026-11-02";
  mock.rows[2].appliedAt = "2026-10-01";
  try {
    render(<Ledger userId="test" />);
    const companies = () =>
      within(screen.getByRole("table"))
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.textContent);
    fireEvent.click(screen.getByRole("button", { name: "지원일" }));
    expect(companies()[0]).toContain("다회사");
    expect(companies()[2]).toContain("나회사");
    fireEvent.change(screen.getByLabelText("다회사 지원 상태"), {
      target: { value: "서류통과" },
    });
    expect(mock.save.mock.calls[0][0][2].status).toBe("서류통과");
    expect(mock.save.mock.calls[0][0][0]).toEqual(mock.rows[0]);
    fireEvent.click(screen.getByRole("button", { name: "지원일" }));
    expect(companies()[0]).toContain("가회사");
    expect(companies()[2]).toContain("나회사");
  } finally {
    mock.rows.forEach((row, index) => {
      row.appliedAt = original[index];
    });
  }
});

it("paginates records, selects only the current page, and clamps after deletion", () => {
  const original = mock.rows;
  mock.rows = Array.from({ length: 41 }, (_, i) => ({
    ...original[0],
    applicationId: String(i + 1),
    company: `회사${i + 1}`,
  }));
  try {
    const { rerender } = render(<Ledger userId="test" />);
    const table = () => within(screen.getByRole("table"));
    expect(table().getAllByRole("row")).toHaveLength(21);
    expect(screen.getByRole("button", { name: "이전" })).toBeDisabled();
    fireEvent.click(screen.getByLabelText("현재 페이지 전체 선택"));
    expect(screen.getByText("20건 선택")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(table().getByText("회사21")).toBeInTheDocument();
    expect(table().queryByText("회사1")).not.toBeInTheDocument();
    expect(screen.getByLabelText("현재 페이지 전체 선택")).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "마지막" }));
    expect(table().getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "다음" })).toBeDisabled();
    mock.rows = mock.rows.slice(0, 21);
    rerender(<Ledger userId="test" />);
    expect(screen.getByLabelText("현재 페이지")).toHaveTextContent("2 / 2");
    fireEvent.change(screen.getByLabelText("페이지당 표시"), {
      target: { value: "50" },
    });
    expect(table().getAllByRole("row")).toHaveLength(22);
    expect(screen.getByLabelText("현재 페이지")).toHaveTextContent("1 / 1");
  } finally {
    mock.rows = original;
  }
});

it("paginates companies and resets the page when filtering", () => {
  const original = mock.rows;
  mock.rows = Array.from({ length: 21 }, (_, i) => ({
    ...original[0],
    applicationId: String(i + 1),
    company: `회사${i + 1}`,
    status: i === 20 ? "불합격" : "합격",
  }));
  try {
    render(<Ledger userId="test" />);
    fireEvent.click(screen.getByRole("button", { name: "회사별 보기" }));
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(screen.getByLabelText("현재 페이지")).toHaveTextContent("2 / 2");
    fireEvent.change(screen.getByLabelText("상태 필터"), {
      target: { value: "불합격" },
    });
    expect(screen.getByLabelText("현재 페이지")).toHaveTextContent("1 / 1");
    expect(screen.getByText("회사 1건 중 1–1건 표시")).toBeInTheDocument();
  } finally {
    mock.rows = original;
  }
});

it.each(["records", "companies", "board"])(
  "filters platforms in %s and resets",
  (view) => {
    const original = mock.rows;
    mock.rows = original.map((row, i) => ({
      ...row,
      source: ["wanted", "saramin", "manual"][i],
    }));
    try {
      render(<Ledger userId="platform-test" board={view === "board"} />);
      if (view === "companies")
        fireEvent.click(screen.getByRole("button", { name: "회사별 보기" }));
      const platforms = within(
        screen.getByRole("group", { name: "채용플랫폼 필터" }),
      );
      fireEvent.click(platforms.getByLabelText("원티드"));
      expect(screen.getByText(/^검색 결과 총 1건/)).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "나회사 편집" }),
      ).not.toBeInTheDocument();
      expect(
        JSON.parse(localStorage.getItem("job-ledger.filters.v1.platform-test")!)
          .sources,
      ).toEqual(["wanted"]);
      fireEvent.click(platforms.getByLabelText("사람인"));
      expect(screen.getByText(/^검색 결과 총 2건/)).toBeInTheDocument();
      fireEvent.click(platforms.getByLabelText("원티드"));
      expect(screen.getByText(/^검색 결과 총 1건/)).toBeInTheDocument();
      expect(platforms.getByLabelText("사람인")).toBeChecked();
      fireEvent.click(screen.getByRole("button", { name: "필터 초기화" }));
      expect(platforms.getByLabelText("전체")).toBeChecked();
      expect(screen.getByText(/^검색 결과 총 3건/)).toBeInTheDocument();
    } finally {
      mock.rows = original;
    }
  },
);

it("restores multiple saved platforms and legacy single platform filters", async () => {
  vi.mocked(fetch).mockResolvedValue(
    Response.json({
      userId: "test",
      filters: {
        query: "",
        filter: "",
        dateFrom: "",
        dateTo: "",
        sources: ["wanted", "saramin"],
      },
    }),
  );
  const view = render(<Ledger userId="test" />);
  await screen.findByText("계정에 저장된 필터를 적용했습니다.");
  expect(screen.getByLabelText("원티드")).toBeChecked();
  expect(screen.getByLabelText("사람인")).toBeChecked();
  view.unmount();
  vi.mocked(fetch).mockResolvedValue(
    Response.json({
      userId: "test",
      filters: {
        query: "",
        filter: "",
        dateFrom: "",
        dateTo: "",
        source: "wanted",
      },
    }),
  );
  render(<Ledger userId="test" />);
  await screen.findByText("계정에 저장된 필터를 적용했습니다.");
  expect(screen.getByLabelText("원티드")).toBeChecked();
  expect(screen.queryByLabelText("사람인")).not.toBeInTheDocument();
});


it("switches list, board and company views without losing filters", () => {
  render(<Ledger userId="test" />);
  fireEvent.change(screen.getByLabelText("상태 필터"), {
    target: { value: "합격" },
  });
  fireEvent.click(screen.getByRole("button", { name: "보드 보기" }));
  expect(screen.getByRole("button", { name: "보드 보기" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText("상태 필터")).toHaveValue("합격");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(window.location.search).toBe("?view=board");
  fireEvent.click(screen.getByRole("button", { name: "회사별 보기" }));
  expect(screen.getByRole("button", { name: "회사별 보기" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText("상태 필터")).toHaveValue("합격");
  fireEvent.click(screen.getByRole("button", { name: "목록 보기" }));
  expect(screen.getByRole("table")).toBeInTheDocument();
  expect(screen.getAllByRole("row")).toHaveLength(2);
  expect(screen.getByLabelText("상태 필터")).toHaveValue("합격");
  expect(window.location.search).toBe("");
});
