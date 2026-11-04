import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
async function mockApi(page: Page) {
  let rows = [
    {
      source: "saramin",
      applicationId: "1",
      company: "샘플기업",
      position: "프론트엔드",
      appliedAt: "2026-11-02",
      status: "지원완료",
      url: "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=123",
      notes: "",
      history: [],
      dbKey: "a".repeat(64),
      revision: 1,
    },
    {
      source: "saramin",
      applicationId: "2",
      company: "샘플기업",
      position: "백엔드",
      appliedAt: "2026-11-01",
      status: "면접예정",
      url: "",
      notes: "",
      history: [],
      dbKey: "b".repeat(64),
      revision: 1,
    },
  ];
  await page.route("**/api/applications", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { records: rows, userId: "e2e-user" } });
    const { records } = route.request().postDataJSON();
    for (const action of records) {
      if (action.op === "delete")
        rows = rows.filter((r) => r.dbKey !== action.key);
      else {
        const old = rows.find((r) => r.dbKey === action.previousKey);
        if (old)
          Object.assign(old, action.data, { revision: old.revision + 1 });
      }
    }
    return route.fulfill({ json: { result: {}, userId: "e2e-user" } });
  });
  await page.route("**/api/jobplanet", (route) =>
    route.fulfill({
      json: {
        state: "ok",
        matched: true,
        url: "https://www.jobplanet.co.kr/companies/123",
        name: "샘플기업",
        rating: 4.1,
        reviewCount: 20,
      },
    }),
  );
}
test.beforeEach(async ({ page }) => mockApi(page));
test("login form validates fields and changes signup mode", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(
    page.getByRole("button", { name: "Google로 계속하기" }),
  ).toBeVisible();
  await expect(page.getByLabel("이메일", { exact: true })).toHaveAttribute(
    "type",
    "email",
  );
  await page.getByRole("button", { name: "이메일로 회원가입" }).click();
  await expect(page.getByLabel("비밀번호")).toHaveAttribute("minlength", "8");
});
test("deletion requires local modal approval and supports cancellation", async ({
  page,
}) => {
  let browserDialogs = 0;
  page.on("dialog", async (dialog) => {
    browserDialogs++;
    await dialog.dismiss();
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "샘플기업 삭제", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "샘플기업 삭제", exact: true }),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: "샘플기업 삭제", exact: true })
    .first()
    .click();
  await dialog.getByRole("button", { name: "삭제하기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "샘플기업 삭제", exact: true }),
  ).toHaveCount(1);
  expect(browserDialogs).toBe(0);
});
test("kanban saves status and the explicitly selected Jobplanet rating", async ({
  page,
}) => {
  await page.goto("/kanban");
  await expect(
    page.getByRole("heading", { name: "한눈에 보는 지원 여정." }),
  ).toBeVisible();
  const card = page.locator("article").filter({ hasText: "프론트엔드" });
  await card.getByLabel("샘플기업 지원 상태").selectOption("합격");
  await expect(card.getByLabel("샘플기업 지원 상태")).toHaveValue("합격");
  await page.evaluate(() => {
    const messages: any[] = [];
    (window as any).jobplanetMessages = messages;
    (window as any).chrome = {
      runtime: {
        id: "e2e-extension",
        onMessage: {
          addListener: (listener: any) => {
            (window as any).confirmJobplanetSelection = () => {
              const request = messages.find(
                (m) => m.type === "lookupJobplanet",
              );
              listener(
                {
                  type: "jobplanetSelectionResult",
                  id: request.requestId,
                  result: {
                    state: "ok",
                    matched: true,
                    url: "https://www.jobplanet.co.kr/companies/123",
                    rating: 4.1,
                  },
                },
                { id: "e2e-extension" },
                () => {},
              );
            };
          },
        },
        sendMessage: async (message: any) => {
          messages.push(message);
          return message.type === "jobplanetBridgePing"
            ? { ok: true, version: "e2e" }
            : { pending: true };
        },
      },
    };
  });
  await page.addScriptTag({ path: "extension/jobplanet-webapp.js" });
  expect(await page.evaluate(() => (window as any).jobplanetMessages)).toEqual(
    [],
  );
  await page
    .getByRole("button", { name: "미연결 회사 평점 검색", exact: true })
    .click();
  await page.getByRole("button", { name: "검색 시작", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).jobplanetMessages))
    .toMatchObject([
      { type: "jobplanetBridgePing" },
      {
        type: "lookupJobplanet",
        input: { company: "샘플기업" },
        requestId: expect.any(String),
      },
    ]);
  await expect(
    page
      .getByRole("status")
      .filter({
        hasText: /선택한 기업 평점 저장 완료|잡플래닛 평점 검색 완료/,
      }),
  ).toHaveCount(0);
  await page.evaluate(() => (window as any).confirmJobplanetSelection());
  await expect(
    page
      .getByRole("status")
      .filter({
        hasText: /선택한 기업 평점 저장 완료|잡플래닛 평점 검색 완료/,
      }),
  ).toBeVisible();
  const restored = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/applications") &&
      response.request().method() === "GET",
  );
  await page.reload();
  const { records } = await (await restored).json();
  expect(records).toHaveLength(2);
  expect(records.every((row: any) => row.jobplanet?.rating === 4.1)).toBe(true);
  await expect(
    page
      .locator("article")
      .filter({ hasText: "프론트엔드" })
      .getByLabel("샘플기업 지원 상태"),
  ).toHaveValue("합격");
});
test("search debounce filters records and posting URL retains its identifier", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "공고 보기" })).toHaveAttribute(
    "href",
    /rec_idx=123/,
  );
  await page.getByRole("textbox", { name: "검색", exact: true }).fill("백엔드");
  await expect(
    page.getByRole("button", { name: "샘플기업 삭제", exact: true }),
  ).toHaveCount(1);
  await expect(page.getByText("백엔드", { exact: true })).toBeVisible();
});

