import { readFileSync } from "node:fs";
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
        : '<main><a href="/companies/999"><h4>추천기업</h4></a><a href="/companies/123"><h4>샘플기업(주)</h4><span><i class="jp-star-solid"></i></span><span>4.2</span><button>팔로우</button></a></main>',
    }),
  );
});
test("confirm a company from its detail page", async ({ page }) => {
  await page.goto("https://www.jobplanet.co.kr/companies/123");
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

test("direct selection never automatically saves an exact match", async ({ page }) => {
  await page.goto("https://www.jobplanet.co.kr/search/companies?query=샘플기업");
  await page.evaluate(() => {
    document.querySelector("h4")!.textContent = "샘플기업";
    document.querySelector('a[href="/companies/123"] h4')!.textContent = "샘플기업";
    (window as any).chrome.runtime.sendMessage = async (message: any) => {
      (window as any).messages.push(message);
      return message.type === "jobplanetLinkContext" ? { ok: true, company: "샘플기업", selection: true, mode: "direct", requestId: "direct-1" } : { ok: true };
    };
  });
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await expect(page.locator("#boot-da-company-link")).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).messages.some((m: any) => m.type === "revealJobplanetSelection"))).toBe(true);
  expect(await page.evaluate(() => (window as any).messages.some((m: any) => m.type === "selectJobplanetSearchCompany"))).toBe(false);
  await page.locator('main > a[href="/companies/123"] h4').click();
  await expect(page.getByRole("status")).toContainText("선택 완료");
});

test("automatic mismatch hides selection controls and defers without manual selection", async ({ page }) => {
  await page.goto("https://www.jobplanet.co.kr/search/companies?query=샘플기업");
  await page.evaluate(() => {
    (window as any).chrome.runtime.sendMessage = async (message: any) => {
      (window as any).messages.push(message);
      return message.type === "jobplanetLinkContext"
        ? { ok: true, company: "샘플기업", selection: true, mode: "automatic", requestId: "auto-1" }
        : { ok: true };
    };
  });
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await expect(page.locator("#boot-da-company-link")).toBeHidden();
  await expect.poll(() => page.evaluate(() => (window as any).messages.some(
    (message: any) => message.type === "revealJobplanetSelection" && message.expectedRequestId === "auto-1",
  )), { timeout: 1500 }).toBe(true);
  expect(await page.evaluate(() => (window as any).messages.some(
    (message: any) => message.type === "selectJobplanetSearchCompany",
  ))).toBe(false);
});

