// Run against an explicitly selected deployment with a private test inbox.
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function httpsOrigin(name) {
  const value = required(name);
  const url = URL.parse(value);
  if (url?.protocol !== "https:" || ![url.origin, url.origin + "/"].includes(value)) {
    throw new Error(`${name} must be an HTTPS origin.`);
  }
  return url.origin;
}

const appOrigin = httpsOrigin("AUTH_E2E_APP_URL");
const authOrigin = httpsOrigin("AUTH_E2E_SUPABASE_URL");
const server = required("MAILOSAUR_SERVER_ID");
if (!/^[a-z0-9]+$/.test(server)) throw new Error("Invalid MAILOSAUR_SERVER_ID.");
const authorization = "Basic " + Buffer.from("api:" + required("MAILOSAUR_API_KEY")).toString("base64");
const email = `bootda-e2e-${randomBytes(10).toString("hex")}@${server}.mailosaur.net`;
const password = "Aa1!" + randomBytes(24).toString("base64url");

async function mailbox(path, options = {}) {
  const response = await fetch(new URL(path, "https://mailosaur.com"), {
    ...options,
    headers: { Authorization: authorization, "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Mailbox HTTP ${response.status}.`);
  return response.json();
}

async function waitForMessage(receivedAfter) {
  const query = new URLSearchParams({ server, receivedAfter });
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const { items } = await mailbox(`/api/messages/search?${query}`, {
      method: "POST",
      body: JSON.stringify({ sentTo: email }),
    });
    const match = items.find((item) => item.to?.some((to) => to.email === email));
    if (match) return mailbox(`/api/messages/${encodeURIComponent(match.id)}`);
    await delay(2_000);
  }
  throw new Error("No confirmation email reached the test inbox within 90 seconds.");
}

function confirmationLink(message) {
  for (const { href } of [...(message.text?.links ?? []), ...(message.html?.links ?? [])]) {
    const url = URL.parse(href);
    if (!url || url.username || url.password) continue;
    const type = url.searchParams.get("type");
    if (url.origin === authOrigin && url.pathname === "/auth/v1/verify" &&
        type === "signup" && url.searchParams.get("token") &&
        url.searchParams.get("redirect_to") === appOrigin + "/auth/callback") {
      return url.href;
    }
    if (url.origin === appOrigin && url.pathname === "/auth/confirm" &&
        type === "email" && url.searchParams.get("token_hash")) {
      return url.href;
    }
  }
  throw new Error("The email has no signup confirmation link for the selected deployment.");
}

async function fillCredentials(page) {
  await page.getByLabel("이메일", { exact: true }).fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
}

async function account(page) {
  const response = await page.request.get(appOrigin + "/api/account", { maxRedirects: 0 });
  if (response.status() === 401) return null;
  if (!response.ok()) throw new Error("Account API HTTP " + response.status() + ".");
  const user = await response.json();
  if (user.email !== email || !user.userId || URL.parse(user.databaseUrl)?.origin !== authOrigin) {
    throw new Error("The account API did not return the expected test identity and Supabase project.");
  }
  return user;
}

function waitForAuthResponse(page, path) {
  return page.waitForResponse((response) =>
    response.request().method() === "POST" &&
    response.url().startsWith(authOrigin + "/") &&
    new URL(response.url()).pathname === path,
  );
}

let stage = "mailbox access";
let browser;
let signupPage;
let loginPage;
let signupAccepted = false;
const safeFailures = new Set();

async function step(label, run) {
  stage = label;
  await run();
  console.log(`PASS ${label}`);
}

try {
  await step("mailbox access", () => mailbox(`/api/messages?server=${server}&itemsPerPage=1`));
  stage = "browser launch";
  browser = await chromium.launch();
  signupPage = await browser.newPage();
  signupPage.setDefaultTimeout(15_000);

  await step("email signup", async () => {
    await signupPage.goto(appOrigin + "/login");
    if (new URL(signupPage.url()).origin !== appOrigin || await account(signupPage)) {
      throw new Error("Signup must start anonymously on the selected deployment.");
    }
    await signupPage.getByRole("button", { name: "이메일로 회원가입", exact: true }).click();
    await signupPage.getByRole("checkbox", { name: /이용약관에 동의/ }).check();
    await signupPage.getByRole("checkbox", { name: /개인정보 수집·이용에 동의/ }).check();
    await fillCredentials(signupPage);
    const [response] = await Promise.all([
      waitForAuthResponse(signupPage, "/auth/v1/signup"),
      signupPage.getByRole("button", { name: "회원가입", exact: true }).click(),
    ]);
    if (!response.ok()) {
      safeFailures.add(`Supabase signup HTTP ${response.status()}.`);
      throw new Error("Signup rejected.");
    }
    signupAccepted = true;
    await signupPage.getByRole("status").filter({ hasText: "확인 메일이 발송됩니다" }).waitFor();
  });

  let message;
  const receivedAfter = new Date(Date.now() - 5 * 60_000).toISOString();
  await step("confirmation email received", async () => {
    message = await waitForMessage(receivedAfter);
  });
  await step("email link creates an authenticated session", async () => {
    const link = confirmationLink(message);
    await signupPage.goto(link);
    await signupPage.waitForURL(appOrigin + "/");
    if (!await account(signupPage)) throw new Error("Missing session after confirmation.");
  });
  await step("password login succeeds in a fresh browser context", async () => {
    loginPage = await browser.newPage();
    loginPage.setDefaultTimeout(15_000);
    await loginPage.goto(appOrigin + "/login");
    if (new URL(loginPage.url()).origin !== appOrigin || await account(loginPage)) {
      throw new Error("Password login must start anonymously on the selected deployment.");
    }
    await fillCredentials(loginPage);
    const [response] = await Promise.all([
      waitForAuthResponse(loginPage, "/auth/v1/token"),
      loginPage.getByRole("button", { name: "로그인", exact: true }).click(),
    ]);
    if (!response.ok()) {
      safeFailures.add(`Supabase password login HTTP ${response.status()}.`);
      throw new Error("Password login rejected.");
    }
    await loginPage.waitForURL(appOrigin + "/");
    if (!await account(loginPage)) throw new Error("Missing session after password login.");
  });
} catch {
  // Browser and network errors may contain confirmation URLs. Print only safe details.
  console.error(`FAIL ${stage}. ${[...safeFailures].join(" ")}`.trim());
  process.exitCode = 1;
} finally {
  if (signupAccepted) {
    try {
      const user = await account(signupPage) ?? (loginPage && await account(loginPage));
      if (!user) throw new Error("No authenticated test session.");
      const page = await account(signupPage) ? signupPage : loginPage;
      const response = await page.request.delete(appOrigin + "/api/account", {
        headers: { Origin: appOrigin, "X-Boot-Da": "1" },
        data: { expectedUserId: user.userId, confirmation: "탈퇴" },
        maxRedirects: 0,
      });
      if (!response.ok() || (await response.json()).deleted !== true) {
        throw new Error("Account deletion failed.");
      }
      console.log("PASS test account cleanup");
    } catch {
      console.error(`FAIL test account cleanup. Check the test identity in Supabase Auth: ${email}`);
      process.exitCode = 1;
    }
  }
  await browser?.close();
}
