import Image from "next/image";
export function Brand() {
  return (
    <a
      href="/"
      className="inline-flex items-center gap-2.5 font-semibold tracking-tight"
    >
      <Image src="/logo.svg" alt="" width={32} height={32} className="size-8" />
      <span>
        붙다-굿잡
        <span className="ml-2 text-xs font-normal tracking-normal text-muted-foreground">
          BootDa, Good Job
        </span>
      </span>
    </a>
  );
}
