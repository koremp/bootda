import { contactLinkProps } from "@/lib/contact-form";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { supabaseConfig } from "../../lib/supabase/config";
import { Brand } from "@/components/brand";
import { ArrowUpRight, Check, Layers2 } from "lucide-react";
import LoginForm from "./login-form";
import Link from "next/link";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; deleted?: string }>;
}) {
  const configured = Boolean(supabaseConfig());
  if (configured) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) redirect("/");
  }
  const params = await searchParams;
  return (
    <main className="min-h-svh py-5 md:py-8">
      <div className="page-shell">
        <div className="flex items-center justify-between gap-4">
          <Brand />
          <Link href="/intro" className="text-xs text-muted-foreground underline-offset-4 hover:underline">붙다는 어떤 서비스인가요? ↗</Link>
        </div>
        <div className="grid min-h-[calc(100svh-100px)] items-center gap-12 py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
          <section className="relative hidden min-h-[680px] overflow-hidden rounded-[28px] bg-[#eaf0e2] p-12 lg:flex lg:flex-col lg:justify-between xl:p-16">
            <div>
              <span className="eyebrow text-primary/70">YOUR NEXT CHAPTER</span>
              <h1 className="mt-7 text-[52px] font-semibold leading-[1.2] tracking-[-.055em]">
                다음 커리어의 시작,
                <br />
                차곡차곡 쌓아가요.
              </h1>
              <p className="mt-5 max-w-sm text-sm leading-7 text-primary/70">
                흩어진 지원 내역부터 면접의 작은 메모까지.
                <br />
                당신의 다음 기회를 위한 하나의 기록장.
              </p>
            </div>
            <div className="relative my-10 rotate-[-3deg] rounded-2xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_60px_-25px_#34543940]">
              <div className="mb-5 flex items-center justify-between">
                <span className="text-xs font-semibold">나의 커리어 여정</span>
                <ArrowUpRight className="size-4 text-primary" />
              </div>
              {[
                {
                  name: "새로운 가능성",
                  label: "지원 완료",
                  color: "bg-stone-100 text-stone-600",
                  letter: "N",
                },
                {
                  name: "한 걸음 더 가까이",
                  label: "면접 진행",
                  color: "bg-amber-50 text-amber-700",
                  letter: "S",
                },
                {
                  name: "기다리던 다음 챕터",
                  label: "최종 합격",
                  color: "bg-emerald-50 text-emerald-700",
                  letter: "J",
                },
              ].map((item, i) => (
                <div
                  key={item.name}
                  className="flex items-center gap-3 border-t py-4"
                >
                  <div className="flex size-9 items-center justify-center rounded-lg bg-muted font-semibold text-primary">
                    {item.letter}
                  </div>
                  <div className="flex-1">
                    <p className="text-[13px] font-medium">{item.name}</p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      MY NEXT OPPORTUNITY · 0{i + 1}
                    </p>
                  </div>
                  <span
                    className={
                      "rounded-full px-2.5 py-1 text-[10px] font-medium " +
                      item.color
                    }
                  >
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex gap-5 text-[11px] text-primary/70">
              <span className="flex items-center gap-1.5">
                <Check className="size-3" />
                지원 내역 한곳에
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="size-3" />
                나만의 커리어 기록
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="size-3" />
                기기 간 동기화
              </span>
            </div>
          </section>
          <section className="mx-auto w-full max-w-[360px] py-8">
            <span className="mb-6 inline-flex size-11 items-center justify-center rounded-xl border bg-white">
              <Layers2 className="size-5 text-primary" />
            </span>
            <p className="eyebrow">A LITTLE MORE ORGANIZED</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">
              반가워요, 다시 만나서.
            </h2>
            <p className="mb-8 mt-3 text-sm leading-6 text-muted-foreground">
              지원 기록을 한곳에.
              <br />
              Google 또는 이메일로 로그인하세요.
            </p>
            {params.deleted === "1" && (
              <p role="status" className="mb-4 rounded-lg bg-muted p-3 text-sm">
                회원 탈퇴가 완료되었습니다.
              </p>
            )}
            <aside className="mb-6 rounded-xl border bg-muted/50 p-4 text-sm leading-6">
              <p className="font-medium">
                Chrome 확장과 지원 기록을 동기화하려면
              </p>
              <p className="mt-1 text-muted-foreground">
                이 웹앱에 로그인한 뒤 확장의 계정 연결 설정에서 로그인 계정을
                확인하고 연결하세요. 사람인 지원내역을 수집한 후 저장할 항목을
                승인하면 연결한 계정에 동기화됩니다. 이미 확장에 저장한 기록은
                ‘저장 기록 동기화’로 전송할 수 있습니다.
              </p>
            </aside>
            <LoginForm
              configured={configured}
              callbackError={params.error === "callback"}
            />
            <p className="mt-10 text-center text-[10px] leading-5 text-muted-foreground">
              당신의 기록은 로그인한 계정에 안전하게 보관됩니다.
            </p>
          </section>
        </div>
        <footer className="flex flex-col items-center gap-3 border-t py-6 text-xs text-muted-foreground">
          <nav
            aria-label="서비스 정책"
            className="flex flex-wrap justify-center gap-x-6 gap-y-2"
          >
            <Link
              href="/terms"
              className="rounded-sm px-1 py-2 underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              이용약관
            </Link>
            <Link
              href="/privacy"
              className="rounded-sm px-1 py-2 font-semibold underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              개인정보 처리방침
            </Link>
            <a
              {...contactLinkProps}
              className="rounded-sm px-1 py-2 underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              문의하기
            </a>
          </nav>
          <span className="text-[10px]">
            © {new Date().getFullYear()} BootDa
          </span>
        </footer>
      </div>
    </main>
  );
}