for (const scenario of [
  { label: "exact name", names: ["샘플기업"], rating: "4.2", count: 1 },
  { label: "legal suffix differs", names: ["샘플기업(주)"], rating: "4.2", count: 0 },
  { label: "duplicate names", names: ["샘플기업", "샘플기업"], rating: "4.2", count: 0 },
  { label: "missing rating", names: ["샘플기업"], rating: "", count: 0 },
]) {
  test(`automatic company linking: ${scenario.label}`, async ({ page }) => {
    await page.route("https://www.jobplanet.co.kr/**", (route) =>
      route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: "<main>" + scenario.names.map((name, index) =>
          `<a href="/companies/${123 + index}"><h4>${name}</h4><span><i class="jp-star-solid"></i></span><span>${scenario.rating}</span><button>팔로우</button></a>`,
        ).join("") + "</main>",
      }),
    );
    await page.goto("https://www.jobplanet.co.kr/search/companies?query=샘플기업");
    await page.addScriptTag({ path: "extension/jobplanet-page.js" });
    await expect(page.locator("#boot-da-company-link")).toBeVisible();
    if (scenario.count) await expect(page.getByRole("status")).toContainText("선택 완료");
    // Trigger another render to verify automatic saves are not repeated.
    await page.evaluate(() => document.body.append(document.createElement("div")));
    await page.waitForTimeout(350);
    const selections = await page.evaluate(() => (window as any).messages.filter(
      (message: any) => message.type === "selectJobplanetSearchCompany",
    ));
    expect(selections).toHaveLength(scenario.count);
    if (scenario.count) expect(selections[0]).toMatchObject({
      expectedCompanyId: "123", expectedName: "샘플기업", expectedQuery: "샘플기업",
    });
    if (scenario.count) {
      await page.waitForTimeout(2100);
      expect(await page.evaluate(() => (window as any).messages.some(
        (message: any) => message.type === "revealJobplanetSelection",
      ))).toBe(false);
    } else {
      await expect.poll(() => page.evaluate(() => (window as any).messages.some(
        (message: any) => message.type === "revealJobplanetSelection",
      ))).toBe(true);
    }
  });
}
test("choose no company from an empty search result in Jobplanet", async ({
  page,
}) => {
  await page.route("https://www.jobplanet.co.kr/**", (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: "<main><nav>전체 기업 채용 공고</nav><aside>추천 기업</aside><section><h2>기업 <span>0</span></h2><p>검색 결과가 없어요</p></section></main>",
    }),
  );
  await page.goto(
    "https://www.jobplanet.co.kr/search/companies?query=없는회사",
  );
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await expect(
    page.getByText(
      "검색 결과가 없습니다. 다른 표기로 검색하거나 ‘해당하는 회사가 없어요.’ 버튼을 눌러주세요.",
    ),
  ).toBeVisible();
  expect(
    await page
      .locator("#boot-da-company-link")
      .evaluate((element) => element.previousElementSibling?.textContent),
  ).toBe("기업 0");
  await expect(page.locator("#boot-da-company-link")).toHaveCSS(
    "position",
    "static",
  );
  await page
    .getByRole("button", { name: "해당하는 회사가 없어요.", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("회사 없음 선택 완료");
  expect(await page.evaluate(() => (window as any).messages)).toContainEqual({
    type: "confirmJobplanetMissing",
  });
});

test("choose directly from the company search page without navigation", async ({
  page,
}) => {
  const url =
    "https://www.jobplanet.co.kr/search/companies?query=" +
    encodeURIComponent("샘플기업");
  await page.goto(url);
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await page.locator('main > a[href="/companies/123"] h4').click();
  await expect(page).toHaveURL(url);
  await expect(page.getByRole("status")).toContainText("선택 완료");
  expect(await page.evaluate(() => (window as any).messages)).toContainEqual({
    type: "selectJobplanetSearchCompany",
    expectedCompanyId: "123",
    expectedName: "샘플기업(주)",
    expectedQuery: "샘플기업",
  });
});

test("the supplied company grid highlights and selects the original card with a tooltip", async ({
  page,
}) => {
  const html = readFileSync(
    "tests/fixtures/jobplanet-company-grid.html",
    "utf8",
  );
  await page.route("https://www.jobplanet.co.kr/search/companies?**", (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body:
        "<style>.searchWrap{width:min(1060px,100%)}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.grid>a>div{min-height:278px;padding:20px;background:white;border:1px solid #ddd;border-radius:12px}</style>" +
        html,
    }),
  );
  const url =
    "https://www.jobplanet.co.kr/search/companies?query=" +
    encodeURIComponent("튜링");
  await page.goto(url);
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  const card = page.locator(
    '.searchWrap .grid > a[href="https://www.jobplanet.co.kr/companies/350256"]',
  );
  const panel = page.locator("#boot-da-company-link");
  await expect(panel).toHaveCSS("position", "static");
  await expect(panel).toHaveCSS("margin-bottom", "24px");
  await expect(
    panel.getByRole("heading", { name: "평점을 가져올 회사를 선택해주세요" }),
  ).toBeVisible();
  await expect(panel.locator("#candidates")).toBeEmpty();
  await expect(
    panel.getByText("붙다 · 회사 선택 모드", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".searchWrap")).toHaveClass(/bootda-results-area/);
  await expect(
    panel.getByRole("button", { name: "해당하는 회사가 없어요.", exact: true }),
  ).toBeVisible();
  expect(
    await panel.evaluate((element) =>
      element.nextElementSibling?.classList.contains("grid"),
    ),
  ).toBe(true);
  await expect(card).toHaveAttribute("data-bootda-company-choice", "");
  await expect(card.locator(":scope > div").first()).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(card.locator(".bootda-company-choice-badge")).toBeVisible();
  await expect(card.locator(".bootda-company-choice-badge")).toHaveText(
    "선택 가능 · 카드 클릭",
  );
  await card.hover();
  await expect(card.getByRole("tooltip")).toHaveText(
    "이 회사로 선택하시겠어요?",
  );
  await expect(card.getByRole("tooltip")).toBeVisible();
  await expect(card.locator(":scope > div").first()).toHaveCSS(
    "background-color",
    "rgb(245, 248, 246)",
  );
  await card.getByRole("heading", { name: "(주)튜링", exact: true }).click();
  await expect(page).toHaveURL(url);
  await expect(card.getByRole("tooltip")).toHaveText("이 회사로 선택했습니다.");
  await expect(card.locator(".bootda-company-choice-badge")).toHaveText(
    "✓ 선택 완료",
  );
  await expect(card.locator(":scope > div").first()).toHaveCSS(
    "background-color",
    "rgb(229, 244, 233)",
  );
  await expect(page.locator("[data-bootda-selected]")).toHaveCount(1);
  const other = page.locator(
    '.searchWrap .grid > a[href="https://www.jobplanet.co.kr/companies/266635"]',
  );
  await expect(other.locator(":scope > div").first()).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await other.locator("h4").click();
  await expect(page.locator("[data-bootda-selected]")).toHaveCount(1);

  expect(await page.evaluate(() => (window as any).messages)).toContainEqual({
    type: "selectJobplanetSearchCompany",
    expectedCompanyId: "350256",
    expectedName: "(주)튜링",
    expectedQuery: "튜링",
  });
});
test("follow buttons remain independent and keyboard focus can select a grid card", async ({
  page,
}) => {
  await page.goto(
    "https://www.jobplanet.co.kr/search/companies?query=샘플기업",
  );
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  const card = page.locator('main > a[href="/companies/123"]');
  await expect(card).toHaveAttribute("data-bootda-company-choice", "");
  await page.evaluate(() => {
    (window as any).followed = false;
    document
      .querySelector('main > a[href="/companies/123"] button')!
      .addEventListener("click", (event) => {
        event.preventDefault();
        (window as any).followed = true;
      });
  });
  await card.getByRole("button", { name: "팔로우", exact: true }).click();
  expect(await page.evaluate(() => (window as any).followed)).toBe(true);
  expect(
    (await page.evaluate(() => (window as any).messages)).filter(
      (message: any) => message.type === "selectJobplanetSearchCompany",
    ),
  ).toHaveLength(0);
  await card.focus();
  await card.press("Enter");
  await expect(page.getByRole("status")).toContainText("선택 완료");
});

