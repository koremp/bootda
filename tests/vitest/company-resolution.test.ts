import { it, expect, vi } from "vitest";
import { resolveCompany, parseCompanyCandidates } from "@/lib/jobplanet.mjs";
it("deduplicates company links but never equates similar company names", () => {
  const html =
    '<a href="/companies/12"><h2>테스트(주)</h2>3.8</a><a href="/companies/12/reviews">리뷰</a><a href="/companies/13"><h2>테스트서비스</h2>4.2</a>';
  expect(parseCompanyCandidates(html)).toEqual([
    { name: "테스트(주)", url: "https://www.jobplanet.co.kr/companies/12" },
    { name: "테스트서비스", url: "https://www.jobplanet.co.kr/companies/13" },
  ]);
});
it("automatically resolves a single exact company and caches discovery", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  fetch
    .mockResolvedValueOnce(
      new Response(
        '<a href="/companies/91"><h2>자동연결테스트(주)</h2>3.8</a>',
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        "<h1>자동연결테스트</h1><title>기업리뷰 10건, 3.8 리뷰평점</title>",
        { headers: { "Content-Type": "text/html" } },
      ),
    );
  const result = await resolveCompany("자동연결테스트");
  expect(result).toMatchObject({
    matched: true,
    rating: 3.8,
    reviewCount: 10,
    url: "https://www.jobplanet.co.kr/companies/91",
  });
  await resolveCompany("자동연결테스트");
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("never marks blocked pages as absent", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response("", { status: 403 }),
  );
  expect(await resolveCompany("차단상태테스트")).toMatchObject({
    state: "blocked",
  });
});
it("keeps ambiguous and absent company results distinct", async () => {
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response(
        '<a href="/companies/1"><h2>동명이인(주)</h2></a><a href="/companies/2"><h2>주식회사 동명이인</h2></a>',
      ),
    )
    .mockResolvedValueOnce(new Response("<p>검색 결과가 없습니다</p>"));
  expect(await resolveCompany("동명이인")).toMatchObject({
    state: "ambiguous",
  });
  expect(await resolveCompany("없는회사테스트")).toMatchObject({
    state: "missing",
  });
});
