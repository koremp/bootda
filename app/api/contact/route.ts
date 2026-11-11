import { readBody, validWriteOrigin } from "../../../lib/application-input.mjs";
import {
  CONTACT_EMAIL_LIMIT,
  CONTACT_MESSAGE_LIMIT,
  CONTACT_SUBJECT_LIMIT,
  SUPPORT_EMAIL,
} from "../../../lib/contact";

const emailPattern = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const requestIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const unavailable = "지금은 문의를 보낼 수 없습니다. 잠시 후 다시 시도해주세요.";
const failed = "문의 전송을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.";

function error(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  if (!validWriteOrigin(request)) return error("허용되지 않은 요청입니다.", 403);

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.CONTACT_FROM_EMAIL?.trim();
  const turnstileSecret = process.env.CONTACT_TURNSTILE_SECRET_KEY?.trim();
  if (!apiKey || !from || !turnstileSecret) return error(unavailable, 503);

  const body = await readBody(request).catch(() => null);
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const replyTo = typeof body?.replyTo === "string" ? body.replyTo.trim() : "";
  const token = typeof body?.token === "string" ? body.token : "";
  const requestId = typeof body?.requestId === "string" ? body.requestId : "";
  if (
    !subject || subject.length > CONTACT_SUBJECT_LIMIT || /[\r\n]/.test(subject) ||
    !message || message.length > CONTACT_MESSAGE_LIMIT ||
    !requestIdPattern.test(requestId)
  ) {
    return error("문의 제목과 내용을 확인해주세요.", 400);
  }
  if (replyTo && (replyTo.length > CONTACT_EMAIL_LIMIT || !emailPattern.test(replyTo))) {
    return error("답변받을 이메일 주소를 확인해주세요.", 400);
  }
  if (!token || token.length > 2048) return error("자동 제출 방지 확인을 완료해주세요.", 400);

  try {
    const verification = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: turnstileSecret, response: token }),
      signal: AbortSignal.timeout(5000),
    });
    if (!verification.ok) return error(unavailable, 503);
    const challenge = await verification.json();
    if (challenge.success !== true || challenge.action !== "contact") {
      return error("자동 제출 방지 확인을 다시 완료해주세요.", 400);
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `contact/${requestId}`,
      },
      body: JSON.stringify({
        from,
        to: [SUPPORT_EMAIL],
        subject: `[붙다 문의] ${subject}`,
        text: message,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return error(failed, 502);

    return Response.json({ sent: true });
  } catch {
    return error(failed, 502);
  }
}
