import React from "react";
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { format, addDays } from "date-fns";
import { ko } from "date-fns/locale";
import { DateFilter } from "@/components/date-filter";

it("offers year navigation and prevents selecting an end date after today", () => {
  const today = new Date();
  const onChange = vi.fn();
  render(
    <DateFilter
      label="지원일 종료"
      value={format(today, "yyyy-MM-dd")}
      maxToday
      onChange={onChange}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "지원일 종료" }),
  );
  const calendar = screen.getByRole("dialog");
  const year = within(calendar).getByRole("combobox", { name: "연도 선택" });
  expect(year).toHaveValue(String(today.getFullYear()));
  const tomorrow = addDays(today, 1);
  if (tomorrow.getMonth() === today.getMonth()) {
    expect(
      within(calendar).getByRole("button", {
        name: new RegExp(format(tomorrow, "yyyy년 M월 d일", { locale: ko })),
      }),
    ).toBeDisabled();
  }
  fireEvent.change(year, {
    target: { value: String(today.getFullYear() - 1) },
  });
  expect(year).toHaveValue(String(today.getFullYear() - 1));
  fireEvent.click(
    within(calendar).getByRole("button", { name: "날짜 지우기" }),
  );
  expect(onChange).toHaveBeenCalledWith("");
});
