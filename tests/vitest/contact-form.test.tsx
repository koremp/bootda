import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("opens the configured respondent form in a safe new tab without the old form", async () => {
  const url = "https://docs.google.com/forms/d/e/example/viewform";
  vi.stubEnv("NEXT_PUBLIC_CONTACT_FORM_URL", ` ${url} `);
  vi.resetModules();
  const { default: ContactPage } = await import("@/app/contact/page");
  const { container } = render(<ContactPage />);
  const link = screen.getByRole("link", { name: /Google Forms/ });
  expect(link).toHaveAttribute("href", url);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
  expect(container.querySelector("form")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it.each([undefined, "", "   "])("shows configuration guidance when the URL is %s", async (value) => {
  vi.stubEnv("NEXT_PUBLIC_CONTACT_FORM_URL", value);
  vi.resetModules();
  const { default: ContactPage } = await import("@/app/contact/page");
  const { contactLinkProps } = await import("@/lib/contact-form");
  render(<ContactPage />);
  expect(screen.getByText(/문의 폼이 아직 설정되지 않았습니다/)).toHaveTextContent("boot.da.good.job@gmail.com");
  expect(screen.queryByRole("link", { name: /Google Forms/ })).toBeNull();
  expect(contactLinkProps.href).toBe("/contact");
});
