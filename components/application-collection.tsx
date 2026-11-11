"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, TriangleAlert } from "lucide-react";
import { AlertDialog } from "radix-ui";
import { Button } from "@/components/ui/button";

type CollectionResponse = {
  ok?: boolean;
  status?: string;
  pages?: number;
  count?: number;
  overlapCount?: number;
  stopReason?: string;
  companies?: number;
  plannedTotal?: number | null;
  processed?: number;
  companyNames?: string[];
  updatedAt?: number;
  uploaded?: boolean;
  autoUpload?: boolean;
  incremental?: boolean;
  detailProgress?: { page?: string; index: number; total: number };
  error?: string;
};

export function collectionRequest(
  input: Record<string, unknown>,
  signal: AbortSignal,
): Promise<CollectionResponse> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(
      () =>
        finish(
          undefined,
          input.type === "applicationCollectionPing"
            ? "붙다 확장 프로그램에 연결할 수 없습니다. 설치되어 있다면 Chrome에서 확장이 켜져 있는지 확인해주세요."
            : "확장 응답이 없습니다. 붙다 확장 v1.11.10 이상을 설치·활성화하고 이 페이지를 새로고침해주세요.",
        ),
      input.type === "applicationCollectionPing"
        ? 3000
        : input.type === "startApplicationCollection"
          ? 30000
          : 15000,
    );
    function finish(response?: CollectionResponse, error?: string) {
      clearTimeout(timer);
      document.removeEventListener("boot-applications-response", receive);
      signal.removeEventListener("abort", abort);
      if (error) reject(new Error(error));
      else resolve(response!);
    }
    function abort() {
      finish(undefined, "수집 요청이 취소되었습니다.");
    }
    function receive(event: Event) {
      let data;
      try {
        data = JSON.parse((event as CustomEvent<string>).detail);
      } catch {
        return;
      }
      if (data?.id !== id) return;
      if (!data.response || typeof data.response !== "object") return;
      finish(data.response);
    }
    if (signal.aborted) return abort();
    signal.addEventListener("abort", abort, { once: true });
    document.addEventListener("boot-applications-response", receive);
    document.dispatchEvent(
      new CustomEvent("boot-applications-request", {
        detail: JSON.stringify({ id, input }),
      }),
    );
  });
}

const platforms = [
  ["wanted", "원티드"],
  ["jobkorea", "잡코리아"],
  ["saramin", "사람인"],
] as const;

type CollectionJob = { requestId: string; label: string };

