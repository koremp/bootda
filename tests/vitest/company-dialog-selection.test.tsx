import { act, fireEvent, render, screen } from "@testing-library/react";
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
      initial={{ state: "unlinked", note: "내 메모", personalRating: 2.5 }}
      onSave={save}
      onClose={() => {}}
    />,
  );
  expect(lookupJobplanet).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "잡플래닛에서 회사 찾기" }),
  );
  expect(lookupJobplanet).toHaveBeenCalledWith({
    company: "샘플",
    postings: [],
  });
  expect(save).not.toHaveBeenCalled();
  await act(async () =>
    select({
      state: "ok",
      matched: true,
      name: "샘플(주)",
      rating: 4.2,
      reviewCount: 20,
      url: "https://www.jobplanet.co.kr/companies/123",
    }),
  );
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      state: "ok",
      rating: 4.2,
      reviewCount: 20,
      note: "내 메모",
      personalRating: 2.5,
    }),
  );
  expect(screen.getByRole("status")).toHaveTextContent("별점을 저장했습니다");
  expect(
    screen.getByPlaceholderText("https://www.jobplanet.co.kr/companies/12345"),
  ).toHaveValue("https://www.jobplanet.co.kr/companies/123");
  expect(screen.getByLabelText("잡플래닛 별점 (0–5)")).toHaveValue(4.2);
});

it("shows a connection failure in the modal and allows retrying company search", async () => {
  vi.mocked(lookupJobplanet).mockRejectedValue(
    new Error("확장을 설치·활성화해주세요."),
  );
  const save = vi.fn();
  render(
    <CompanyDialog company="샘플" count={1} onSave={save} onClose={() => {}} />,
  );
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "잡플래닛에서 회사 찾기" }),
    );
  });
  expect(screen.getByRole("status")).toHaveTextContent(
    "확장을 설치·활성화해주세요.",
  );
  expect(
    screen.getByRole("button", { name: "잡플래닛에서 회사 찾기" }),
  ).toBeEnabled();
  expect(save).not.toHaveBeenCalled();
});

it("saves an explicit no-company selection and clears any stale rating", async () => {
  vi.mocked(lookupJobplanet).mockResolvedValue({ state: "missing" });
  const save = vi.fn(async () => true);
  await act(async () => {
    render(
      <CompanyDialog
        company="없는회사"
        count={1}
        initial={{ state: "unlinked", rating: 4.2, personalRating: 2.5 }}
        onSave={save}
        onClose={() => {}}
      />,
    );
  });
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: /회사명으로 자동 연결/ }),
    );
  });
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      state: "missing",
      personalRating: 2.5,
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
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: /회사명으로 자동 연결/ }),
    );
  });
  expect(screen.getByRole("status")).toHaveTextContent("저장하지 못했습니다");
});

it("allows closing while selection is pending and ignores its late result", async () => {
  let finish!: (result: any) => void;
  vi.mocked(lookupJobplanet).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const save = vi.fn(async () => true),
    close = vi.fn();
  render(
    <CompanyDialog company="샘플" count={1} onSave={save} onClose={close} />,
  );
  fireEvent.click(screen.getByRole("button", { name: /회사명으로 자동 연결/ }));
  expect(screen.getByRole("button", { name: "닫기" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "닫기" }));
  expect(close).toHaveBeenCalledOnce();
  await act(async () => finish({ state: "ok", matched: true, rating: 4.5 }));
  expect(save).not.toHaveBeenCalled();
});
it("can dismiss with Escape during an existing batch without starting another lookup", () => {
  const close = vi.fn();
  const { container } = render(
    <CompanyDialog
      company="샘플"
      count={1}
      searchInProgress
      onSave={vi.fn()}
      onClose={close}
    />,
  );
  expect(lookupJobplanet).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: /회사명으로 자동 연결/ }),
  ).toBeDisabled();
  fireEvent(
    container.querySelector("dialog")!,
    new Event("cancel", { cancelable: true }),
  );
  expect(close).toHaveBeenCalledOnce();
});

it("keeps refreshed company metadata when saving a draft note from an open dialog", async () => {
  const save = vi.fn(async (_info: any) => true);
  const props = { company: "샘플", count: 1, onSave: save, onClose: () => {} };
  const { rerender } = render(
    <CompanyDialog
      {...props}
      initial={{ state: "unlinked", personalRating: 2, note: "이전 메모" }}
      searchInProgress
    />,
  );
  fireEvent.change(screen.getByLabelText("리뷰 확인 메모"), {
    target: { value: "작성 중인 메모" },
  });
  const refreshed = {
    state: "ok",
    rating: 4.5,
    reviewCount: 30,
    url: "https://www.jobplanet.co.kr/companies/123",
    personalRating: 3,
    note: "서버 메모",
  };
  rerender(<CompanyDialog {...props} initial={refreshed} />);
  expect(screen.getByLabelText("잡플래닛 별점 (0–5)")).toHaveValue(4.5);
  expect(screen.getByLabelText("주관적 별점 (0–5)")).toHaveValue(3);
  expect(screen.getByLabelText("리뷰 확인 메모")).toHaveValue("작성 중인 메모");
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "별점·메모 저장" }));
  });
  expect(save).toHaveBeenCalledWith({ ...refreshed, note: "작성 중인 메모" });
});

it("clears obsolete remote fields while retaining a draft personal rating", async () => {
  const save = vi.fn(async (_info: any) => true);
  const props = { company: "샘플", count: 1, onSave: save, onClose: () => {} };
  const { rerender } = render(
    <CompanyDialog
      {...props}
      initial={{
        state: "ok",
        rating: 4,
        url: "https://www.jobplanet.co.kr/companies/123",
        personalRating: 2,
      }}
    />,
  );
  fireEvent.change(screen.getByLabelText("주관적 별점 (0–5)"), {
    target: { value: "2.5" },
  });
  rerender(
    <CompanyDialog
      {...props}
      initial={{ state: "missing", personalRating: 3 }}
    />,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "별점·메모 저장" }));
  });
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      state: "missing",
      rating: undefined,
      url: undefined,
      personalRating: 2.5,
    }),
  );
});
