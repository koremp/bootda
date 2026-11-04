import { jobplanetSearchName } from "../extension/company-search.mjs";
export const stages = ["지원완료", "서류통과", "면접예정", "합격", "불합격"];
export const statusOptions = [
  "지원완료",
  "서류통과",
  "면접예정",
  "면접 결과 대기",
  ...["1차", "2차", "컬쳐핏"].flatMap((round) => [
    `${round} 면접 예정`,
    `${round} 면접 결과 대기`,
  ]),
  "합격",
  "불합격",
  "서류 불합격",
  "면접 후 불합격",
  ...["1차", "2차", "컬쳐핏"].map((round) => `${round} 면접 불합격`),
];
export function companyKey(name) {
  return String(name)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/주식회사|\(주\)|㈜|유한회사|\(유\)/g, "")
    .replace(/[\s.,·()]/g, "");
}
export function companyInfo(rows) {
  const info =
    rows.find(
      (row) => row.jobplanet?.url || row.jobplanet?.rating !== undefined,
    )?.jobplanet || rows.find((row) => row.jobplanet)?.jobplanet;
  if (!info) return undefined;
  const personalRating = rows.find(
    (row) => row.jobplanet?.personalRating !== undefined,
  )?.jobplanet?.personalRating;
  const note =
    info.note || rows.find((row) => row.jobplanet?.note)?.jobplanet?.note;
  return { ...info, personalRating, note };
}
export function groupCompanies(rows) {
  const groups = new Map();
  for (const row of rows) {
    const id = companyKey(row.company);
    const group = groups.get(id) || { id, name: row.company, rows: [] };
    group.rows.push(row);
    groups.set(id, group);
  }
  return [...groups.values()];
}
export function stageFor(status) {
  if (stages.includes(status)) return status;
  if (status.includes("불합격") || status.includes("탈락")) return "불합격";
  if (status.includes("면접")) return "면접예정";
  if (status.includes("합격")) return "합격";
  if (status.includes("서류") && status.includes("통과")) return "서류통과";
  return "기타";
}
export function jobplanetSearch(company) {
  return (
    "https://www.jobplanet.co.kr/search/companies?query=" +
    encodeURIComponent(jobplanetSearchName(company))
  );
}

export function groupApplicationDates(rows) {
  const groups = new Map();
  for (const row of rows) {
    const date = row.appliedAt || "";
    const group = groups.get(date) || { date, rows: [] };
    group.rows.push(row);
    groups.set(date, group);
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date));
}
