import Image from "next/image";
import Link from "next/link";
export function Brand() {
  return (
    <Link
      href="/intro"
      aria-label="붙다 소개 홈"
      className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap font-semibold tracking-tight"
    >
      <Image src="/logo.svg" alt="" width={32} height={32} className="size-8" />
      <span>
        붙다
        <span className="ml-2 text-xs font-normal tracking-normal text-muted-foreground">
          BootDa
        </span>
      </span>
    </Link>
  );
}