test("fixed progress receives the final storage result from BootDa", async ({
  page,
}) => {
  await page.goto(
    "https://www.jobplanet.co.kr/search/companies?query=샘플기업",
  );
  await page.evaluate(() => {
    const runtime = (window as any).chrome.runtime;
    runtime.id = "test-extension";
    runtime.onMessage = {
      addListener: (listener: any) => {
        (window as any).progressListener = listener;
      },
    };
    runtime.sendMessage = async () => ({
      ok: true,
      company: "샘플기업",
      selection: true,
      progress: {
        total: 3,
        completed: 1,
        current: 2,
        label: "샘플기업 · 회사 선택 대기",
      },
    });
  });
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  const progress = page.locator("#bootda-jobplanet-progress");
  await expect(progress).toHaveCSS("position", "fixed");
  await expect(progress).toContainText("1 / 3개 완료 (33%) · 2번째 회사");
  await page.evaluate(() =>
    (window as any).progressListener(
      {
        type: "jobplanetProgress",
        progress: { total: 3, completed: 3, current: 3, label: "저장 완료" },
      },
      { id: "test-extension" },
    ),
  );
  await expect(progress).toContainText("3 / 3개 완료 (100%)");
  await expect(progress.locator("progress")).toHaveJSProperty("value", 3);
});