test("extension has a dedicated account connection page with guarded approval", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let state: any = { records: [], syncOutbox: [] };
    (window as any).chrome = {
      storage: {
        local: { get: async () => state },
        onChanged: { addListener: () => {} },
      },
      tabs: { query: async () => [], create: async () => {} },
      runtime: {
        sendMessage: async (message: any) => {
          await new Promise((resolve) => setTimeout(resolve, 80));
          if (message.type === "checkSyncAccount")
            return {
              ok: true,
              userId: "e2e-account",
              email: "e2e@example.test",
            };
          if (message.type === "connectSync") {
            state = {
              ...state,
              syncConnection: {
                userId: "e2e-account",
                email: "e2e@example.test",
                origin: message.origin,
              },
            };
            return { ok: true };
          }
          if (message.type === "disconnectSync") {
            delete state.syncConnection;
            return { ok: true };
          }
          return { ok: true };
        },
      },
    };
  });
  await page.route("**/extension/*", async (route) => {
    const filename = new URL(route.request().url()).pathname.split("/").at(-1)!;
    if (
      !["connection.html", "connection.js", "connection.css"].includes(filename)
    )
      return route.abort();
    const body = await readFile(
      new URL("../../extension/" + filename, import.meta.url),
    );
    return route.fulfill({
      body,
      contentType: filename.endsWith(".js")
        ? "application/javascript"
        : filename.endsWith(".css")
          ? "text/css"
          : "text/html",
    });
  });
  await page.goto("/extension/connection.html");
  await expect(
    page.getByRole("heading", { name: "지원 기록을 내 계정에 연결하세요." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "확인한 계정 연결" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "로그인 계정 확인" }).click();
  await expect(page.locator("#detected")).toContainText("e2e@example.test");
  await page.getByRole("button", { name: "확인한 계정 연결" }).click();
  await expect(page.locator("#connection")).toContainText("e2e@example.test");
  await expect(
    page.getByRole("button", { name: "로그인 계정 확인" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "연결 해제", exact: true }).click();
  await expect(page.locator("#connection")).toContainText(
    "아직 연결된 계정이 없습니다.",
  );
});

