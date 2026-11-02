import { load } from "cheerio";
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
    return { state: "unavailable", name };
  return { state: "ok", name, rating, reviewCount };
}
export async function crawlCompany(value) {
  let url = companyUrl(value);
  for (let i = 0; i < 4; i++) {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "JobLedger/1.0 (public company metadata lookup)",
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
