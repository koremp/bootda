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
beforeEach(() => {
  mock.save.mockResolvedValue(true);
  mock.saving = false;
  mock.error = "";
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

it("keeps multiline notes intact on table blur and exposes the full hover text", () => {
  const original = mock.rows[0].notes;
  mock.rows[0].notes = "첫 번째 줄\n두 번째 줄";
  try {
    render(<Ledger userId="test" />);
    const input = screen.getByLabelText("가회사 notes");
    expect(input.tagName).toBe("INPUT");
    expect(input).toHaveClass("truncate");
    expect(input).toHaveAttribute("title", mock.rows[0].notes);
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(mock.save).not.toHaveBeenCalled();
  } finally {
    mock.rows[0].notes = original;
  }
});

it("edits and saves multiline notes from the management dialog", async () => {
  render(<Ledger userId="test" />);
  fireEvent.click(screen.getByLabelText("가회사 편집"));
  const dialog = screen.getByRole("dialog");
  const notes = within(dialog).getByLabelText("메모");
  expect(notes.tagName).toBe("TEXTAREA");
  expect(notes).toHaveClass("[field-sizing:content]");
  fireEvent.change(notes, { target: { value: "면접 준비\n질문 목록" } });
  fireEvent.click(within(dialog).getByRole("button", { name: /저장/ }));
  await waitFor(() => expect(mock.save).toHaveBeenCalled());
  expect(mock.save.mock.calls[0][0][0].notes).toBe("면접 준비\n질문 목록");
});
