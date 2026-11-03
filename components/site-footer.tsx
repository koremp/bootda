import Link from "next/link";
export default function SiteFooter() {
  return <footer className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-xs text-muted-foreground md:px-8">
    <span>© {new Date().getFullYear()} BootDa, Good Job</span>
    <nav aria-label="서비스 정책" className="flex gap-5">
      <Link href="/terms" className="hover:underline">이용약관</Link>
      <Link href="/privacy" className="font-semibold hover:underline">개인정보처리방침</Link>
    </nav>
  </footer>;
}