test("company context menu opens an encoded Jobplanet search and closes with Escape", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "샘플기업", exact: true })
    .first()
    .click({ button: "right" });
  const menu = page.getByRole("menu", { name: "회사 메뉴" });
  await expect(menu).toBeVisible();
  const search = menu.getByRole("menuitem", { name: "잡플래닛에서 찾아 연결" });
  expect(
    new URL((await search.getAttribute("href"))!).searchParams.get("query"),
  ).toBe("샘플기업");
  await expect(search).toHaveAttribute("target", "_blank");
  await expect(search).toHaveAttribute("data-boot-da-company", "샘플기업");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});
test("repeated company applications expand separately by application date", async ({
  page,
}) => {
  await page.goto("/?view=companies");
  await page.getByText("플랫폼·지원일별 기록 보기", { exact: true }).click();
  const recent = page.getByText("2026-11-02", { exact: true }),
    older = page.getByText("2026-11-01", { exact: true });
  await expect(recent).toBeVisible();
  await recent.click();
  const recentGroup = recent.locator("..").locator("..");
  await expect(
    recentGroup.getByText("프론트엔드", { exact: true }),
  ).toBeVisible();
  const olderGroup = older.locator("..").locator("..");
  await expect(
    olderGroup.getByText("백엔드", { exact: true }),
  ).not.toBeVisible();
  await older.click();
  await expect(olderGroup.getByText("백엔드", { exact: true })).toBeVisible();
  await expect(
    recentGroup.getByText("프론트엔드", { exact: true }),
  ).toBeVisible();
});
test("Jobplanet page has an in-page confirmation button for the bound company", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).chrome = {
      runtime: {
        sendMessage: async (message: any) =>
          message.type === "jobplanetLinkContext"
            ? { ok: true, company: "샘플기업", email: "e2e@example.test" }
            : { ok: true, matchedRows: 2 },
      },
    };
  });
  await page.route("https://www.jobplanet.co.kr/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body><h1>샘플기업(주)</h1></body></html>",
    }),
  );
  await page.goto("https://www.jobplanet.co.kr/companies/123/reviews");
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await expect(
    page.getByText("연결 대상: 샘플기업", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "이 기업 페이지 연결하기" }).click();
  await expect(page.getByRole("status")).toContainText(
    "연결 완료 · 붙다에서 기업 정보를 확인해주세요.",
  );
});

test("late context responses cannot replace the panel after company navigation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).contexts = [];
    (window as any).chrome = {
      runtime: {
        sendMessage: async () =>
          new Promise((resolve) => (window as any).contexts.push(resolve)),
      },
    };
  });
  await page.route("https://www.jobplanet.co.kr/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body><h1>이전기업</h1></body></html>",
    }),
  );
  await page.goto("https://www.jobplanet.co.kr/companies/123");
  await page.addScriptTag({ path: "extension/jobplanet-page.js" });
  await page.waitForFunction(() => (window as any).contexts.length === 1);
  await page.evaluate(() => {
    history.pushState({}, "", "/companies/456");
    document.querySelector("h1")!.textContent = "현재기업";
  });
  await page.waitForFunction(() => (window as any).contexts.length === 2);
  await page.evaluate(() =>
    (window as any).contexts[1]({ ok: true, company: "정상대상" }),
  );
  await expect(
    page.getByText("현재 기업: 현재기업", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() =>
    (window as any).contexts[0]({ ok: true, company: "늦게온대상" }),
  );
  await expect(
    page.getByText("연결 대상: 정상대상", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("연결 대상: 늦게온대상", { exact: true }),
  ).toHaveCount(0);
});

