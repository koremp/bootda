import { Layers2 } from "lucide-react";
export function Brand() {
  return (
    <a
      href="/"
      className="inline-flex items-center gap-2.5 font-semibold tracking-tight"
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-white">
        <Layers2 className="size-4" />
      </span>
      <span>
        붙다-굿잡
        <span className="ml-2 text-xs font-normal tracking-normal text-muted-foreground">
          BootDa, Good Job
        </span>
      </span>
    </a>
  );
}
