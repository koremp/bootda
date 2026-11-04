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
  fireEvent.click(screen.getByText("플랫폼·지원일별 기록 보기"));
  expect(screen.getByText("2026-11-02")).toBeInTheDocument();
  expect(container.querySelectorAll("details")).toHaveLength(5);
  expect(screen.getByText("지원일 미입력")).toBeInTheDocument();
});
it("counts every application and separates platforms before dates", () => {
  const { container } = render(
    <CompanyApplicationsTree
      rows={[
        ...rows,
        { ...rows[1], source: "wanted", position: "백엔드" },
        { ...rows[1], source: "manual", applicationId: "5" },
      ]}
    />,
  );
  expect(screen.getByText("총 6회 지원 · 3개 플랫폼")).toBeInTheDocument();
  expect(screen.getByText("사람인 4회")).toBeInTheDocument();
  expect(screen.getByText("원티드 1회")).toBeInTheDocument();
  expect(screen.getByText("직접 추가 1회")).toBeInTheDocument();
  const platforms = container.querySelectorAll("details.group\\/platform");
  expect(platforms).toHaveLength(3);
  const wanted = Array.from(platforms).find((node) =>
    node.querySelector("summary")?.textContent?.includes("원티드"),
  )!;
  expect(wanted.textContent).toContain("2026-11-02");
  expect(wanted.textContent).toContain("백엔드");
  expect(wanted.textContent).not.toContain("디자인");
});
it("encodes special characters into the Jobplanet search query", () => {
  expect(new URL(jobplanetSearch("A&B 회사")).searchParams.get("query")).toBe(
    "A&B 회사",
  );
});

it("normalizes legal forms and aliases in the website's Jobplanet link", () => {
  const url = new URL(jobplanetSearch("아타드(주)(Atad Corp.)"));
  expect(url.pathname).toBe("/search/companies");
  expect(url.searchParams.get("query")).toBe("아타드");
});
