"use client";

import Script from "next/script";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTACT_EMAIL_LIMIT,
  CONTACT_MESSAGE_LIMIT,
  CONTACT_SUBJECT_LIMIT,
} from "@/lib/contact";

type Turnstile = {
  ready(callback: () => void): void;
  render(container: HTMLElement, options: {
    sitekey: string;
    action: string;
    size: "compact";
    appearance: "interaction-only";
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  }): string;
  reset(widget: string): void;
  remove(widget: string): void;
};

const verificationError = "자동 제출 방지 확인을 불러오지 못했습니다. 페이지를 새로고침해주세요.";
const sendError = "문의 전송을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.";

export default function ContactForm({ siteKey }: { siteKey: string }) {
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [token, setToken] = useState("");
  const [challengeError, setChallengeError] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const resetChallenge = useRef<(() => void) | null>(null);
  const requestId = useRef<string | null>(null);

  useEffect(() => {
    if (!scriptReady) return;
    const turnstile = (window as Window & { turnstile?: Turnstile }).turnstile;
    const element = container.current;
    if (!turnstile || !element) {
      setChallengeError(verificationError);
      return;
    }

    let active = true;
    let widget: string | undefined;
    turnstile.ready(() => {
      if (!active) return;
      try {
        widget = turnstile.render(element, {
          sitekey: siteKey,
          action: "contact",
          size: "compact",
          appearance: "interaction-only",
          callback(value) {
            setToken(value);
            setChallengeError("");
          },
          "expired-callback": () => setToken(""),
          "error-callback"() {
            setToken("");
            setChallengeError(verificationError);
          },
        });
        const widgetId = widget;
        resetChallenge.current = () => turnstile.reset(widgetId);
      } catch {
        setChallengeError(verificationError);
      }
    });
    return () => {
      active = false;
      resetChallenge.current = null;
      if (widget !== undefined) turnstile.remove(widget);
    };
  }, [scriptReady, siteKey]);

  async function sendInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !token) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const subject = String(fields.get("subject") ?? "").trim();
    const message = String(fields.get("message") ?? "").trim();
    const replyTo = String(fields.get("replyTo") ?? "").trim();

    if (!subject || !message) {
      setError(!subject ? "문의 제목을 입력해주세요." : "문의 내용을 입력해주세요.");
      form
        .querySelector<HTMLElement>(!subject ? "#contact-subject" : "#contact-message")
        ?.focus();
      return;
    }

    setError("");
    setSent(false);
    setSending(true);
    try {
      requestId.current ??= crypto.randomUUID();
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-boot-da": "1" },
        body: JSON.stringify({ subject, message, replyTo, token, requestId: requestId.current }),
      });
      const result = await response.json();
      if (!response.ok || result.sent !== true) {
        setError(typeof result.error === "string" ? result.error : sendError);
        return;
      }

      form.reset();
      requestId.current = null;
      setSent(true);
    } catch {
      setError(sendError);
    } finally {
      setToken("");
      setSending(false);
      resetChallenge.current?.();
    }
  }

  return (
    <form
      method="post"
      onSubmit={sendInquiry}
      onChange={() => {
        requestId.current = null;
        setError("");
        setSent(false);
      }}
      aria-busy={sending}
      className="space-y-5"
    >
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setScriptReady(true)}
        onError={() => setChallengeError(verificationError)}
      />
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
          최대 1,000자까지 입력할 수 있어요. 비밀번호나 인증 코드는 입력하지 마세요.
        </p>
      </div>
      <div className="space-y-2">
        <label htmlFor="contact-reply-email" className="block text-sm font-medium">
          답변받을 이메일 <span className="font-normal text-muted-foreground">(선택)</span>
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
      <div ref={container} />
      {challengeError && <p role="alert" className="text-sm text-destructive">{challengeError}</p>}
      <noscript>문의 전송을 위해 브라우저에서 자바스크립트를 켜주세요.</noscript>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {sent && <p role="status" className="text-sm text-primary">문의를 보냈습니다.</p>}
      <div className="space-y-2 border-t pt-4">
        <Button type="submit" disabled={sending || !token} className="h-11 w-full sm:w-auto">
          {sending ? "보내는 중…" : "문의 보내기"}
          <Send aria-hidden="true" />
        </Button>
        <p className="text-xs leading-5 text-muted-foreground">
          입력한 정보는 문의 접수와 답변을 위해 운영팀에 이메일로 전달됩니다.
        </p>
      </div>
    </form>
  );
}
