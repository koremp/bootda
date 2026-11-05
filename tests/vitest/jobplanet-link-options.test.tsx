import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import Ledger from "@/app/ledger";

const mock = vi.hoisted(() => ({ retry: vi.fn() }));
vi.mock("@/app/use-cloud-ledger", () => ({
  useCloudLedger: () => ({
    rows: [
      { company: "미연결회사", applicationId: "1", source: "manual", position: "개발", status: "지원완료", appliedAt: "", notes: "", url: "", revision: 1 },
      { company: "연결회사", applicationId: "2", source: "manual", position: "개발", status: "지원완료", appliedAt: "", notes: "", url: "", revision: 1, jobplanet: { state: "ok", url: "https://www.jobplanet.co.kr/companies/123", rating: 4 } },
    ],
    ready: true, saving: false, refreshing: false, error: "",
    setError: vi.fn(), save: vi.fn(), changeStatus: vi.fn(), importRows: vi.fn(), refresh: vi.fn(),
  }),
}));
vi.mock("@/app/use-company-links", () => ({
  useCompanyLinks: () => ({ paused: true, loading: false, status: "평점을 검색하세요", progress: { total: 0 }, retry: mock.retry }),
}));

for (const [button, company] of [
  ["미연결 회사 평점 검색", "미연결회사"],
  ["연결한 회사 평점·리뷰 수 갱신", "연결회사"],
]) {
  it(`${button} opens both options before starting`, () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    render(<Ledger userId="options-user" />);
    fireEvent.click(screen.getByRole("button", { name: button }));
    const dialog = screen.getByRole("dialog", { name: "잡플래닛 검색 시작 확인" });
    expect(within(dialog).getByRole("radio", { name: /일괄 연동 후 나중에 선택/ })).toBeChecked();
    const direct = within(dialog).getByRole("radio", { name: /처음부터 직접 선택/ });
    expect(direct).toBeVisible();
    expect(mock.retry).not.toHaveBeenCalled();
    fireEvent.click(direct);
    fireEvent.click(within(dialog).getByRole("button", { name: "검색 시작" }));
    expect(mock.retry).toHaveBeenCalledWith([company], "direct");
  });
}
