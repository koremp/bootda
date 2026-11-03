import { afterEach, expect, it, vi } from "vitest";
import {
  jobplanetName,
  jobplanetQueries,
  jobplanetCompanyUrl,
  readJobplanetPage,
} from "../../extension/jobplanet-lookup.js";
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});
function page(html: string, path = "/search/companies?query=샘플") {
  const url = new URL(path, "https://www.jobplanet.co.kr");
  vi.stubGlobal("location", url);
  document.body.innerHTML = '<a href="/my_career">프로필</a>' + html;
}
it("normalizes legal forms without removing 주 from a real company name", () => {
  expect(jobplanetName("주식회사 샘플")).toBe(jobplanetName("샘플(주)"));
  expect(jobplanetName("주 샘플")).toBe("샘플");
  expect(jobplanetName("주성엔지니어링")).toBe("주성엔지니어링");
  expect(jobplanetQueries("샘플")).toEqual([
    "샘플",
    "(주)샘플",
    "주식회사 샘플",
  ]);
});
it("reads rendered result headings and excludes the recommendation carousel", async () => {
  page(
    '<main><a href="/companies/999"><h4>추천기업</h4></a><a href="/companies/1"><h4>샘플(주)</h4><span>4.2</span><button>팔로우</button></a><a href="/companies/2"><h4>샘플</h4><button>팔로우</button></a></main>',
  );
  expect(await readJobplanetPage({ query: "샘플" })).toMatchObject({
    state: "ambiguous",
    candidates: [
      { name: "샘플(주)", url: "https://www.jobplanet.co.kr/companies/1" },
      { name: "샘플", url: "https://www.jobplanet.co.kr/companies/2" },
    ],
  });
});
it("reads only the star rating from the rendered company page", async () => {
  page("<h1>샘플</h1>", "/companies/1/reviews/샘플");
  document.title = "샘플 2026년 하반기 채용 | 기업리뷰 12건, 4.2 리뷰평점";
  expect(
    await readJobplanetPage({
      companyId: "1",
      url: "https://www.jobplanet.co.kr/companies/1",
    }),
  ).toMatchObject({ state: "ok", name: "샘플", rating: 4.2 });
  expect(await readJobplanetPage({ companyId: "1" })).not.toHaveProperty(
    "reviewCount",
  );
});
it("preserves a genuine zero rating", async () => {
  page("<h1>누리하우스</h1>", "/companies/544822/reviews/누리하우스");
  document.title = "누리하우스 2026년 하반기 채용 | 기업리뷰 0건, 0.0 리뷰평점";
  expect(await readJobplanetPage({ companyId: "544822" })).toMatchObject({
    state: "ok",
    rating: 0,
  });
});
it("reports explicit no results even with recommendation cards", async () => {
  page(
    '<main><a href="/companies/999"><h4>추천기업</h4></a><p>검색 결과가 없어요</p></main>',
  );
  expect(await readJobplanetPage({ query: "샘플" })).toMatchObject({
    state: "missing",
    candidates: [],
  });
});
it("refuses changed company pages, login redirects and unsafe URLs", async () => {
  page("<h1>다른회사</h1>", "/companies/2");
  expect((await readJobplanetPage({ companyId: "1" })).state).toBe(
    "unavailable",
  );
  page("", "/users/sign_in");
  expect((await readJobplanetPage({ query: "샘플" })).state).toBe(
    "unavailable",
  );
  expect(() =>
    jobplanetCompanyUrl("https://evil.example/companies/1"),
  ).toThrow();
});