for (const attribute of ["data-job-ledger-company", "data-boot-da-company"]) {
  test(`webapp content script binds company links with ${attribute}`, async ({
    page,
  }) => {
    await page.route("**/link-compatibility", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<meta charset="utf-8"><a href="https://www.jobplanet.co.kr/search?query=test" ${attribute}="샘플기업"><span>기업 연결</span></a>`,
      }),
    );
    await page.goto("/link-compatibility");
    await page.evaluate(() => {
      (window as any).sent = [];
      (window as any).chrome = {
        runtime: {
          sendMessage: async (message: any) => {
            (window as any).sent.push(message);
            return { ok: true };
          },
        },
      };
    });
    await page.addScriptTag({ path: "extension/jobplanet-webapp.js" });
    await page.getByText("기업 연결", { exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => (window as any).sent))
      .toEqual([{ type: "startJobplanetLink", company: "샘플기업" }]);
    await expect(page).toHaveURL(/link-compatibility$/);
  });
}

test("personal ratings save separately from Jobplanet ratings and persist after reload", async ({
  page,
}) => {
  const base = {
    source: "manual",
    company: "샘플기업",
    position: "개발",
    status: "지원완료",
    appliedAt: "2026-11-02",
    notes: "내 메모",
    url: "",
    history: [],
    revision: 1,
  };
  let records = [
    {
      ...base,
      applicationId: "1",
      dbKey: "a".repeat(64),
      jobplanet: {
        rating: 4.8,
        state: "ok",
        url: "https://www.jobplanet.co.kr/companies/123",
      },
    },
    {
      ...base,
      applicationId: "2",
      dbKey: "b".repeat(64),
      position: "기획",
      jobplanet: {
        rating: 4.8,
        state: "ok",
        url: "https://www.jobplanet.co.kr/companies/123",
      },
    },
  ];
  await page.route("**/api/applications", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { records, userId: "e2e-user" } });
    const body = route.request().postDataJSON();
    for (const action of body.records) {
      const old = records.find((row) => row.dbKey === action.previousKey);
      if (old) Object.assign(old, action.data, { revision: old.revision + 1 });
    }
    return route.fulfill({ json: { result: {}, userId: "e2e-user" } });
  });
  await page.goto("/");
  await expect(
    page.locator("th").filter({ hasText: /^잡플래닛 별점$/ }),
  ).toBeAttached();
  await expect(
    page.locator("th").filter({ hasText: /^주관적 별점$/ }),
  ).toBeAttached();
  const ratings = page.getByLabel("샘플기업 주관적 별점 빠른 선택", {
    exact: true,
  });
  await expect(ratings).toHaveCount(2);
  await ratings.first().selectOption("2");
  await expect(ratings.last()).toHaveValue("2");
  await page.reload();
  await expect(ratings.first()).toHaveValue("2");
  await expect(
    page.getByRole("button", { name: "4.8", exact: true }),
  ).toHaveCount(2);
  expect(
    records.every(
      (row) =>
        (row.jobplanet as any).personalRating === 2 &&
        row.jobplanet.rating === 4.8,
    ),
  ).toBe(true);
  const input = page
    .getByLabel("샘플기업 주관적 별점 직접 입력", { exact: true })
    .first();
  await input.fill("3.7");
  await input.press("Enter");
  await expect(ratings.last()).toHaveValue("3.7");
  await page.reload();
  await expect(
    page.getByLabel("샘플기업 주관적 별점 직접 입력", { exact: true }).first(),
  ).toHaveValue("3.7");
  await expect(
    page.getByRole("button", { name: "4.8", exact: true }),
  ).toHaveCount(2);
  await ratings.first().selectOption("");
  await expect(ratings.last()).toHaveValue("");
  expect(
    records.every(
      (row) =>
        (row.jobplanet as any).personalRating === undefined &&
        row.jobplanet.rating === 4.8,
    ),
  ).toBe(true);
});

test("confirms a search before starting and allows closing company details during selection", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).companyLookups = 0;
    document.addEventListener("boot-jobplanet-request", (event) => {
      const request = JSON.parse((event as CustomEvent).detail);
      const response =
        request.input.action === "ping"
          ? { id: request.id, result: { state: "ready" } }
          : { id: request.id, ready: true };
      if (request.input.company) (window as any).companyLookups++;
      document.dispatchEvent(
        new CustomEvent("boot-jobplanet-response", {
          detail: JSON.stringify(response),
        }),
      );
    });
  });
  await page.goto("/");
  await page
    .locator('input[aria-label="샘플기업 프론트엔드 선택"]:visible')
    .check();
  await page
    .getByRole("button", { name: "선택한 회사 1개 평점 재검색" })
    .first()
    .click();
  const confirmation = page.getByRole("region", {
    name: "잡플래닛 검색 시작 확인",
  });
  await expect(confirmation).toContainText(
    "1개 회사의 잡플래닛 평점을 검색할까요?",
  );
  expect(await page.evaluate(() => (window as any).companyLookups)).toBe(0);
  await confirmation
    .getByRole("button", { name: "검색 시작", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => (window as any).companyLookups))
    .toBe(1);
  const link = page
    .getByRole("button", { name: "잡플래닛 연결", exact: true })
    .filter({ visible: true })
    .first();
  await link.click();
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  await expect(
    modal.getByRole("button", { name: /회사명으로 자동 연결/ }),
  ).toBeDisabled();
  await modal.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(modal).toHaveCount(0);
  await link.click();
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).companyLookups)).toBe(1);
});
test("confirmed company search saves selected metadata and retains it after reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).companyLookups = 0;
    document.addEventListener("boot-jobplanet-request", (event) => {
      const request = JSON.parse((event as CustomEvent).detail);
      if (request.input.company) (window as any).companyLookups++;
      document.dispatchEvent(
        new CustomEvent("boot-jobplanet-response", {
          detail: JSON.stringify({
            id: request.id,
            result: request.input.action
              ? { state: "ready" }
              : {
                  state: "ok",
                  matched: true,
                  name: "샘플기업",
                  url: "https://www.jobplanet.co.kr/companies/123",
                  rating: 4.1,
                  reviewCount: 20,
                },
          }),
        }),
      );
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "미연결 회사 평점 검색", exact: true }),
  ).toBeEnabled();
  expect(await page.evaluate(() => (window as any).companyLookups)).toBe(0);
  await page
    .getByRole("button", { name: "미연결 회사 평점 검색", exact: true })
    .click();
  const confirmation = page.getByRole("region", {
    name: "잡플래닛 검색 시작 확인",
  });
  await expect(confirmation).toContainText("1개 회사");
  expect(await page.evaluate(() => (window as any).companyLookups)).toBe(0);
  await confirmation
    .getByRole("button", { name: "검색 시작", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "4.1/20개", exact: true }),
  ).toHaveCount(2);
  await expect(
    page.getByRole("status").filter({ hasText: "잡플래닛 평점 검색 완료" }),
  ).toBeVisible();
  expect(await page.evaluate(() => (window as any).companyLookups)).toBe(1);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "4.1/20개", exact: true }),
  ).toHaveCount(2);
});

test("mobile layouts fit the viewport and keep records editable", async ({
  page,
}, testInfo) => {
  for (const width of [320, 375, 412]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "샘플기업 편집", exact: true }).first(),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await expect(page.locator(".application-table tbody tr").first()).toHaveCSS(
      "display",
      "grid",
    );
    expect(
      await page.locator(".application-table tbody td").evaluateAll((cells) =>
        cells.every((cell) => cell.scrollWidth <= cell.clientWidth + 1),
      ),
    ).toBe(true);
    const search = page.getByRole("textbox", { name: "검색", exact: true });
    await search.fill("백엔드");
    await expect(
      page.getByRole("button", { name: "샘플기업 편집", exact: true }),
    ).toHaveCount(1);
    await search.fill("");
    await expect(
      page.getByRole("button", { name: "샘플기업 편집", exact: true }),
    ).toHaveCount(2);
    await page.screenshot({
      path: testInfo.outputPath(`mobile-${width}.png`),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "샘플기업 편집", exact: true })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.height).toBeLessThanOrEqual(844);
    expect(
      await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: testInfo.outputPath(`mobile-dialog-${width}.png`),
    });
    await dialog.getByRole("button", { name: "닫기", exact: true }).click();
    await page.goto("/kanban");
    await expect(page.locator("article").first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: testInfo.outputPath(`mobile-board-${width}.png`),
      fullPage: true,
    });
  }
});
