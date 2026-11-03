import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import CompanyDialog from "@/app/company-dialog";
import { lookupJobplanet } from "@/lib/jobplanet-browser";

vi.mock("@/lib/jobplanet-browser", () => ({ lookupJobplanet: vi.fn() }));

it("saves the rating after selection on Jobplanet, preserving the user's note", async () => {
  let select!: (value: any) => void;
  vi.mocked(lookupJobplanet).mockImplementation(
    () =>
      new Promise((resolve) => {
        select = resolve;
      }),
  );
  const save = vi.fn(async () => true);
  render(
    <CompanyDialog
      company="샘플"
      count={1}
      initial={{ state: "unlinked", note: "내 메모" }}
      onSave={save}
      onClose={() => {}}
    />,
  );
  expect(save).not.toHaveBeenCalled();
  await act(async () =>
    select({
      state: "ok",
      matched: true,
      name: "샘플(주)",
      rating: 4.2,
      url: "https://www.jobplanet.co.kr/companies/123",
    }),
  );
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ state: "ok", rating: 4.2, note: "내 메모" }),
  );
  expect(screen.getByRole("status")).toHaveTextContent("별점을 저장했습니다");
});

it("saves an explicit no-company selection and clears any stale rating", async () => {
  vi.mocked(lookupJobplanet).mockResolvedValue({ state: "missing" });
  const save = vi.fn(async () => true);
  await act(async () => {
    render(
      <CompanyDialog
        company="없는회사"
        count={1}
        initial={{ state: "unlinked", rating: 4.2 }}
        onSave={save}
        onClose={() => {}}
      />,
    );
  });
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      state: "missing",
      rating: undefined,
      url: undefined,
    }),
  );
  expect(screen.getByRole("status")).toHaveTextContent(
    "회사 페이지 없음으로 저장했습니다",
  );
});

it("does not report success when storing the selected rating fails", async () => {
  vi.mocked(lookupJobplanet).mockResolvedValue({
    state: "ok",
    matched: true,
    rating: 4.2,
  });
  await act(async () => {
    render(
      <CompanyDialog
        company="샘플"
        count={1}
        onSave={async () => false}
        onClose={() => {}}
      />,
    );
  });
  expect(screen.getByRole("status")).toHaveTextContent("저장하지 못했습니다");
});
