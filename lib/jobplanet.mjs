import { companyKey } from "./career.mjs";
import { load } from "cheerio";
import { logoUrl } from "../shared/core.mjs";
export function companyUrl(value) {
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    u.hostname !== "www.jobplanet.co.kr" ||
    u.port ||
    u.username ||
    u.password ||
    !/^\/companies\/\d+(?:\/reviews(?:\/[^/]*)?)?\/?$/.test(u.pathname)
  )
    throw Error("잡플래닛 기업 페이지의 HTTPS 주소만 사용할 수 있습니다.");
  return u.origin + u.pathname;
}
export function parseCompany(html) {
  const $ = load(html);
  const meta =
    $('meta[property="og:title"]').attr("content") || $("title").text();
  const name = $("h1").first().text().trim();
  const logo = $('img[alt*="로고"],.company_logo img,.company-logo img').first();
  const image = logo.attr("data-src") || logo.attr("src");
  let logoValue;
  try { if(image) logoValue = logoUrl(new URL(image, "https://www.jobplanet.co.kr").href); } catch {}
  const ratingText = meta.match(/([0-5]\.\d)\s*(?:리뷰평점|평점)/)?.[1];
  const countText = meta.match(/기업리뷰\s*([\d,]+)\s*건/)?.[1];
  let rating = ratingText ? Number(ratingText) : undefined;
  let reviewCount = countText
    ? Number(countText.replaceAll(",", ""))
    : undefined;
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      for (const x of Array.isArray(data) ? data : [data]) {
        const a = x.aggregateRating;
        if (a && Number(a.bestRating || 5) === 5) {
          const n = Number(a.ratingValue);
          if (Number.isFinite(n) && n >= 0 && n <= 5) rating = n;
          const c = Number(a.reviewCount);
          if (Number.isSafeInteger(c) && c >= 0) reviewCount = c;
        }
      }
    } catch {}
  });
  if (rating === undefined && reviewCount === undefined)
    return { state: "unavailable", name, ...(logoValue ? {logoUrl:logoValue} : {}) };
  return { state: "ok", name, rating, reviewCount, ...(logoValue ? {logoUrl:logoValue} : {}) };
}
export async function crawlCompany(value) {
  let url = companyUrl(value);
  for (let i = 0; i < 4; i++) {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "BootDa/1.0 (public company metadata lookup)",
        Accept: "text/html",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const target = response.headers.get("location");
      if (!target) return { state: "unavailable" };
      url = companyUrl(new URL(target, url).href);
      continue;
    }
    if ([403, 429].includes(response.status)) return { state: "blocked" };
    if (response.status === 404 || response.status === 410)
      return { state: "missing" };
    if (!response.ok) return { state: "unavailable" };
    if (!response.headers.get("content-type")?.includes("text/html"))
      return { state: "unavailable" };
    const reader = response.body.getReader();
    let text = "",
      size = 0;
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 3000000) {
        await reader.cancel();
        return { state: "unavailable" };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { ...parseCompany(text), url, checkedAt: new Date().toISOString() };
  }
  return { state: "unavailable" };
}

export function parseCompanyCandidates(html) {
  const $ = load(html),
    candidates = new Map();
  for (const el of $('a[href*="/companies/"]').toArray()) {
    const a = $(el);
    let url;
    try {
      url = companyUrl(
        new URL(a.attr("href"), "https://www.jobplanet.co.kr").href,
      );
    } catch {
      continue;
    }
    const id = new URL(url).pathname.match(/companies\/(\d+)/)[1];
    let name =
      a.find(".company_name,.company-name,.name,h2,h3").first().text().trim() ||
      a.attr("title") ||
      a.attr("aria-label") ||
      a.text().replace(/\s+/g, " ").trim();
    name = name.split(/(?=[0-5]\.\d(?:\s|$))/)[0].trim();
    if (
      !name ||
      name.length > 100 ||
      ["리뷰", "기업리뷰", "채용"].includes(name)
    )
      continue;
    candidates.set(id, {
      name,
      url: "https://www.jobplanet.co.kr/companies/" + id,
    });
  }
  return [...candidates.values()].slice(0, 10);
}
const discoveryCache = new Map();
export async function resolveCompany(company) {
  const normalized = companyKey(company);
  if (!normalized || company.length > 100)
    throw Error("회사명은 1~100자로 입력하세요.");
  const cached = discoveryCache.get(normalized);
  if (cached && cached.until > Date.now()) return cached.result;
  const response = await fetch(
    "https://www.jobplanet.co.kr/search?query=" + encodeURIComponent(company),
    {
      headers: {
        "User-Agent": "BootDa/1.0 (company discovery)",
        Accept: "text/html",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    },
  );
  let result;
  if ([403, 429, 301, 302, 303, 307, 308].includes(response.status))
    result = { state: "blocked" };
  else if (!response.ok) result = { state: "unavailable" };
  else {
    const reader = response.body?.getReader();
    let html = "",
      size = 0;
    const decoder = new TextDecoder();
    if (!reader) return { state: "unavailable" };
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 3000000) {
        await reader.cancel();
        return { state: "unavailable" };
      }
      html += decoder.decode(value, { stream: true });
    }
    html += decoder.decode();
    const candidates = parseCompanyCandidates(html),
      exact = candidates.filter((c) => companyKey(c.name) === normalized);
    if (exact.length === 1) {
      const detail = await crawlCompany(exact[0].url);
      result = {
        ...detail,
        url: exact[0].url,
        name: exact[0].name,
        matched: true,
      };
    } else if (candidates.length) result = { state: "ambiguous", candidates };
    else if (
      /검색\s*결과가?\s*없|일치하는\s*기업이\s*없/.test(
        load(html)("body").text(),
      )
    )
      result = { state: "missing" };
    else result = { state: "unavailable" };
  }
  result.checkedAt = new Date().toISOString();
  if (discoveryCache.size > 500) discoveryCache.clear();
  discoveryCache.set(normalized, {
    result,
    until: Date.now() + (result.state === "blocked" ? 300000 : 3600000),
  });
  return result;
}
