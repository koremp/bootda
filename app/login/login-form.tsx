"use client";
import { useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowRight, Loader2, MessageCircle } from "lucide-react";
import { oauthOptions } from "../../lib/oauth-options.mjs";
export default function LoginForm({
  configured,
  callbackError,
}: {
  configured: boolean;
  callbackError: boolean;
}) {
  const [mode, setMode] = useState<"login" | "signup">("login"),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(
      callbackError ? "로그인을 완료하지 못했습니다. 다시 시도해주세요." : "",
    ),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  async function oauth(provider: "google" | "kakao") {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider,
        options: oauthOptions(provider, window.location.origin),
      });
      if (error) throw error;
    } catch {
      setMessage(
        "소셜 로그인을 시작하지 못했습니다. 잠시 후 다시 시도하거나 다른 로그인 방법을 이용해주세요.",
      );
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const supabase = createClient();
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + "/auth/callback",
          },
        });
        if (error) throw error;
        if (!data.session) {
          setMessage(
            "가입이 가능한 주소라면 확인 메일이 발송됩니다. 메일의 인증 링크를 누른 뒤 로그인해주세요.",
          );
          setPassword("");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
      window.location.assign("/");
    } catch {
      setMessage(
        mode === "signup"
          ? "가입하지 못했습니다. 비밀번호 정책과 이메일 주소를 확인하고 잠시 후 다시 시도해주세요."
          : "로그인하지 못했습니다. 이메일·비밀번호와 이메일 인증 여부를 확인해주세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="w-full">
      {!configured && (
        <p role="alert" className="error mb-5">
          로그인 연결을 준비하고 있습니다. 잠시 후 다시 방문해주세요.
        </p>
      )}
      <div className="grid gap-3">
        <Button
          className="h-12 bg-white text-foreground hover:bg-muted"
          variant="outline"
          disabled={!configured || busy}
          onClick={() => void oauth("google")}
        >
          <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"
            />
            <path
              fill="#34A853"
              d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.58-4.12H3.08v2.59A10 10 0 0 0 12 22Z"
            />
            <path
              fill="#FBBC05"
              d="M6.42 13.92A6 6 0 0 1 6.1 12c0-.67.11-1.32.32-1.92V7.49H3.08A10 10 0 0 0 2 12c0 1.61.39 3.14 1.08 4.51l3.34-2.59Z"
            />
            <path
              fill="#EA4335"
              d="M12 5.96c1.47 0 2.79.51 3.82 1.51l2.86-2.86A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.92 5.49l3.34 2.59C7.2 7.72 9.4 5.96 12 5.96Z"
            />
          </svg>
          Google로 계속하기
        </Button>
        <Button
          className="h-12 border-0 bg-[#fee500] text-[#191919] hover:bg-[#f4dc00]"
          disabled={!configured || busy}
          onClick={() => void oauth("kakao")}
        >
          <MessageCircle className="size-4 fill-current" />
          Kakao로 계속하기
        </Button>
      </div>
      <div className="my-7 flex items-center gap-4">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[11px] text-muted-foreground">
          또는 이메일로 시작하기
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <h2 className="sr-only">
        이메일 {mode === "login" ? "로그인" : "회원가입"}
      </h2>
      <form onSubmit={submit} className="grid gap-4">
        <label className="grid gap-2 text-xs font-medium">
          이메일
          <Input
            className="h-11 bg-white"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="grid gap-2 text-xs font-medium">
          비밀번호
          <Input
            className="h-11 bg-white"
            type="password"
            placeholder={
              mode === "signup"
                ? "8자 이상 입력해주세요"
                : "비밀번호를 입력해주세요"
            }
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            required
            minLength={mode === "signup" ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <Button
          className="mt-2 h-12"
          disabled={!configured || busy}
          type="submit"
        >
          {busy ? (
            <>
              <Loader2 className="animate-spin" />
              처리 중…
            </>
          ) : (
            <>
              {mode === "login" ? "로그인" : "회원가입"}
              <ArrowRight />
            </>
          )}
        </Button>
      </form>
      <div className="mt-6 flex items-center justify-center gap-1 text-xs text-muted-foreground">
        <span>
          {mode === "login"
            ? "아직 계정이 없으신가요?"
            : "이미 계정이 있으신가요?"}
        </span>
        <Button
          variant="link"
          size="sm"
          disabled={busy}
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setMessage("");
            setPassword("");
          }}
        >
          {mode === "login" ? "이메일로 회원가입" : "로그인"}
        </Button>
      </div>
      {message && (
        <p
          role="status"
          className="mt-4 rounded-lg border bg-muted p-3 text-sm leading-6"
        >
          {message}
        </p>
      )}
    </section>
  );
}
