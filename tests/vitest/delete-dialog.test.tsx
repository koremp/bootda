import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import DeleteRecordsDialog from "@/app/delete-records-dialog";
describe("지원 기록 삭제 모달", () => {
  it("starts with cancel focused and never submits on open or cancel", () => {
    const confirm = vi.fn(),
      close = vi.fn();
    render(
      <DeleteRecordsDialog count={3} onConfirm={confirm} onClose={close} />,
    );
    expect(screen.getByRole("dialog")).toHaveAttribute("open");
    expect(screen.getByRole("button", { name: "취소" })).toHaveFocus();
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(close).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
  });
  it("shows a spinner, disables double-submit, and remains open on failed saves", async () => {
    let finish!: (ok: boolean) => void;
    const confirm = vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            finish = resolve;
          }),
      ),
      close = vi.fn();
    render(
      <DeleteRecordsDialog count={1} onConfirm={confirm} onClose={close} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "삭제하기" }));
    expect(screen.getByRole("button", { name: "삭제 중…" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "삭제 중…" }));
    expect(confirm).toHaveBeenCalledOnce();
    finish(false);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "삭제하지 못했습니다",
    );
    expect(close).not.toHaveBeenCalled();
  });
  it("closes after confirmed successful deletion", async () => {
    const close = vi.fn();
    render(
      <DeleteRecordsDialog
        count={1}
        onConfirm={async () => true}
        onClose={close}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "삭제하기" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
  });
});
