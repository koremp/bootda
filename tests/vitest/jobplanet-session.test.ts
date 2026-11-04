import { afterEach, expect, it, vi } from "vitest";
import {
  jobplanetName,
  jobplanetSearchName,
  jobplanetQueries,
  jobplanetCompanyUrl,
  readJobplanetPage,
  readJobplanetSearchSelection,
  readJobplanetReviewCount,
} from "../../extension/jobplanet-lookup.js";
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});
it("reads the chosen visible search card without opening a detail page", () => {
  page(
    '<main><a href="/companies/1"><h4>샘플(주)</h4><img alt="로고 이미지" src="https://img.example/logo.png"><span><i class="jp-star-solid"></i></span><span>4.2</span><button>팔로우</button></a></main>',
  );
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    {},
  ] as unknown as DOMRectList);
  expect(
    readJobplanetSearchSelection({
      companyId: "1",
      name: "샘플(주)",
      query: "샘플",
    }),
  ).toMatchObject({
    state: "ok",
    rating: 4.2,
    logoUrl: "https://img.example/logo.png",
    url: "https://www.jobplanet.co.kr/companies/1",
  });
});
it("rejects stale queries, mismatched names and absent ratings on search cards", () => {
  page(
    '<main><a href="/companies/1"><h4>샘플(주)</h4><button>팔로우</button></a></main>',
  );
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    {},
  ] as unknown as DOMRectList);
  for (const input of [
    { companyId: "1", name: "샘플(주)", query: "이전검색" },
    { companyId: "1", name: "다른회사", query: "샘플" },
    { companyId: "1", name: "샘플(주)", query: "샘플" },
  ])
    expect(readJobplanetSearchSelection(input).state).toBe("unavailable");
});
it("preserves zero ratings and excludes hidden or recommended cards", () => {
  page(
    '<main><a href="/companies/1"><h4>샘플</h4><span><i class="jp-star-solid"></i></span><span>0.0</span><button>팔로우</button></a><a href="/companies/2"><h4>추천</h4><span><i class="jp-star-solid"></i></span><span>5.0</span></a></main>',
  );
  const rects = vi
    .spyOn(Element.prototype, "getClientRects")
    .mockReturnValue([{}] as unknown as DOMRectList);
  expect(
    readJobplanetSearchSelection({
      companyId: "1",
      name: "샘플",
      query: "샘플",
    }),
  ).toMatchObject({ state: "ok", rating: 0 });
  expect(
    readJobplanetSearchSelection({
      companyId: "2",
      name: "추천",
      query: "샘플",
    }).state,
  ).toBe("unavailable");
  rects.mockReturnValue([] as unknown as DOMRectList);
  expect(
    readJobplanetSearchSelection({
      companyId: "1",
      name: "샘플",
      query: "샘플",
    }).state,
  ).toBe("unavailable");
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
  expect(jobplanetQueries("샘플")).toEqual(["샘플"]);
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
it("reads the rating and review count from the rendered company page", async () => {
  page("<h1>샘플</h1>", "/companies/1/reviews/샘플");
  document.title = "샘플 2026년 하반기 채용 | 기업리뷰 12건, 4.2 리뷰평점";
  expect(
    await readJobplanetPage({
      companyId: "1",
      url: "https://www.jobplanet.co.kr/companies/1",
    }),
  ).toMatchObject({ state: "ok", name: "샘플", rating: 4.2 });
  expect(await readJobplanetPage({ companyId: "1" })).toHaveProperty(
    "reviewCount",
    12,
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

it("searches only the clean name after removing legal forms and trailing aliases", () => {
  for (const name of [
    "주식회사 맘편한세상(맘시터)",
    "(주)맘편한세상 (맘시터)",
    "맘편한세상(주)(맘시터)",
    "맘편한세상 (맘시터) (서비스)",
  ])
    expect(jobplanetQueries(name)).toEqual(["맘편한세상"]);
  expect(jobplanetSearchName("주성엔지니어링")).toBe("주성엔지니어링");
  expect(jobplanetSearchName("에이(중간)비(설명)")).toBe("에이(중간)비");
  expect(() => jobplanetSearchName("주식회사 (주)")).toThrow();
});

it("searches ATAD using its bare Korean name across legal forms and English aliases", () => {
  for (const name of [
    "아타드(주)(Atad Corp.)",
    "주식회사 아타드(Atad Corp.)",
    "아타드 주식회사 (Atad Corp.)",
    "㈜아타드(Atad Corp.)",
    "아타드(주)(ATAD Corp.",
  ])
    expect(jobplanetQueries(name)).toEqual(["아타드"]);
});

it("reads the review count using the logged-in page session without navigating", async () => {
  page("<main>Search results</main>");
  const fetcher = vi.fn().mockResolvedValue({
    ok: true,
    url: "https://www.jobplanet.co.kr/companies/123",
    text: async () => "<title>샘플 | 기업리뷰 1,020건, 3.5 리뷰평점</title>",
  });
  vi.stubGlobal("fetch", fetcher);
  expect(await readJobplanetReviewCount("123")).toBe(1020);
  expect(fetcher).toHaveBeenCalledWith(
    "/companies/123",
    expect.objectContaining({ credentials: "same-origin" }),
  );
  expect(location.pathname).toBe("/search/companies");
  fetcher.mockResolvedValue({
    ok: true,
    url: "https://www.jobplanet.co.kr/companies/123",
    text: async () => "<title>샘플 | 기업리뷰 0건, 0.0 리뷰평점</title>",
  });
  expect(await readJobplanetReviewCount("123")).toBe(0);
  fetcher.mockResolvedValue({
    ok: true,
    url: "https://www.jobplanet.co.kr/users/sign_in",
    text: async () => "<title>기업리뷰 20건</title>",
  });
  expect(await readJobplanetReviewCount("123")).toBeUndefined();
  fetcher.mockRejectedValue(Error("offline"));
  expect(await readJobplanetReviewCount("123")).toBeUndefined();
});
