import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).messages = [];
    (window as any).chrome = {
      runtime: {
        sendMessage: async (message: any) => {
          (window as any).messages.push(message);
          return message.type === "jobplanetLinkContext"
            ? { ok: true, company: "샘플기업", selection: true }
            : { ok: true };
        },
      },
    };
  });
  await page.route("https://www.jobplanet.co.kr/**", (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: route.request().url().includes("/companies/123")
        ? "<title>샘플기업 4.2 리뷰평점</title><h1>샘플기업(주)</h1>"
        : '<main><a href="/companies/999"><h4>추천기업</h4></a><a href="/companies/123"><h4>샘플기업(주)</h4><span>4.2</span><button>팔로우</button></a></main>',
    }),
  );
});
test("choose a company in the Jobplanet panel, then explicitly confirm its rating", async ({
  page,
}) => {
  await page.goto(
    "https://www.jobplanet.co.kr/search/companies?query=샘플기업",
  );
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await expect(
    page.getByText("연결 대상: 샘플기업", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "추천기업 · 이 기업 확인" }),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "샘플기업(주) · 이 기업 확인", exact: true })
    .click();
  await expect(page).toHaveURL("https://www.jobplanet.co.kr/companies/123");
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await page
    .getByRole("button", { name: "이 회사가 맞아요 · 별점 저장", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("선택 완료");
  expect(await page.evaluate(() => (window as any).messages)).toContainEqual({
    type: "linkJobplanetCompany",
    expectedCompanyId: "123",
  });
});
test("choose no company from an empty search result in Jobplanet", async ({
  page,
}) => {
  await page.route("https://www.jobplanet.co.kr/**", (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: "<main><p>검색 결과가 없어요</p></main>",
    }),
  );
  await page.goto(
    "https://www.jobplanet.co.kr/search/companies?query=없는회사",
  );
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await expect(
    page.getByText(
      "검색 결과가 없습니다. 다른 표기로 검색하거나 아래에서 회사 없음을 선택해주세요.",
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "해당하는 회사가 없어요", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("회사 없음 선택 완료");
  expect(await page.evaluate(() => (window as any).messages)).toContainEqual({
    type: "confirmJobplanetMissing",
  });
});
