import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import EditAccountDialog from "@/app/edit-account-dialog";
const auth = vi.hoisted(() => ({
  getUser: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));
const user = { id: "user-a", identities: [{ provider: "email" }] };
beforeEach(() => {
  auth.getUser.mockResolvedValue({ data: { user }, error: null });
  auth.signInWithPassword.mockResolvedValue({ data: { user }, error: null });
  auth.updateUser.mockResolvedValue({ data: { user }, error: null });
});
function setup(canChangePassword = true) {
  render(
    <EditAccountDialog
      email="a@example.test"
      userId="user-a"
      canChangePassword={canChangePassword}
      onClose={vi.fn()}
    />,
  );
}
function fill(confirmation = "new-password") {
  fireEvent.change(screen.getByLabelText("현재 비밀번호"), {
    target: { value: "old-password" },
  });
  fireEvent.change(screen.getByLabelText("새 비밀번호 (8자 이상)"), {
    target: { value: "new-password" },
  });
  fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
    target: { value: confirmation },
  });
  fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));
}
it("verifies the existing password, updates the password and clears sensitive inputs", async () => {
  setup();
  fill();
  await screen.findByRole("status");
  expect(auth.signInWithPassword).toHaveBeenCalledWith({
    email: "a@example.test",
    password: "old-password",
  });
  expect(auth.updateUser).toHaveBeenCalledWith({
    password: "new-password",
    current_password: "old-password",
  });
  expect(screen.getByLabelText("현재 비밀번호")).toHaveValue("");
  expect(screen.getByLabelText("새 비밀번호 (8자 이상)")).toHaveValue("");
});
it("rejects mismatched confirmation before contacting auth", () => {
  setup();
  fill("different-password");
  expect(screen.getByRole("alert")).toHaveTextContent("일치하지");
  expect(auth.getUser).not.toHaveBeenCalled();
});
it("does not update when the current password is wrong", async () => {
  auth.signInWithPassword.mockResolvedValue({
    data: { user: null },
    error: { code: "invalid_credentials" },
  });
  setup();
  fill();
  await screen.findByRole("alert");
  expect(auth.updateUser).not.toHaveBeenCalled();
});
it("rejects a changed account before password verification", async () => {
  auth.getUser.mockResolvedValue({
    data: { user: { ...user, id: "user-b" } },
    error: null,
  });
  setup();
  fill();
  await screen.findByRole("alert");
  expect(auth.signInWithPassword).not.toHaveBeenCalled();
  expect(auth.updateUser).not.toHaveBeenCalled();
});
it("reports update failures without showing success", async () => {
  auth.updateUser.mockResolvedValue({ error: { code: "weak_password" } });
  setup();
  fill();
  expect(await screen.findByRole("alert")).toHaveTextContent("보안 정책");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "비밀번호 변경" })).toBeEnabled(),
  );
});
it("shows guidance without password inputs for social accounts", () => {
  setup(false);
  expect(screen.getByText(/소셜 로그인 계정/)).toBeInTheDocument();
  expect(screen.queryByLabelText("현재 비밀번호")).not.toBeInTheDocument();
});
