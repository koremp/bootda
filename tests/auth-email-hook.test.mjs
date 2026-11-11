import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { createHandler } from "../supabase/functions/send-auth-email/index.mjs";

const key = Buffer.alloc(32, 42);
const now = 1_800_000_000_000;
const env = {
  SEND_EMAIL_HOOK_SECRET: `v1,whsec_${key.toString("base64")}`,
  SUPABASE_URL: "https://project.supabase.co",
  GMAIL_SENDER_EMAIL: "bootda-test@example.com",
  GMAIL_CLIENT_ID: "test-client",
  GMAIL_CLIENT_SECRET: "test-secret",
  GMAIL_REFRESH_TOKEN: "test-refresh",
};

function signedRequest(payload, timestamp = now / 1000, tamper = false) {
  const body = JSON.stringify(payload);
  const signature = createHmac("sha256", key).update(`test-id.${timestamp}.${body}`).digest("base64");
  return new Request("https://hook.example.com", {
    method: "POST",
    headers: {
      "webhook-id": "test-id",
      "webhook-timestamp": String(timestamp),
      "webhook-signature": `v1,${signature}`,
    },
    body: tamper ? `${body} ` : body,
  });
}

const signup = {
  user: { email: "recipient@example.com" },
  email_data: {
    email_action_type: "signup",
    token_hash: "pkce_test_hash",
    redirect_to: "https://boot-da.vercel.app/auth/callback",
  },
};

function mockGmail(sendStatus = 200) {
  const delivered = [];
  const fetch = async (url, options) => {
    if (url === "https://oauth2.googleapis.com/token") {
      assert.equal(options.body.get("grant_type"), "refresh_token");
      assert.equal(options.body.get("refresh_token"), env.GMAIL_REFRESH_TOKEN);
      return Response.json({ access_token: "access-token" });
    }
    assert.equal(url, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    assert.equal(options.headers.Authorization, "Bearer access-token");
    const mime = Buffer.from(JSON.parse(options.body).raw, "base64url").toString();
    const [headers, body] = mime.split("\r\n\r\n");
    delivered.push({ headers, body: Buffer.from(body, "base64").toString() });
    return new Response(null, { status: sendStatus });
  };
  return { fetch, delivered };
}

test("sends a signed signup request with the original PKCE verification URL", async () => {
  const gmail = mockGmail();
  const handle = createHandler((name) => env[name], gmail.fetch, () => now);
  const response = await handle(signedRequest(signup));
  assert.equal(response.status, 200);
  assert.equal(gmail.delivered.length, 1);
  assert.match(gmail.delivered[0].headers, /To: <recipient@example\.com>/);
  const link = new URL(gmail.delivered[0].body.match(/https:\/\/\S+/)[0]);
  assert.equal(link.origin + link.pathname, "https://project.supabase.co/auth/v1/verify");
  assert.equal(link.searchParams.get("token"), "pkce_test_hash");
  assert.equal(link.searchParams.get("type"), "signup");
  assert.equal(link.searchParams.get("redirect_to"), signup.email_data.redirect_to);
});

test("rejects modified, expired and header-injection requests before reaching Gmail", async () => {
  const handle = createHandler((name) => env[name], () => assert.fail("Unexpected Gmail request"), () => now);
  assert.equal((await handle(signedRequest(signup, now / 1000, true))).status, 401);
  assert.equal((await handle(signedRequest(signup, now / 1000 - 301))).status, 401);
  assert.equal((await handle(signedRequest({ ...signup, user: { email: "a@example.com\r\nBcc: b@example.com" } }))).status, 400);
});

test("secure email change uses each recipient's matching verification token", async () => {
  const gmail = mockGmail();
  const handle = createHandler((name) => env[name], gmail.fetch, () => now);
  const response = await handle(signedRequest({
    user: { email: "old@example.com", new_email: "new@example.com" },
    email_data: { email_action_type: "email_change", token_hash: "new_hash", token_hash_new: "old_hash" },
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(gmail.delivered.map(({ headers, body }) => [
    headers.match(/To: <([^>]+)>/)[1],
    new URL(body.match(/https:\/\/\S+/)[0]).searchParams.get("token"),
  ]), [["new@example.com", "new_hash"], ["old@example.com", "old_hash"]]);
});

test("returns a hook failure if Gmail rejects the message", async () => {
  const gmail = mockGmail(429);
  const handle = createHandler((name) => env[name], gmail.fetch, () => now);
  const response = await handle(signedRequest(signup));
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: { http_code: 502, message: "Auth email delivery failed" } });
});
