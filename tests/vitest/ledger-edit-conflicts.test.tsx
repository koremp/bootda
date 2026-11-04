import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import Ledger from "@/app/ledger";
import type { CloudRow } from "@/app/use-cloud-ledger";
const mock = vi.hoisted(() => ({
  rows: [] as CloudRow[],
  save: vi.fn(async (_rows: CloudRow[]) => true),
  setError: vi.fn(),
}));
vi.mock("@/app/use-cloud-ledger", () => ({
  useCloudLedger: () => ({
    rows: mock.rows,
    ready: true,
    saving: false,
    refreshing: false,
    error: "",
    setError: mock.setError,
    save: mock.save,
    changeStatus: vi.fn(),
    importRows: vi.fn(),
    refresh: vi.fn(),
  }),
}));
vi.mock("@/app/use-company-links", () => ({
  useCompanyLinks: () => ({ status: "", paused: true }),
}));
const row = (id: string): CloudRow => ({
  source: "manual",
  applicationId: id,
  company: id,
  position: "개발",
  appliedAt: "",
  status: "지원완료",
  notes: "",
  url: "",
  revision: 1,
  dbKey: id.repeat(64),
});
beforeEach(() => {
  localStorage.clear();
  mock.rows = [row("a"), row("b")];
  vi.spyOn(globalThis, "fetch").mockRejectedValue(Error("offline"));
});
async function submit() {
  fireEvent.change(screen.getByLabelText("메모"), {
    target: { value: "a의 수정" },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "기록 저장" }));
  });
}
it("edits the same record after refreshed records change order", async () => {
  const { rerender } = render(<Ledger userId="review" />);
  fireEvent.click(screen.getByRole("button", { name: "a 편집" }));
  mock.rows = [row("b"), row("a")];
  rerender(<Ledger userId="review" />);
  await submit();
  expect(mock.save).toHaveBeenCalledWith([
    row("b"),
    expect.objectContaining({ applicationId: "a", notes: "a의 수정" }),
  ]);
});
it.each(["deleted", "changed"])(
  "refuses a save when the edited record was %s during refresh",
  async (change) => {
    const { rerender } = render(<Ledger userId="review" />);
    fireEvent.click(screen.getByRole("button", { name: "a 편집" }));
    mock.rows =
      change === "deleted"
        ? [row("b")]
        : [{ ...row("a"), revision: 2, notes: "다른 기기의 수정" }, row("b")];
    rerender(<Ledger userId="review" />);
    await submit();
    expect(mock.save).not.toHaveBeenCalled();
    expect(mock.setError).toHaveBeenCalledWith(
      expect.stringContaining("기록이 변경되었거나 삭제"),
    );
    expect(screen.getByRole("dialog")).toBeVisible();
  },
);
it.each(["2026-99-99", "2026-02-30"])(
  "recovers an invalid persisted date %s and saves clean filters",
  async (dateFrom) => {
    localStorage.setItem(
      "job-ledger.filters.v1.review",
      JSON.stringify({ dateFrom, query: "a" }),
    );
    render(<Ledger userId="review" />);
    expect(
      screen.getByRole("button", { name: "지원일 시작" }),
    ).toHaveTextContent("날짜 선택");
    expect(screen.getByRole("button", { name: "a 편집" })).toBeVisible();
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem("job-ledger.filters.v1.review")!)
          .dateFrom,
      ).toBe(""),
    );
  },
);
it("resets a reversed persisted date range", () => {
  localStorage.setItem(
    "job-ledger.filters.v1.review",
    JSON.stringify({ dateFrom: "2026-11-03", dateTo: "2026-11-01" }),
  );
  render(<Ledger userId="review" />);
  expect(screen.getByRole("button", { name: "지원일 시작" })).toHaveTextContent(
    "날짜 선택",
  );
  expect(screen.getByRole("button", { name: "지원일 종료" })).toHaveTextContent(
    "날짜 선택",
  );
});