export function ApplicationCollection({
  userId,
  disabled,
  onUploaded,
}: {
  userId: string;
  disabled: boolean;
  onUploaded: () => unknown;
}) {
  const [platformStates, setPlatformStates] = useState<Record<string, string>>(
    {},
  );
  const [metrics, setMetrics] = useState({
    plannedTotal: null as number | null,
    processed: 0,
    companies: 0,
    count: 0,
    overlapCount: 0,
    pages: 0,
    index: 0,
    total: 0,
    phase: "connecting",
    updatedAt: 0,
  });
  const [timing, setTiming] = useState({
    startedAt: 0,
    now: 0,
    respondedAt: 0,
  });
  const [batch, setBatch] = useState({ completed: 0, total: 0 });
  const [stopping, setStopping] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<CollectionJob | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [showExtensionSetup, setShowExtensionSetup] = useState(false);
  const collectionButton = useRef<HTMLButtonElement | null>(null);
  const progressPanel = useRef<HTMLDivElement | null>(null);
  const controller = useRef<AbortController | null>(null);
  const stopped = useRef(false);
  const callback = useRef(onUploaded);
  callback.current = onUploaded;
  useEffect(() => () => controller.current?.abort(), [userId]);

  useEffect(() => {
    if (!busy) return;
    progressPanel.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "nearest",
    });
    const timer = setInterval(
      () => setTiming((previous) => ({ ...previous, now: Date.now() })),
      1000,
    );
    return () => clearInterval(timer);
  }, [busy]);
  const elapsed = timing.startedAt
    ? Math.max(0, Math.floor((timing.now - timing.startedAt) / 1000))
    : 0;
  const stale =
    busy &&
    metrics.phase !== "awaitingOverlapDecision" &&
    metrics.updatedAt > 0 &&
    timing.now - metrics.updatedAt > 30000;
  const pagePercent = metrics.total
    ? Math.min(100, Math.floor((metrics.index / metrics.total) * 100))
    : null;
  const batchPercent = batch.total
    ? Math.floor((batch.completed / batch.total) * 100)
    : 0;

  async function start(
    selected: readonly (readonly [string, string])[],
    trigger: HTMLButtonElement,
  ) {
    if (controller.current && !controller.current.signal.aborted) return;
    collectionButton.current = trigger;
    const active = new AbortController();
    controller.current = active;
    stopped.current = false;
    setBusy(true);
    setStopping(false);
    const startedAt = Date.now();
    setTiming({ startedAt, now: startedAt, respondedAt: 0 });
    setBatch({ completed: 0, total: selected.length });
    setMetrics({
      plannedTotal: null as number | null,
      processed: 0,
      companies: 0,
      count: 0,
      overlapCount: 0,
      pages: 0,
      index: 0,
      total: 0,
      phase: "connecting",
      updatedAt: startedAt,
    });
    setFailed(false);
    setShowExtensionSetup(false);
    let extensionReady = false;
    let uploadedCount = 0;
    let overlapCount = 0;
    let stopReason = "";
    const companyNames = new Set<string>();
    setPlatformStates(
      Object.fromEntries(selected.map(([platform]) => [platform, "대기 중"])),
    );
    const updatePlatform = (platform: string, status: string) =>
      setPlatformStates((previous) => ({ ...previous, [platform]: status }));
    const errors: string[] = [];
    const completed: string[] = [];
    const request = (input: Record<string, unknown>) =>
      collectionRequest({ ...input, userId }, active.signal);
    try {
      setMessage("확장 프로그램 연결을 확인하고 있습니다…");
      const capability = await request({ type: "applicationCollectionPing" });
      if (!capability.ok || !capability.autoUpload)
        throw Error(
          "자동 수집·업로드를 사용하려면 붙다 확장 1.11.10 이상으로 업데이트하고 새로고침해주세요.",
        );
      extensionReady = true;
      const incremental = capability.incremental === true;
      for (const [platform, label] of selected) {
        if (active.signal.aborted || stopped.current) break;
        const requestId = crypto.randomUUID();
        setJob({ requestId, label });
        setMetrics({
          plannedTotal: null,
          processed: 0,
          companies: companyNames.size,
          count: 0,
          overlapCount: 0,
          pages: 0,
          index: 0,
          total: 0,
          phase: "starting",
          updatedAt: Date.now(),
        });
        updatePlatform(platform, "수집 시작 중");
        setMessage(
          `${label} 지원이력 수집을 시작합니다… (${completed.length + errors.length + 1}/${selected.length})`,
        );
        try {
          const result = await request({
            type: "startApplicationCollection",
            platform,
            autoUpload: true,
            ...(incremental ? { incremental: true } : {}),
            requestId,
          });
          if (!result.ok || result.error)
            throw Error(result.error || "수집을 시작하지 못했습니다.");
          if (stopped.current) {
            const result = await request({
              type: "stopApplicationCollection",
              requestId,
            });
            if (result.error) throw Error(result.error);
          }
          while (!active.signal.aborted) {
            const result = await request({
              type: "applicationCollectionStatus",
              requestId,
            });
            if (active.signal.aborted) return;
            const respondedAt = Date.now();
            setTiming((previous) => ({
              ...previous,
              now: respondedAt,
              respondedAt,
            }));
            for (const name of result.companyNames ?? [])
              companyNames.add(name);
            setMetrics({
              plannedTotal: result.plannedTotal ?? null,
              processed: result.processed ?? result.count ?? 0,
              companies: companyNames.size || (result.companies ?? 0),
              count: result.count ?? 0,
              overlapCount: result.overlapCount ?? 0,
              pages: result.pages ?? 0,
              index: result.detailProgress?.index ?? 0,
              total: result.detailProgress?.total ?? 0,
              phase: result.status ?? "running",
              updatedAt: result.updatedAt ?? respondedAt,
            });
            if (result.error) throw Error(result.error);
            if (result.status === "done") {
              if (!result.uploaded)
                throw Error(
                  "자동 업로드 완료를 확인하지 못했습니다. 확장을 업데이트해주세요.",
                );
              uploadedCount += result.count ?? 0;
              overlapCount += result.overlapCount ?? 0;
              completed.push(label);
              setBatch({ completed: completed.length, total: selected.length });
              const summary = result.count
                ? `업로드 완료 · ${result.count}건`
                : "새로 가져올 이력 없음";
              updatePlatform(
                platform,
                incremental ? `${summary} · 중복 ${result.overlapCount ?? 0}건 제외` : summary,
              );
              if (result.count) await callback.current();
              break;
            }
            if (result.status === "stopped") {
              stopped.current = true;
              stopReason = result.stopReason ?? "";
              updatePlatform(platform, "수집 중지");
              break;
            }
            if (
              result.status !== "running" &&
              result.status !== "uploading" &&
              result.status !== "awaitingOverlapDecision"
            )
              throw Error("플랫폼에 로그인한 뒤 다시 시도해주세요.");
            const progress =
              result.status === "uploading"
                ? `${result.count ?? 0}건 자동 업로드 중`
                : result.status === "awaitingOverlapDecision"
                  ? `중복 ${result.overlapCount ?? 0}건 · 선택 대기 중`
                  : `${result.pages ?? 0}페이지 · ${incremental ? `새 이력 ${result.count ?? 0}건 · 중복 ${result.overlapCount ?? 0}건 제외` : `${result.count ?? 0}건 수집 중`}${result.detailProgress ? ` · 공고 링크 ${result.detailProgress.index}/${result.detailProgress.total}` : ""}`;
            updatePlatform(platform, progress);
            if (!stopped.current)
              setMessage(
                `${label} ${progress} (${completed.length + errors.length + 1}/${selected.length}) · 이 페이지에서 진행 상황을 확인할 수 있습니다.`,
              );
            await new Promise<void>((resolve) => {
              const finish = () => {
                clearTimeout(timer);
                active.signal.removeEventListener("abort", finish);
                resolve();
              };
              const timer = setTimeout(finish, 1500);
              active.signal.addEventListener("abort", finish, { once: true });
              if (active.signal.aborted) finish();
            });
          }
        } catch (error) {
          if (active.signal.aborted) return;
          updatePlatform(
            platform,
            `실패 · ${error instanceof Error ? error.message : String(error)}`,
          );
          errors.push(
            `${label}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      if (active.signal.aborted) return;
      if (stopped.current)
        setPlatformStates((previous) =>
          Object.fromEntries(
            Object.entries(previous).map(([platform, status]) => [
              platform,
              status === "대기 중" ? "취소됨" : status,
            ]),
          ),
        );
      setFailed(errors.length > 0);
      setMessage(
        [
          stopped.current ? "수집을 중지했습니다." : "수집이 끝났습니다.",
          stopReason,
          uploadedCount
            ? `${completed.join("·")} 지원이력 ${uploadedCount}건 자동 업로드 완료. 지원현황에 반영했습니다.`
            : "새로 업로드한 지원이력이 없습니다.",
          overlapCount
            ? `완료한 플랫폼에서 기존 이력 ${overlapCount}건을 건너뛰었습니다.`
            : "",
          errors.length ? `수집 실패 — ${errors.join(" / ")}` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch (error) {
      if (!active.signal.aborted) {
        setFailed(true);
        setShowExtensionSetup(!extensionReady && !stopped.current);
        setMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (!active.signal.aborted) {
        active.abort();
        setBusy(false);
        setStopping(false);
        setJob(null);
      }
    }
  }

  async function continueCollection() {
    const active = controller.current;
    if (!job || !active || stopping || resuming) return;
    setResuming(true);
    try {
      const result = await collectionRequest(
        {
          type: "continueApplicationCollection",
          userId,
          requestId: job.requestId,
        },
        active.signal,
      );
      if (!result.ok || result.error)
        throw Error(result.error || "수집을 재개하지 못했습니다.");
      setMetrics((previous) =>
        previous.phase === "awaitingOverlapDecision"
          ? { ...previous, phase: "running", updatedAt: Date.now() }
          : previous,
      );
    } catch (error) {
      if (!active.signal.aborted) {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      setResuming(false);
    }
  }

  async function stopCollection() {
    stopped.current = true;
    setStopping(true);
    setMessage("중지를 요청했습니다. 이미 완료된 업로드는 유지됩니다.");
    if (!job) return;
    try {
      const result = await collectionRequest(
        { type: "stopApplicationCollection", userId, requestId: job.requestId },
        controller.current!.signal,
      );
      if (result.error) throw Error(result.error);
      if (result.status === "uploading")
        setMessage(
          "이미 시작된 업로드가 끝나면 중지합니다. 다음 플랫폼은 수집하지 않습니다.",
        );
    } catch (error) {
      if (!controller.current?.signal.aborted) {
        setStopping(false);
        setFailed(true);
        setMessage(`중지 요청 실패: ${String(error)} 다시 중지를 눌러주세요.`);
      }
    }
  }

  return (
    <section aria-label="지원이력 수집" className="mt-5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={disabled || busy}
          onClick={(event) => void start(platforms, event.currentTarget)}
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          전체 플랫폼 수집·업로드하기
        </Button>
        {platforms.map(([platform, label]) => (
          <Button
            key={platform}
            variant="outline"
            size="sm"
            disabled={disabled || busy}
            onClick={(event) =>
              void start([[platform, label]], event.currentTarget)
            }
          >
            {job?.label === label ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            {label} 수집·업로드하기
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        붙다 확장과 플랫폼 로그인이 필요합니다. 이 화면을 유지한 채
        백그라운드에서 수집하고 계정에 자동 업로드합니다. 전체 수집은 원티드 →
        잡코리아 → 사람인 순서로 진행합니다.
      </p>
      <AlertDialog.Root
        open={showExtensionSetup}
        onOpenChange={(open) => {
          if (open) return;
          setShowExtensionSetup(false);
          setPlatformStates({});
          setMessage("");
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
          <AlertDialog.Content
            className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border bg-background p-6 text-foreground shadow-xl"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              collectionButton.current?.focus();
            }}
          >
            <div className="mb-4 inline-flex rounded-full bg-amber-500/15 p-3 text-amber-700 dark:text-amber-300">
              <TriangleAlert aria-hidden="true" className="size-6" />
            </div>
            <AlertDialog.Title className="text-lg font-semibold">
              붙다 확장 프로그램이 필요합니다
            </AlertDialog.Title>
            <AlertDialog.Description asChild>
              <div className="mt-2 space-y-2 text-sm leading-relaxed text-muted-foreground">
                <p>{message}</p>
                <p>
                  설치한 뒤 이 페이지를 새로고침하고 다시 수집해주세요.
                  확장에 저장한 기록도 동기화하려면 확장의 ‘웹앱 계정 연결
                  설정’에서 붙다 계정을 연결하세요.
                </p>
              </div>
            </AlertDialog.Description>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button variant="outline">닫기</Button>
              </AlertDialog.Cancel>
              <Button asChild>
                <a
                  href="https://chromewebstore.google.com/detail/dohejenhfphmhngnlcjbjigbgfpodglj"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Chrome 웹 스토어에서 설치하기
                </a>
              </Button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      {!showExtensionSetup && (busy || Object.keys(platformStates).length > 0) && (
        <div
          ref={progressPanel}
          aria-label="플랫폼별 수집 및 업로드 진행 상황"
          className="rounded-xl border-2 border-primary/40 bg-primary/5 p-5 shadow-sm"
        >
          <p className="mb-2 flex items-center gap-2 text-sm font-medium">
            {busy && (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            )}
            {busy
              ? "지원이력 수집·업로드 진행 중"
              : "지원이력 수집·업로드 결과"}
          </p>
          {busy && metrics.phase === "awaitingOverlapDecision" && (
            <div className="mb-4 space-y-3 rounded-lg bg-background p-3">
              <p role="alert" className="text-sm font-medium">
                {job?.label}에서 기존 지원이력과 겹치는 항목{" "}
                {metrics.overlapCount}건을 찾았습니다.
              </p>
              <p className="text-sm text-muted-foreground">
                계속하면 겹치는 이력은 건너뛰고 새 이력만 가져옵니다. 중지하면
                이 플랫폼에서 이번에 확인한 새 이력은 업로드하지 않습니다.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={stopping || resuming}
                  onClick={() => void continueCollection()}
                >
                  중복 건너뛰고 계속
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={stopping || resuming}
                  onClick={() => void stopCollection()}
                >
                  수집 중지
                </Button>
              </div>
            </div>
          )}
          {busy && metrics.phase !== "awaitingOverlapDecision" && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-background p-3">
              <span className="text-sm font-medium">
                {stopping
                  ? "중지 요청 중 · 다음 플랫폼은 시작하지 않습니다"
                  : "수집 중 언제든 중지할 수 있습니다"}
              </span>
              <Button
                variant="destructive"
                size="sm"
                disabled={stopping || resuming}
                onClick={() => void stopCollection()}
              >
                {stopping ? "중지 요청 중…" : "수집 중지"}
              </Button>
            </div>
          )}
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xl font-semibold">
              {job?.label ?? (busy ? "확장 연결 확인" : "수집 결과")} ·{" "}
              {metrics.phase === "uploading"
                ? "자동 업로드 중"
                : metrics.phase === "awaitingOverlapDecision"
                  ? "중복 확인 대기"
                  : metrics.phase === "done"
                    ? metrics.count
                      ? "업로드 완료"
                      : "새 이력 없음"
                    : busy
                      ? "수집 진행 중"
                      : failed
                        ? "확인 필요"
                        : "작업 종료"}
            </p>
            <span className="text-sm tabular-nums">
              경과 {Math.floor(elapsed / 60)}분 {elapsed % 60}초
            </span>
          </div>
          <dl className="mb-4 grid grid-cols-3 gap-3 rounded-lg bg-background p-4">
            {[
              ["총 수집 회사 (중복 제외)", `${metrics.companies}곳`],
              ["새 지원이력", `${metrics.count}건`],
              ["기존 이력과 중복", `${metrics.overlapCount}건`],
              ["수집 완료 페이지", `${metrics.pages}페이지`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mb-4 space-y-2">
            {metrics.plannedTotal !== null && (
              <>
                <div className="flex justify-between text-sm">
                  <span>
                    {job?.label ?? "현재 플랫폼"} 수집 예정{" "}
                    {metrics.plannedTotal}건 · 처리 {metrics.processed}건
                  </span>
                  <strong>
                    {metrics.plannedTotal
                      ? Math.min(
                          100,
                          Math.floor(
                            (metrics.processed / metrics.plannedTotal) * 100,
                          ),
                        )
                      : 100}
                    %
                  </strong>
                </div>
                <progress
                  aria-label="전체 지원이력 수집 진행률"
                  className="h-3 w-full accent-primary"
                  max={Math.max(1, metrics.plannedTotal)}
                  value={metrics.processed}
                />
              </>
            )}

            <div className="flex justify-between text-sm">
              <span>
                전체 플랫폼 완료율 ({batch.completed}/{batch.total})
              </span>
              <strong>{batchPercent}%</strong>
            </div>
            <progress
              aria-label="전체 플랫폼 완료율"
              className="h-3 w-full accent-primary"
              max={100}
              value={batchPercent}
            />
            {pagePercent !== null ? (
              <>
                <div className="flex justify-between text-sm">
                  <span>
                    현재 페이지 공고 확인 ({metrics.index}/{metrics.total})
                  </span>
                  <strong>{pagePercent}%</strong>
                </div>
                <progress
                  aria-label="현재 페이지 공고 확인률"
                  className="h-3 w-full accent-primary"
                  max={100}
                  value={pagePercent}
                />
              </>
            ) : (
              busy && (
                <p className="text-xs text-muted-foreground">
                  {metrics.phase === "uploading"
                    ? "수집을 마쳤습니다. 서버의 업로드 완료 응답을 기다리고 있습니다."
                    : "전체 지원 건수를 확인 중입니다. 확인된 공고 수부터 표시합니다."}
                </p>
              )
            )}
          </div>
          {busy && (
            <p className="mb-3 text-xs text-muted-foreground">
              {timing.respondedAt
                ? `확장 마지막 응답 ${Math.max(0, Math.floor((timing.now - timing.respondedAt) / 1000))}초 전 · 진행 갱신 ${Math.max(0, Math.floor((timing.now - metrics.updatedAt) / 1000))}초 전`
                : "확장 프로그램의 시작 응답을 기다리고 있습니다."}
            </p>
          )}
          {stale && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
            >
              30초 이상 진행이 갱신되지 않았습니다. {job?.label} 로그인이나
              페이지 로딩을 확인해주세요. 수집 중지 후 다시 시도할 수 있습니다.
            </p>
          )}
          <ul className="space-y-2 text-sm">
            {platforms
              .filter(([platform]) => platform in platformStates)
              .map(([platform, label]) => (
                <li
                  key={platform}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <span>{label}</span>
                  <span>{platformStates[platform]}</span>
                </li>
              ))}
          </ul>
        </div>
      )}
      {message && !showExtensionSetup && (
        <p
          role={failed ? "alert" : "status"}
          className="text-sm text-muted-foreground"
        >
          {message}
        </p>
      )}
    </section>
  );
}
