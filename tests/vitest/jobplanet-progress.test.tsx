import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { JobplanetProgress } from "@/components/jobplanet-progress";

it("shows automatic scan progress separately from saved results and manual choices", () => {
  const progress = { total: 10, completed: 4, linkedCompleted: 4, automaticCompleted: 4, automaticChecked: 7, manualRemaining: 3, phase: "automatic" as const, label: "샘플회사 · 백그라운드 평점 확인 중" };
  const { rerender } = render(<JobplanetProgress progress={progress} paused={false} />);
  expect(screen.getByText("잡플래닛 평점 연동 중")).toBeVisible();
  expect(screen.getByText("현재 연동 완료")).toBeVisible();
  expect(screen.getByText("직접 확인 필요")).toBeVisible();
  expect(screen.getByText("자동 검색 7 / 10개")).toBeVisible();
  expect(screen.getByText("직접 선택 3개 남음")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute("value", "4");
  rerender(<JobplanetProgress progress={{ ...progress, phase: "manual", automaticChecked: 10, manualRemaining: 2, completed: 8 }} paused={false} />);
  expect(screen.getByText("2단계 · 남은 회사 직접 선택")).toBeVisible();
  expect(screen.getByText("직접 선택 2개 남음")).toBeVisible();
  rerender(<JobplanetProgress progress={{ ...progress, completed: 10, automaticChecked: 10, manualRemaining: 0 }} paused />);
  expect(screen.getByText("잡플래닛 평점 연동 완료")).toBeVisible();
});
