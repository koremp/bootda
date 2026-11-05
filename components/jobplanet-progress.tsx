import { Check, Loader2, Search, Star } from "lucide-react";

type Progress = {
  total: number;
  completed: number;
  automaticCompleted: number;
  linkedCompleted: number;
  automaticChecked: number;
  manualRemaining: number;
  phase: "automatic" | "manual";
  directSelection?: boolean;
  label: string;
};

export function JobplanetProgress({ progress, paused }: { progress: Progress; paused: boolean }) {
  const done = progress.completed === progress.total;
  const automatic = progress.phase === "automatic";
  const checked = Math.min(progress.total, progress.automaticChecked);
  const percent = Math.round((progress.completed / Math.max(1, progress.total)) * 100);
  return (
    <section aria-label="잡플래닛 평점 연동 진행 상황" className="w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-3 text-xl font-semibold text-foreground sm:text-2xl">
          {done ? <Check className="size-7 text-primary" /> : !paused ? <Loader2 className="size-7 animate-spin text-primary" /> : <Star className="size-7 text-primary" />}
          {done ? "잡플래닛 평점 연동 완료" : paused ? "잡플래닛 평점 연동 일시 중지" : "잡플래닛 평점 연동 중"}
        </h2>
        <span className="rounded-full bg-background px-3 py-1 text-xs font-medium text-primary">
          {done ? "모든 회사 처리 완료" : progress.directSelection ? "회사마다 직접 선택" : automatic ? "1단계 · 백그라운드 자동 검색" : "2단계 · 남은 회사 직접 선택"}
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6">
          <dt className="flex items-center gap-2 text-sm font-medium text-emerald-900"><Check className="size-5" />현재 연동 완료</dt>
          <dd className="mt-3 text-5xl font-semibold tabular-nums text-emerald-950 sm:text-6xl">{progress.linkedCompleted}<span className="ml-2 text-lg font-normal">개 회사</span></dd>
          <p className="mt-3 text-xs text-emerald-800">이번 작업에서 평점 연결 완료 · 자동 연동 {progress.automaticCompleted}개 포함</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
          <dt className="flex items-center gap-2 text-sm font-medium text-amber-900"><Search className="size-5" />직접 확인 필요</dt>
          <dd className="mt-3 text-5xl font-semibold tabular-nums text-amber-950 sm:text-6xl">{progress.manualRemaining}<span className="ml-2 text-lg font-normal">개 회사</span></dd>
          <p className="mt-3 text-xs text-amber-800">{progress.directSelection ? "각 회사의 검색 결과를 순서대로 확인합니다" : "자동 검색을 모두 마친 뒤 순서대로 확인합니다"}</p>
        </div>
      </dl>
      <ol className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        {!progress.directSelection && (
        <li className={`flex items-center gap-2 rounded-lg border p-3 ${automatic && !done ? "border-primary/40 bg-primary/10 text-primary" : "bg-background"}`}>
          {checked === progress.total ? <Check className="size-4 shrink-0" /> : <Search className="size-4 shrink-0" />}
          자동 검색 {checked} / {progress.total}개
        </li>
        )}
        <li className={`flex items-center gap-2 rounded-lg border p-3 ${!automatic && !done ? "border-amber-300 bg-amber-50 text-amber-900" : "bg-background"}`}>
          <Star className="size-4 shrink-0" />직접 선택 {progress.manualRemaining}개 남음
        </li>
      </ol>
      <div>
        <div className="mb-1 flex justify-between gap-2 text-sm"><span>전체 저장 완료 {progress.completed} / {progress.total}개</span><strong className="text-primary">{percent}%</strong></div>
        <progress aria-label="잡플래닛 자동연결 진행률" className="h-4 w-full accent-primary" max={progress.total} value={progress.completed} />
      </div>
      <div className="rounded-xl border bg-background p-4 sm:p-5"><p className="mb-2 text-xs text-muted-foreground">현재 진행 상황</p><p className="break-words text-base font-medium text-foreground">{progress.label}</p></div>
      {!done && <p className="text-xs text-muted-foreground">{automatic ? "이 화면을 유지해도 됩니다. 모든 회사의 자동 검색을 마친 뒤, 확인이 필요한 회사만 순서대로 선택합니다." : "잡플래닛에서 남은 회사를 선택해주세요. 저장이 끝나면 다음 회사로 넘어갑니다."}</p>}
    </section>
  );
}
