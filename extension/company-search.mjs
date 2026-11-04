// One search-name rule shared by the website links and the Chrome extension.
export function jobplanetSearchName(company) {
  let name = String(company || "")
    .normalize("NFKC")
    .trim();
  if (!name || name.length > 100) throw Error("회사명을 확인해주세요.");
  // Strip legal forms at the edges, then trailing aliases such as (맘시터).
  let previous;
  do {
    previous = name;
    name = name
      .replace(/^(?:주식회사|유한회사|\(\s*[주유]\s*\)|주(?=\s))\s*/, "")
      .replace(/\s*(?:주식회사|유한회사|\(\s*[주유]\s*\)|\s주)$/, "")
      .replace(/\s*\([^()]*\)\s*$/, "")
      .replace(/\s*\([^()]*$/, "")
      .trim();
  } while (name !== previous);
  if (!name) throw Error("회사명을 확인해주세요.");
  return name;
}
export function jobplanetQueries(company) {
  return [jobplanetSearchName(company)];
}
