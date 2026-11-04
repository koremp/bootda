"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Row } from "@/shared/core.mjs";

type CollectionResponse = {
  ok?: boolean;
  status?: string;
  pages?: number;
  count?: number;
  records?: Row[];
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
          "확장 응답이 없습니다. 붙다 확장 v1.11.9 이상을 설치·활성화하고 이 페이지를 새로고침해주세요.",
        ),
      input.type === "startApplicationCollection" ? 30000 : 15000,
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

export function ApplicationCollection({
  userId,
  disabled,
  onCollected,
}: {
  userId: string;
  disabled: boolean;
  onCollected: (records: Row[]) => void;
}) {
  const [job, setJob] = useState<{ requestId: string; label: string } | null>(
    null,
  );
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const callback = useRef(onCollected);
  callback.current = onCollected;
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!job) return;
    const active = new AbortController();
    controller.current = active;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await collectionRequest(
          {
            type: "applicationCollectionStatus",
            userId,
            requestId: job!.requestId,
          },
          active.signal,
        );
        if (active.signal.aborted) return;
        if (result.error) throw Error(result.error);
        if (result.status === "done") {
          if (!Array.isArray(result.records) || result.records.length > 5000)
            throw Error("수집 결과는 최대 5,000건까지 가져올 수 있습니다.");
          callback.current(result.records);
          setMessage(
            `${job!.label} 지원이력 ${result.records.length}건 수집 완료. 아래에서 확인 후 선택 기록을 저장해주세요.`,
          );
          setJob(null);
        } else if (result.status === "stopped") {
          setMessage("수집을 중지했습니다.");
          setJob(null);
        } else if (result.status !== "running")
          throw Error(
            "수집이 중단되었습니다. 플랫폼에 로그인한 뒤 다시 시도해주세요.",
          );
        else {
          setMessage(
            `${job!.label} 지원이력 수집 중 · ${result.pages ?? 0}페이지 · ${result.count ?? 0}건. 수집 탭을 열어두세요.`,
          );
          timer = setTimeout(poll, 1500);
        }
      } catch (error) {
        if (!active.signal.aborted) {
          setMessage(
            `${String(error instanceof Error ? error.message : error)} 플랫폼 로그인 상태를 확인하고 다시 시도해주세요.`,
          );
          setFailed(true);
          setJob(null);
        }
      }
    }
    void poll();
    return () => {
      active.abort();
      clearTimeout(timer);
    };
  }, [job, userId]);

  async function start(platform: string, label: string) {
    if (controller.current && !controller.current.signal.aborted) return;
    const active = new AbortController();
    controller.current = active;
    const requestId = crypto.randomUUID();
    setStarting(true);
    setFailed(false);
    setMessage(`${label} 지원이력 수집을 시작합니다…`);
    try {
      const result = await collectionRequest(
        { type: "startApplicationCollection", platform, userId, requestId },
        active.signal,
      );
      if (active.signal.aborted) return;
      if (!result.ok || result.error)
        throw Error(result.error || "수집을 시작하지 못했습니다.");
      setJob({ requestId, label });
    } catch (error) {
      if (!active.signal.aborted) {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (!active.signal.aborted) {
        active.abort();
        setStarting(false);
      }
    }
  }

  return (
    <section aria-label="지원이력 수집" className="mt-5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[
          ["wanted", "원티드"],
          ["jobkorea", "잡코리아"],
          ["saramin", "사람인"],
        ].map(([platform, label]) => (
          <Button
            key={platform}
            variant="outline"
            size="sm"
            disabled={disabled || starting || !!job}
            onClick={() => void start(platform, label)}
          >
            {job?.label === label ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            {label} 지원이력 수집하기
          </Button>
        ))}
        {job && (
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              try {
                const result = await collectionRequest(
                  {
                    type: "stopApplicationCollection",
                    userId,
                    requestId: job.requestId,
                  },
                  controller.current!.signal,
                );
                if (result.error) throw Error(result.error);
              } catch (error) {
                setFailed(true);
                setMessage(String(error));
              }
            }}
          >
            수집 중지
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        붙다 확장과 플랫폼 로그인이 필요합니다. 지원이력과 공고 링크를 자동으로
        수집한 뒤 저장할 기록을 확인하세요.
      </p>
      {message && (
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
