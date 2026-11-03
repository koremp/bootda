"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ExternalLink, Loader2, Star, X } from "lucide-react";
import { jobplanetSearch } from "@/lib/career.mjs";
import { CompanyApplicationsTree } from "@/components/company-applications-tree";
import type { Row, CompanyInfo } from "@/shared/core.mjs";
export default function CompanyDialog({
  company,
  count,
  applications = [],
  initial,
  onSave,
  onClose,
}: {
  company: string;
  count: number;
  applications?: Row[];
  initial?: CompanyInfo;
  onSave: (data: CompanyInfo) => Promise<boolean>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const discoveryStarted = useRef(false);
  const [info, setInfo] = useState<CompanyInfo>(
      initial || { state: "unlinked" },
    ),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [candidates, setCandidates] = useState<{ name: string; url: string }[]>([]);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  async function discover() {
    setBusy(true);
    setMessage("회사명으로 기업 페이지를 찾고 있습니다…");
    try {
      const response = await fetch("/api/jobplanet", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Boot-Da-Good-Job": "1" },
        body: JSON.stringify({ company }),
      });
      const result = await response.json();
      if (!response.ok || result.error)
        throw Error(result.error || "자동 연결 실패");
      setCandidates(result.candidates || []);
      setInfo((old) => ({ ...old, ...result }));
      setMessage(
        result.matched
          ? `${result.name} 기업 페이지를 자동으로 찾았습니다. 확인 후 저장해주세요.`
          : result.state === "ambiguous"
            ? "동일하거나 유사한 이름의 기업이 있습니다. 정확한 회사를 선택해주세요."
            : result.state === "missing"
              ? "일치하는 회사 페이지가 없습니다."
              : result.state === "blocked"
                ? "잡플래닛이 자동 조회를 차단했습니다. 회사가 없는 것으로 판단하지 않습니다."
                : "회사 페이지를 확인하지 못했습니다. 직접 연결하거나 나중에 다시 시도해주세요.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "자동 연결 실패");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (
      !discoveryStarted.current &&
      !initial?.url &&
      initial?.state !== "missing"
    ) {
      discoveryStarted.current = true;
      void discover();
    }
  }, []);
  async function crawl() {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/jobplanet", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Boot-Da-Good-Job": "1" },
        body: JSON.stringify({ url: info.url }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw Error(data.error || "조회 실패");
      setInfo((old) => ({
        ...old,
        ...data,
        ...(data.state === "missing"
          ? { rating: undefined, reviewCount: undefined }
          : {}),
      }));
      setMessage(
        (data.name ? `확인한 기업: ${data.name}. ` : "") +
          (
            {
              ok: "공개 평점과 리뷰 수를 가져왔습니다. 회사가 일치하는지 확인한 뒤 저장해주세요.",
              missing: "이 기업 페이지는 존재하지 않거나 삭제되었습니다.",
              blocked:
                "잡플래닛이 자동 접근을 차단했습니다. 회사가 없는 경우와는 다릅니다. 직접 입력하거나 원문에서 확인해주세요.",
              unavailable:
                "공개 페이지에서 평점·리뷰 정보를 확인하지 못했습니다. 회사가 없는 것으로 판단하지 않습니다.",
            } as Record<string, string>
          )[data.state],
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "연결 오류");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="fixed inset-0 m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-2xl border bg-white p-7 shadow-2xl backdrop:bg-black/30 backdrop:backdrop-blur-sm"
      aria-labelledby="company-title"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="eyebrow">COMPANY RESEARCH</p>
          <h2 id="company-title" className="mt-2 text-xl font-semibold">
            {company}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            같은 회사의 지원 {count}건에 함께 저장됩니다.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          disabled={busy}
          onClick={onClose}
          aria-label="닫기"
        >
          <X />
        </Button>
      </div>
      {applications.length > 0 && (
        <div className="mt-5 rounded-lg border px-3">
          <CompanyApplicationsTree rows={applications} />
        </div>
      )}
      <a
        className="my-6 flex items-center justify-between rounded-lg border bg-muted/50 p-4 text-sm font-medium text-primary"
        href={jobplanetSearch(company)}
        data-boot-da-good-job-company={company}
        data-job-ledger-company={company}
        target="_blank"
        rel="noreferrer"
      >
        잡플래닛에서 회사 찾기
        <ExternalLink className="size-4" />
      </a>
      {info.url &&
        /^https:\/\/www\.jobplanet\.co\.kr\/companies\/\d+(?:\/|$)/.test(
          info.url,
        ) && (
          <a
            href={info.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mb-5 inline-flex items-center gap-2 text-xs text-primary underline"
          >
            연결된 기업 페이지 열기
            <ExternalLink className="size-3" />
          </a>
        )}
      <div className="space-y-5">
        <Button
          variant="outline"
          className="w-full"
          disabled={busy}
          onClick={() => void discover()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Star />}회사명으로
          자동 연결
        </Button>
        {candidates.map((candidate) => (
          <Button
            key={candidate.url}
            variant="outline"
            className="h-auto w-full justify-start whitespace-normal py-3"
            disabled={busy}
            onClick={() => {
              setInfo((old) => ({
                ...old,
                url: candidate.url,
                state: "linked",
                rating: undefined,
                reviewCount: undefined,
              }));
              setCandidates([]);
              setMessage(
                candidate.name +
                  " 기업을 선택했습니다. 공개 통계를 조회하거나 저장해주세요.",
              );
            }}
          >
            {candidate.name}
            <ExternalLink className="ml-auto" />
          </Button>
        ))}
        <label className="grid gap-2 text-xs font-medium">
          잡플래닛 기업 페이지 주소
          <Input
            placeholder="https://www.jobplanet.co.kr/companies/12345"
            value={info.url || ""}
            onChange={(e) =>
              setInfo({ ...info, url: e.target.value, state: "unlinked" })
            }
          />
        </label>
        <Button
          variant="outline"
          className="w-full"
          disabled={busy || !info.url}
          onClick={() => void crawl()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Star />}공개
          페이지에서 평점·리뷰 수 가져오기
        </Button>
        {message && (
          <p
            role="status"
            className="rounded-lg bg-muted p-3 text-xs leading-6"
          >
            {message}
          </p>
        )}
        <p className="text-xs leading-6 text-muted-foreground">
          정확한 기업 페이지를 연결해주세요. 검색 목록은 자동 수집하지 않으며,
          공개된 통계만 조회합니다. 리뷰 본문은 잡플래닛에서 확인하세요.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-2 text-xs font-medium">
            평점 (0–5)
            <Input
              type="number"
              step="0.1"
              min="0"
              max="5"
              placeholder="미입력"
              value={info.rating ?? ""}
              onChange={(e) =>
                setInfo({
                  ...info,
                  rating:
                    e.target.value === "" ? undefined : Number(e.target.value),
                })
              }
            />
          </label>
          <label className="grid gap-2 text-xs font-medium">
            리뷰 수
            <Input
              type="number"
              min="0"
              step="1"
              placeholder="미입력"
              value={info.reviewCount ?? ""}
              onChange={(e) =>
                setInfo({
                  ...info,
                  reviewCount:
                    e.target.value === "" ? undefined : Number(e.target.value),
                })
              }
            />
          </label>
        </div>
        <label className="grid gap-2 text-xs font-medium">
          리뷰 확인 메모
          <textarea
            className="min-h-24 resize-y rounded-md border p-3 text-sm outline-none focus:ring-2 focus:ring-ring/20"
            maxLength={2000}
            placeholder="직접 확인한 내용과 나의 생각을 남겨보세요."
            value={info.note || ""}
            onChange={(e) => setInfo({ ...info, note: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={info.state === "missing"}
            onChange={(e) =>
              setInfo({
                ...info,
                state: e.target.checked ? "missing" : "unlinked",
                ...(e.target.checked
                  ? {
                      rating: undefined,
                      reviewCount: undefined,
                      url: undefined,
                    }
                  : {}),
              })
            }
          />
          검색했지만 회사 페이지를 찾지 못했어요
        </label>
        <p className="text-[11px] text-muted-foreground">
          {info.checkedAt
            ? "조회 시각: " + new Date(info.checkedAt).toLocaleString("ko-KR")
            : "평점·리뷰 메모는 직접 확인한 참고 정보입니다."}
        </p>
      </div>
      <div className="mt-7 flex justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={onClose}>
          취소
        </Button>
        <Button
          disabled={busy}
          onClick={async () => {
            if (
              info.rating !== undefined &&
              (!Number.isFinite(info.rating) ||
                info.rating < 0 ||
                info.rating > 5)
            ) {
              setMessage("평점은 0~5 사이로 입력해주세요.");
              return;
            }
            setBusy(true);
            try {
              if (
                await onSave({
                  ...info,
                  state:
                    info.state === "unlinked" && info.url
                      ? "linked"
                      : info.state,
                })
              )
                onClose();
              else
                setMessage(
                  "저장하지 못했습니다. 로그인 상태를 확인하고 다시 시도해주세요.",
                );
            } catch (e) {
              setMessage(String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          기업 정보 저장
        </Button>
      </div>
    </dialog>
  );
}
