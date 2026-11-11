import { Buffer } from "node:buffer";
import { createHmac, timingSafeEqual } from "node:crypto";

const subjects = new Map([
  ["signup", "회원가입 이메일 인증"],
  ["invite", "BootDa 초대"],
  ["magiclink", "로그인 링크"],
  ["recovery", "비밀번호 재설정"],
  ["email_change", "이메일 변경 확인"],
  ["reauthentication", "본인 확인 코드"],
  ["password_changed_notification", "비밀번호 변경 알림"],
  ["email_changed_notification", "이메일 주소 변경 알림"],
  ["phone_changed_notification", "전화번호 변경 알림"],
  ["identity_linked_notification", "로그인 계정 연결 알림"],
  ["identity_unlinked_notification", "로그인 계정 연결 해제 알림"],
  ["mfa_factor_enrolled_notification", "추가 인증 등록 알림"],
  ["mfa_factor_unenrolled_notification", "추가 인증 해제 알림"],
]);

function hasValidSignature(headers, body, secret, now) {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  if (!id || !/^\d+$/.test(timestamp ?? "") || Math.abs(now() / 1000 - Number(timestamp)) > 300) {
    return false;
  }

  const key = Buffer.from(secret.replace(/^v1,whsec_/, ""), "base64");
  if (key.length < 24) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return (headers.get("webhook-signature") ?? "").split(" ").some((signature) => {
    const [version, encoded] = signature.split(",");
    if (version !== "v1" || !encoded) return false;
    const received = Buffer.from(encoded, "base64");
    return received.length === expected.length && timingSafeEqual(received, expected);
  });
}

function emailAddress(value) {
  if (typeof value !== "string" || !/^[^\s<>(),;:\\"@\x00-\x1f\x7f]+@[^\s<>(),;:\\"@\x00-\x1f\x7f]+$/.test(value)) {
    throw new Error("Invalid email address");
  }
  return value;
}

function authMessages(payload, supabaseUrl) {
  const { user, email_data: data } = payload;
  const action = data.email_action_type;
  const subject = subjects.get(action);
  if (!subject) throw new Error("Unsupported auth email action");

  function message(to, hash = data.token_hash) {
    let body;
    if (action === "reauthentication") {
      if (!/^\d+$/.test(data.token)) throw new Error("Invalid verification code");
      body = `BootDa 본인 확인 코드: ${data.token}`;
    } else if (action.endsWith("_notification")) {
      body = `BootDa 계정에 변경 사항이 있습니다.\n\n${subject}\n\n본인이 변경하지 않았다면 BootDa 운영팀에 문의해주세요.`;
    } else {
      if (typeof hash !== "string" || !hash) throw new Error("Missing confirmation token");
      const link = new URL("/auth/v1/verify", supabaseUrl);
      link.searchParams.set("token", hash);
      link.searchParams.set("type", action);
      if (data.redirect_to) link.searchParams.set("redirect_to", data.redirect_to);
      body = `아래 링크를 열어 ${subject}을 완료해주세요.\n\n${link}\n\n요청한 적이 없다면 이 메일을 무시해주세요.`;
    }
    return { to: emailAddress(to), subject: `[BootDa] ${subject}`, body };
  }

  if (action === "email_change") {
    const messages = [message(user.new_email)];
    // Supabase's legacy field names put the current address hash in token_hash_new.
    if (data.token_hash_new) messages.push(message(user.email, data.token_hash_new));
    return messages;
  }
  return [message(user.email)];
}

function encodeMessage(from, { to, subject, body }) {
  const encodedBody = Buffer.from(body).toString("base64").match(/.{1,76}/g).join("\r\n");
  return Buffer.from([
    `From: BootDa <${emailAddress(from)}>`,
    `To: <${to}>`,
    `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encodedBody,
    "",
  ].join("\r\n")).toString("base64url");
}

function failure(status, message) {
  return Response.json({ error: { http_code: status, message } }, { status });
}

export function createHandler(env, fetchImpl = fetch, now = Date.now) {
  return async function handle(request) {
    if (request.method !== "POST") return failure(405, "Method not allowed");
    const body = await request.text();
    const secret = env("SEND_EMAIL_HOOK_SECRET");
    if (!secret || !hasValidSignature(request.headers, body, secret, now)) {
      return failure(401, "Invalid webhook signature");
    }

    let messages;
    try {
      messages = authMessages(JSON.parse(body), env("SUPABASE_URL"));
    } catch {
      return failure(400, "Invalid auth email payload");
    }

    const sender = env("GMAIL_SENDER_EMAIL");
    const clientId = env("GMAIL_CLIENT_ID");
    const clientSecret = env("GMAIL_CLIENT_SECRET");
    const refreshToken = env("GMAIL_REFRESH_TOKEN");
    if (!sender || !clientId || !clientSecret || !refreshToken) {
      return failure(500, "Auth email sender is not configured");
    }

    try {
      const signal = AbortSignal.timeout(4000);
      const tokenResponse = await fetchImpl("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        }),
        signal,
      });
      if (!tokenResponse.ok) throw new Error("Gmail token request failed");
      const { access_token: accessToken } = await tokenResponse.json();
      if (typeof accessToken !== "string" || !accessToken) throw new Error("Missing Gmail access token");

      await Promise.all(messages.map(async (message) => {
        const response = await fetchImpl("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ raw: encodeMessage(sender, message) }),
          signal,
        });
        if (!response.ok) throw new Error("Gmail send request failed");
      }));
      return Response.json({});
    } catch {
      return failure(502, "Auth email delivery failed");
    }
  };
}

if (typeof Deno !== "undefined") {
  Deno.serve(createHandler((name) => Deno.env.get(name)));
}
