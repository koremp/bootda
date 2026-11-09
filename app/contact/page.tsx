import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { Brand } from "@/components/brand";
import { Card, CardContent } from "@/components/ui/card";
import { SUPPORT_EMAIL } from "@/lib/contact";
import ContactForm from "./contact-form";

export const metadata = {
  title: "문의하기 · 붙다",
  description: "붙다 이용 중 겪은 문제나 개선 의견을 운영팀에 보내주세요.",
};

export const dynamic = "force-dynamic";

export default function ContactPage() {
  const siteKey = process.env.CONTACT_TURNSTILE_SITE_KEY?.trim();
  const configured = Boolean(
    process.env.RESEND_API_KEY?.trim() &&
    process.env.CONTACT_FROM_EMAIL?.trim() &&
    process.env.CONTACT_TURNSTILE_SECRET_KEY?.trim(),
  );
  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex h-[72px] max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
          <Brand />
          <Link
            href="/intro"
            className="inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            서비스 소개
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 py-10 sm:py-16">
        <div className="mb-6">
          <span className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
            <Mail aria-hidden="true" className="size-5" />
          </span>
          <h1 className="text-3xl font-semibold tracking-tight">문의하기</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            붙다 이용 중 겪은 문제나 개선 의견을 운영팀에 보내주세요.
          </p>
        </div>
        <Card>
          <CardContent>
            {configured && siteKey ? (
              <ContactForm siteKey={siteKey} />
            ) : (
              <p className="text-sm leading-6">
                지금은 웹에서 문의를 보낼 수 없습니다. 운영팀 이메일은 {SUPPORT_EMAIL}입니다.
              </p>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
