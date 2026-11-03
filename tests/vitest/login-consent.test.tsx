import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import LoginForm from "@/app/login/login-form";

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

it("requires both separate agreements for Google and email signup", () => {
  render(<LoginForm configured callbackError={false} />);
  const google = screen.getByRole("button", { name: "Google로 계속하기" });
  expect(google).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "이메일로 회원가입" }));
  const signup = screen.getByRole("button", { name: "회원가입" });
  expect(signup).toBeDisabled();
  fireEvent.click(screen.getByLabelText("[필수] 이용약관에 동의합니다."));
  expect(signup).toBeDisabled();
  fireEvent.click(
    screen.getByLabelText("[필수] 개인정보 수집·이용에 동의합니다."),
  );
  expect(signup).toBeEnabled();
  expect(google).toBeEnabled();
  fireEvent.click(screen.getByLabelText("[필수] 이용약관에 동의합니다."));
  expect(google).toBeDisabled();
});

it("keeps existing email login available and exposes both policy documents", () => {
  render(<LoginForm configured callbackError={false} />);
  expect(
    screen.getByRole("button", { name: "로그인" }),
  ).toBeEnabled();
  expect(screen.getByRole("link", { name: /이용약관 보기/ })).toHaveAttribute(
    "href",
    "/terms",
  );
  expect(
    screen.getByRole("link", { name: /개인정보 처리방침 보기/ }),
  ).toHaveAttribute("href", "/privacy");
});
