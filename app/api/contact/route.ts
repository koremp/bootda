import { checkBotId } from "botid/server";
import { readBody, validWriteOrigin } from "../../../lib/application-input.mjs";
import {
  CONTACT_EMAIL_LIMIT,
  CONTACT_MESSAGE_LIMIT,
  CONTACT_SUBJECT_LIMIT,
  getContactFormId,
} from "../../../lib/contact";

const emailPattern =
  /^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

function error(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || !validWriteOrigin(request))
    return error("허용되지 않은 요청입니다.", 403);

  const formId = getContactFormId();
  if (!formId) {
    return error(
      "지금은 문의를 보낼 수 없습니다. 잠시 후 다시 시도해주세요.",
      503,
    );
  }

  const body = await readBody(request).catch(() => null);
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const replyTo = typeof body?.replyTo === "string" ? body.replyTo.trim() : "";
  if (
    !subject ||
    subject.length > CONTACT_SUBJECT_LIMIT ||
    /[\r\n]/.test(subject) ||
    !message ||
    message.length > CONTACT_MESSAGE_LIMIT
  ) {
    return error("문의 제목과 내용을 확인해주세요.", 400);
  }
  if (
    replyTo &&
    (replyTo.length > CONTACT_EMAIL_LIMIT || !emailPattern.test(replyTo))
  ) {
    return error("답변받을 이메일 주소를 확인해주세요.", 400);
  }

  try {
    const verification = await checkBotId({
      advancedOptions: { checkLevel: "basic" },
    });
    if (verification.isBot !== false || verification.isHuman !== true) {
      return error(
        "자동 제출 방지 확인에 실패했습니다. 페이지를 새로고침한 뒤 다시 시도해주세요.",
        403,
      );
    }

    const submission = await fetch(`https://formspree.io/f/${formId}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Referer: new URL("/contact", origin).href,
      },
      body: JSON.stringify({
        subject: `[붙다 문의] ${subject}`,
        message,
        ...(replyTo ? { email: replyTo } : {}),
      }),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (submission.ok) return Response.json({ sent: true });
    if (submission.status === 429) {
      return error("문의 접수가 많습니다. 잠시 후 다시 시도해주세요.", 429);
    }
  } catch {
    // Avoid logging provider errors, which may contain inquiry data.
  }
  return error(
    "문의 전송을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.",
    502,
  );
}
