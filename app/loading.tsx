import { Loader2 } from "lucide-react";
export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[70svh] flex-col items-center justify-center gap-4"
    >
      <Loader2 className="size-7 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">화면을 불러오는 중입니다…</p>
    </div>
  );
}
