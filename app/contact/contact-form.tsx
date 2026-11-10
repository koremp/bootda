"use client";

import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTACT_EMAIL_LIMIT,
  CONTACT_MESSAGE_LIMIT,
  CONTACT_SUBJECT_LIMIT,
} from "@/lib/contact";

const sendError = "문의 전송을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.";

export default function ContactForm({
  usesFormspree,
}: {
  usesFormspree: boolean;
}) {
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  async function sendInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const subject = String(fields.get("subject") ?? "").trim();
    const message = String(fields.get("message") ?? "").trim();
    const replyTo = String(fields.get("replyTo") ?? "").trim();

    if (!subject || !message) {
      setError(
        !subject ? "문의 제목을 입력해주세요." : "문의 내용을 입력해주세요.",
      );
      form
        .querySelector<HTMLElement>(
          !subject ? "#contact-subject" : "#contact-message",
        )
        ?.focus();
      return;
    }

    setError("");
    setSent(false);
    setSending(true);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-boot-da": "1" },
        body: JSON.stringify({
          subject,
          message,
          replyTo,
        }),
      });
      const result = await response.json();
      if (!response.ok || result.sent !== true) {
        setError(typeof result.error === "string" ? result.error : sendError);
        return;
      }

      form.reset();
      setSent(true);
    } catch {
      setError(sendError);
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      method="post"
      onSubmit={sendInquiry}
      onChange={() => {
        setError("");
        setSent(false);
      }}
      aria-busy={sending}
      className="space-y-5"
    >
      <div className="space-y-2">
        <label htmlFor="contact-subject" className="block text-sm font-medium">
          제목
        </label>
        <Input
          id="contact-subject"
          name="subject"
          placeholder="예: 지원 기록이 동기화되지 않아요"
          className="h-11"
          required
          maxLength={CONTACT_SUBJECT_LIMIT}
          readOnly={sending}
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="contact-message" className="block text-sm font-medium">
          문의 내용
        </label>
        <Textarea
          id="contact-message"
          name="message"
          placeholder="어떤 화면에서 어떤 일이 있었는지 알려주세요."
          aria-describedby="contact-message-hint"
          className="min-h-36"
          required
          maxLength={CONTACT_MESSAGE_LIMIT}
          readOnly={sending}
        />
        <p
          id="contact-message-hint"
          className="text-xs leading-5 text-muted-foreground"
        >
          최대 1,000자까지 입력할 수 있어요. 비밀번호나 인증 코드는 입력하지
          마세요.
        </p>
      </div>
      <div className="space-y-2">
        <label
          htmlFor="contact-reply-email"
          className="block text-sm font-medium"
        >
          답변받을 이메일{" "}
          <span className="font-normal text-muted-foreground">(선택)</span>
        </label>
        <Input
          id="contact-reply-email"
          name="replyTo"
          type="email"
          autoComplete="email"
          className="h-11"
          maxLength={CONTACT_EMAIL_LIMIT}
          readOnly={sending}
        />
      </div>
      <noscript>
        문의 전송을 위해 브라우저에서 자바스크립트를 켜주세요.
      </noscript>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {sent && (
        <p role="status" className="text-sm text-primary">
          문의를 접수했습니다.
        </p>
      )}
      <div className="space-y-2 border-t pt-4">
        <Button
          type="submit"
          disabled={sending}
          className="h-11 w-full sm:w-auto"
        >
          {sending ? "보내는 중…" : "문의 보내기"}
          <Send aria-hidden="true" />
        </Button>
        <p className="text-xs leading-5 text-muted-foreground">
          {usesFormspree
            ? "문의 제목, 내용, 답변받을 이메일은 문의 접수와 답변을 위해 Formspree에 저장되고 운영팀에 이메일로 전달됩니다."
            : "문의 제목, 내용, 답변받을 이메일은 문의 접수와 답변을 위해 운영팀에 Gmail로 전달됩니다."}
        </p>
      </div>
    </form>
  );
}
