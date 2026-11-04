export { jobplanetSearchName, jobplanetQueries } from "./company-search.mjs";
// Read only the fully rendered Jobplanet tab. Never request HTML in the background.
export function jobplanetName(value) {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/주식회사|\(\s*주\s*\)|유한회사|\(유\)/g, "")
    .replace(/^주\s+|\s+주$/g, "")
    .replace(/[\s.,·()]/g, "");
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
// Serialized into the search tab. Read the selected card again instead of
// accepting a company name or rating supplied by the message sender.
export function readJobplanetSearchSelection(input) {
  const readLogo = (root) => {
    const img=root.querySelector('img[alt*="로고"],img[class*="logo"],.company_logo img,.company-logo img');
    for(const raw of [img?.currentSrc,img?.getAttribute('data-src'),img?.getAttribute('src')]){
      if(!raw)continue;
      try{const u=new URL(raw,location.href);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!/no[_-]?logo|default[_-]?logo|placeholder/i.test(u.pathname))return u.href;}catch{}
    }
  };

  if (
    location.origin !== "https://www.jobplanet.co.kr" ||
    location.pathname !== "/search/companies" ||
    new URL(location.href).searchParams.get("query") !== input.query
  )
    return {
      state: "unavailable",
      error:
        "검색 결과가 변경되었습니다. 현재 검색 화면에서 다시 선택해주세요.",
    };
  if (!document.querySelector('a[href="/my_career"]'))
    return {
      state: "unavailable",
      error: "잡플래닛에 로그인한 뒤 회사를 선택해주세요.",
    };
  const matches = new Map();
  for (const card of document.querySelectorAll('a[href*="/companies/"]')) {
    const heading = card.querySelector("h4");
    if (
      !heading ||
      !card.getClientRects().length ||
      ![...card.querySelectorAll("button")].some(
        (button) => button.textContent.trim() === "팔로우",
      )
    )
      continue;
    const url = new URL(card.getAttribute("href"), location.origin);
    const id = url.pathname.match(/^\/companies\/(\d+)(?:\/|$)/)?.[1];
    if (url.origin !== location.origin || id !== input.companyId) continue;
    const name = heading.textContent.trim();
    const value = card
      .querySelector(".jp-star-solid")
      ?.parentElement?.nextElementSibling?.textContent?.trim();
    if (name !== input.name || !/^[0-5](?:\.\d+)?$/.test(value || "")) continue;
    const rating = Number(value);
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) continue;
    matches.set(name + "|" + rating, {
      state: "ok",
      name,
      rating,
      logoUrl: readLogo(card),
      url: location.origin + "/companies/" + id,
      checkedAt: new Date().toISOString(),
    });
  }
  if (matches.size !== 1)
    return {
      state: "unavailable",
      error:
        "선택한 회사의 별점을 확인하지 못했습니다. 검색 결과를 다시 확인해주세요.",
    };
  return [...matches.values()][0];
}
// Serialized into a visible Jobplanet tab. This function must stay self-contained.
export async function readJobplanetPage(mode) {
  const readLogo = (root) => {
    const img=root.querySelector('img[alt*="로고"],img[class*="logo"],.company_logo img,.company-logo img');
    for(const raw of [img?.currentSrc,img?.getAttribute('data-src'),img?.getAttribute('src')]){
      if(!raw)continue;
      try{const u=new URL(raw,location.href);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!/no[_-]?logo|default[_-]?logo|placeholder/i.test(u.pathname))return u.href;}catch{}
    }
  };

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
          logoUrl: readLogo(document),
          reviewCount: (() => {
            const count = title.match(/기업리뷰\s*([\d,]+)\s*건/)?.[1];
            const value =
              count === undefined
                ? undefined
                : Number(count.replaceAll(",", ""));
            return Number.isSafeInteger(value) ? value : undefined;
          })(),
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

// Fetch within the logged-in Jobplanet page, preserving the search screen.
export async function readJobplanetReviewCount(companyId) {
  if (
    location.origin !== "https://www.jobplanet.co.kr" ||
    !/^\d+$/.test(companyId) ||
    !document.querySelector('a[href="/my_career"]')
  )
    return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch("/companies/" + companyId, {
      credentials: "same-origin",
      signal: controller.signal,
    });
    if (!response.ok) return;
    const url = new URL(response.url);
    if (
      url.origin !== location.origin ||
      url.pathname.match(/^\/companies\/(\d+)(?:\/|$)/)?.[1] !== companyId
    )
      return;
    const page = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    const title =
      page.querySelector('meta[property="og:title"]')?.content || page.title;
    const count = title.match(/기업리뷰\s*([\d,]+)\s*건/)?.[1];
    if (count === undefined) return;
    const number = Number(count.replaceAll(",", ""));
    if (Number.isSafeInteger(number) && number >= 0) return number;
  } catch {
  } finally {
    clearTimeout(timer);
  }
}