test("highlights the company count and results from the supplied full page and cleans up on cancel", async ({
  page,
}) => {
  await page.route("https://www.jobplanet.co.kr/search/companies?**", (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: readFileSync("tests/fixtures/jobplanet-full-search.html", "utf8"),
    }),
  );
  await page.goto(
    "https://www.jobplanet.co.kr/search/companies?query=이에스티소프트",
  );
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  const results = page.locator(".searchWrap");
  await expect(results).toHaveClass(/bootda-results-area/);
  await expect(page.locator(".bootda-results-heading")).toContainText("기업");
  await expect(results).toHaveCSS("border-left-color", "rgb(126, 157, 200)");
  await expect(results).toHaveCSS("background-color", "rgb(242, 246, 252)");
  await expect(page.locator(".bootda-results-heading")).toHaveCSS(
    "background-color",
    "rgb(242, 246, 252)",
  );
  await expect(
    page
      .locator("#boot-da-company-link")
      .getByText("연결할 회사 · 샘플기업", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("selection-area.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "연결 패널 닫기" }).click();
  await expect(results).not.toHaveClass(/bootda-results-area/);
  await expect(page.locator(".bootda-results-heading")).toHaveCount(0);
  await expect(page.locator("[data-bootda-company-choice]")).toHaveCount(0);
});

test("opens saved original postings and excludes duplicate or unsafe links", async ({
  page,
  context,
}) => {
  await context.route(
    "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=123",
    (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<h1>Original posting</h1>",
      }),
  );
  await page.goto("https://www.jobplanet.co.kr/search/companies?query=아타드");
  await page.evaluate(() => {
    (window as any).chrome.runtime.sendMessage = async () => ({
      ok: true,
      company: "아타드",
      selection: true,
      postings: [
        {
          title: "서버 개발자",
          url: "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=123",
        },
        {
          title: "중복",
          url: "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=123",
        },
        { title: "디자이너", url: "https://www.wanted.co.kr/wd/456" },
        { title: "잘못된 링크", url: "javascript:alert(1)" },
      ],
    });
  });
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  const postings = page.locator("#jobplanet-job-postings");
  await expect(postings.getByRole("link")).toHaveCount(2);
  await expect(postings).toContainText("붙다에 저장된 채용공고");
  await expect(
    postings.getByRole("link", {
      name: "디자이너 원문 보기 (새 탭)",
      exact: true,
    }),
  ).toHaveAttribute("href", "https://www.wanted.co.kr/wd/456");
  const popup = page.waitForEvent("popup");
  await postings
    .getByRole("link", { name: "서버 개발자 원문 보기 (새 탭)", exact: true })
    .click();
  const original = await popup;
  await expect(original).toHaveURL(
    "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=123",
  );
  expect(new URL(page.url()).pathname).toBe("/search/companies");
  await expect(page.locator("[data-bootda-company-choice]")).toHaveCount(1);
});

test("shows no saved original link without generating a hiring search URL", async ({
  page,
}) => {
  await page.goto(
    "https://www.jobplanet.co.kr/search/companies?query=샘플기업",
  );
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await expect(page.locator("#jobplanet-job-postings")).toContainText(
    "저장된 채용공고 원문 링크가 없습니다.",
  );
  await expect(
    page.locator("#jobplanet-job-postings").getByRole("link"),
  ).toHaveCount(0);
});
