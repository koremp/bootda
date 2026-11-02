import React from "react";
import { it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { groupApplicationDates, jobplanetSearch } from "@/lib/career.mjs";
import { CompanyApplicationsTree } from "@/components/company-applications-tree";
const base = {
  source: "saramin",
  company: "같은회사",
  position: "개발",
  status: "지원완료",
  url: "",
  notes: "",
};
const rows = [
  { ...base, applicationId: "1", appliedAt: "2026-10-01" },
  { ...base, applicationId: "2", appliedAt: "2026-11-02" },
  { ...base, applicationId: "3", appliedAt: "2026-11-02", position: "디자인" },
  { ...base, applicationId: "4", appliedAt: "" },
];
it("separates dates, keeps same-day positions and sorts missing dates last", () => {
  const groups = groupApplicationDates(rows);
  expect(groups.map((g) => g.date)).toEqual(["2026-11-02", "2026-10-01", ""]);
  expect(groups[0].rows).toHaveLength(2);
  expect(groups.reduce((n, g) => n + g.rows.length, 0)).toBe(4);
});
it("offers independent company/date expansion triggers", () => {
  const { container } = render(<CompanyApplicationsTree rows={rows} />);
  const details = container.querySelector("details")!;
  expect(details.open).toBe(false);
  fireEvent.click(screen.getByText("지원일별 기록 보기"));
  expect(screen.getByText("2026-11-02")).toBeInTheDocument();
  expect(container.querySelectorAll("details")).toHaveLength(4);
  expect(screen.getByText("지원일 미입력")).toBeInTheDocument();
});
it("encodes special characters into the Jobplanet search query", () => {
  expect(new URL(jobplanetSearch("A&B 회사")).searchParams.get("query")).toBe(
    "A&B 회사",
  );
});
