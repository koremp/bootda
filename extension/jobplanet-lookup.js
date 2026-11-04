// Read only the fully rendered Jobplanet tab. Never request HTML in the background.
export function jobplanetName(value) {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/주식회사|\(\s*주\s*\)|유한회사|\(유\)/g, "")
    .replace(/^주\s+|\s+주$/g, "")
    .replace(/[\s.,·()]/g, "");
}
export function jobplanetQueries(company) {
  const original = String(company || "")
    .normalize("NFKC")
    .trim();
  if (!original || original.length > 100 || !jobplanetName(original))
    throw Error("회사명을 확인해주세요.");
  const bare = original
    .replace(/주식회사|\(\s*주\s*\)|유한회사|\(유\)/g, "")
    .replace(/^주\s+|\s+주$/g, "")
    .trim();
  return [...new Set([original, bare, "(주)" + bare, "주식회사 " + bare])];
}
export function jobplanetCompanyUrl(value) {
  const u = new URL(value);
  if (
    u.origin !== "https://www.jobplanet.co.kr" ||
    !/^\/companies\/\d+(?:\/|$)/.test(u.pathname) ||
    u.username ||
    u.password
  )
    throw Error("기업 페이지 주소를 확인해주세요.");
  return u.origin + "/companies/" + u.pathname.match(/\/companies\/(\d+)/)[1];
}
// Serialized into a visible Jobplanet tab. This function must stay self-contained.
export async function readJobplanetPage(mode) {
  const expected = mode.url;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (
      location.origin !== "https://www.jobplanet.co.kr" ||
      /sign_in|login|captcha/i.test(location.pathname)
    )
      return {
        state: "unavailable",
        error: "잡플래닛에 로그인한 뒤 다시 검색해주세요.",
      };
    if (
      mode.companyId &&
      location.pathname.match(/^\/companies\/(\d+)/)?.[1] !== mode.companyId
    )
      return {
        state: "unavailable",
        error: "기업 페이지가 변경되었습니다. 다시 검색해주세요.",
      };
    if (
      !mode.companyId &&
      (location.pathname !== "/search/companies" ||
        new URL(location.href).searchParams.get("query") !== mode.query)
    )
      return {
        state: "unavailable",
        error: "검색 페이지가 변경되었습니다. 다시 검색해주세요.",
      };
    const signedIn = !!document.querySelector('a[href="/my_career"]');
    if (signedIn && mode.companyId) {
      const name = document.querySelector("h1")?.textContent?.trim();
      const title =
        document.querySelector('meta[property="og:title"]')?.content ||
        document.title;
      const ratingText = title.match(/([0-5]\.\d)\s*(?:리뷰평점|평점)/)?.[1];
      if (name && ratingText !== undefined)
        return {
          state: "ok",
          name,
          rating: Number(ratingText),
          url: expected,
          checkedAt: new Date().toISOString(),
        };
    }
    if (signedIn && !mode.companyId) {
      const candidates = new Map();
      for (const a of document.querySelectorAll('a[href*="/companies/"]')) {
        const heading = a.querySelector("h4");
        if (
          !heading ||
          ![...a.querySelectorAll("button")].some(
            (b) => b.textContent.trim() === "팔로우",
          )
        )
          continue;
        const u = new URL(a.getAttribute("href"), location.origin),
          id = u.pathname.match(/^\/companies\/(\d+)(?:\/|$)/)?.[1];
        if (u.origin !== location.origin || !id) continue;
        const name = heading.textContent.trim();
        if (name && name.length <= 100)
          candidates.set(id, {
            name,
            url: location.origin + "/companies/" + id,
          });
      }
      const text = document.querySelector("main")?.textContent || "";
      if (candidates.size)
        return { state: "ambiguous", candidates: [...candidates.values()] };
      if (/검색\s*결과가?\s*없|일치하는\s*기업이\s*없/.test(text))
        return { state: "missing", candidates: [] };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return {
    state: "unavailable",
    error: "로그인된 잡플래닛 화면에서 회사명과 별점을 확인하지 못했습니다.",
  };
}
