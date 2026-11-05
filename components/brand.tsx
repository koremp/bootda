import Image from "next/image";
export function Brand() {
  return (
    <a
      href="/"
      className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap font-semibold tracking-tight"
    >
      <Image src="/logo.svg" alt="" width={32} height={32} className="size-8" />
      <span>
        붙다
        <span className="ml-2 text-xs font-normal tracking-normal text-muted-foreground">
          BootDa
        </span>
      </span>
    </a>
  );
}
