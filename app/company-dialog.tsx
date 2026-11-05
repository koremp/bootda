"use client";
import { CompanyLogo } from "@/components/company-logo";
import { lookupJobplanet } from "@/lib/jobplanet-browser";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ExternalLink, Loader2, Star, X } from "lucide-react";
import { CompanyApplicationsTree } from "@/components/company-applications-tree";
import type { Row, CompanyInfo } from "@/shared/core.mjs";
export default function CompanyDialog({
  company,
  count,
  applications = [],
  initial,
  searchInProgress = false,
  onSave,
  onClose,
  onRequestSearch,
}: {
  company: string;
  count: number;
  applications?: Row[];
  initial?: CompanyInfo;
  searchInProgress?: boolean;
  onSave: (data: CompanyInfo) => Promise<boolean>;
  onClose: () => void;
  onRequestSearch?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const active = useRef(true);
  function close() {
    active.current = false;
    onClose();
  }
  const [info, setInfo] = useState<CompanyInfo>(
      initial || { state: "unlinked" },
    ),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [candidates, setCandidates] = useState<{ name: string; url: string }[]>([]);
  const latestInfo = useRef(info);
  latestInfo.current = info;
  const initialSnapshot = JSON.stringify(initial || { state: "unlinked" });
  const previousInitial = useRef(initialSnapshot);
  useEffect(() => {
    const previous = JSON.parse(previousInitial.current) as CompanyInfo;
    const incoming = JSON.parse(initialSnapshot) as CompanyInfo;
    previousInitial.current = initialSnapshot;
    // Refresh untouched fields without discarding edits made in the open dialog.
    setInfo((draft) => {
      let next = { ...draft };
      const fields = new Set([
        ...Object.keys(previous),
        ...Object.keys(incoming),
      ]);
      for (const field of fields) {
        const name = field as keyof CompanyInfo;
        if (draft[name] === previous[name])
          next = { ...next, [name]: incoming[name] };
      }
      return next;
    });
  }, [initialSnapshot]);
  useEffect(() => {
    active.current = true;
    ref.current?.showModal();
    return () => {
      active.current = false;
    };
  }, []);
  async function discover() {
    setBusy(true);
    setMessage("확장 연결 확인 후 잡플래닛 화면에서 회사를 선택해주세요.");
    try {
      const result = await lookupJobplanet({
        company,
        postings: applications
          .filter((row) => row.url)
          .map((row) => ({
            title: row.position || "채용공고 원문",
            url: row.url,
          })),
      });
      if (!active.current) return;
      setCandidates(result.candidates || []);
      const next = {
        ...latestInfo.current,
        ...result,
        state: result.state as CompanyInfo["state"],
        reviewCount: result.reviewCount,
        ...(result.matched && result.state === "ok"
          ? {}
          : { url: undefined, rating: undefined, reviewCount: undefined }),
      };
      setInfo(next);
      if (
        (result.matched && result.state === "ok") ||
        result.state === "missing"
      ) {
        const saved = await onSave(next);
        if (!active.current) return;
        setMessage(
          saved
            ? result.state === "missing"
              ? "회사 페이지 없음으로 저장했습니다."
              : `${result.name} · 선택한 기업의 별점을 저장했습니다.`
            : "선택한 정보를 저장하지 못했습니다. 다시 저장해주세요.",
        );
        return;
      }
      setMessage(
        result.matched
          ? `${result.name} 기업 페이지를 선택했습니다.`
          : result.state === "ambiguous"
            ? "동일하거나 유사한 이름의 기업이 있습니다. 정확한 회사를 선택해주세요."
            : result.state === "missing"
              ? "일치하는 회사 페이지가 없습니다."
              : result.state === "blocked"
                ? "잡플래닛이 자동 조회를 차단했습니다. 회사가 없는 것으로 판단하지 않습니다."
                : "회사 페이지를 확인하지 못했습니다. 직접 연결하거나 나중에 다시 시도해주세요.",
      );
    } catch (e) {
      if (active.current)
        setMessage(e instanceof Error ? e.message : "자동 연결 실패");
    } finally {
      if (active.current) setBusy(false);
    }
  }
  async function crawl() {
    setBusy(true);
    setMessage("");
    try {
      const data = await lookupJobplanet({ url: info.url });
      if (!active.current) return;
      setInfo((old) => ({
        ...old,
        ...data,
        state: data.state as CompanyInfo["state"],
        ...(data.state !== "ok"
          ? { rating: undefined, reviewCount: undefined }
          : {}),
      }));
      setMessage(
        (data.name ? `확인한 기업: ${data.name}. ` : "") +
          (
            {
              ok: "잡플래닛 화면의 별점을 가져왔습니다. 회사가 일치하는지 확인한 뒤 저장해주세요.",
              missing: "이 기업 페이지는 존재하지 않거나 삭제되었습니다.",
              blocked:
                "잡플래닛이 자동 접근을 차단했습니다. 회사가 없는 경우와는 다릅니다. 직접 입력하거나 원문에서 확인해주세요.",
              unavailable:
                "공개 페이지에서 평점·리뷰 정보를 확인하지 못했습니다. 회사가 없는 것으로 판단하지 않습니다.",
            } as Record<string, string>
          )[data.state],
      );
    } catch (e) {
      if (active.current)
        setMessage(e instanceof Error ? e.message : "연결 오류");
    } finally {
      if (active.current) setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="fixed inset-0 m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-2xl border bg-white p-7 shadow-2xl backdrop:bg-black/30 backdrop:backdrop-blur-sm"
      aria-labelledby="company-title"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="eyebrow">COMPANY RESEARCH</p>
          <h2 id="company-title" className="mt-2 text-xl font-semibold">
            <CompanyLogo
              rows={applications.map((row) => ({ ...row, jobplanet: info }))}
              className="mr-2 inline-block size-8"
            />
            {company}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            같은 회사의 지원 {count}건에 함께 저장됩니다.
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={close} aria-label="닫기">
          <X />
        </Button>
      </div>
      {applications.length > 0 && (
        <div className="mt-5 rounded-lg border px-3">
          <CompanyApplicationsTree rows={applications} />
        </div>
      )}
      <button
        type="button"
        className="my-6 flex w-full items-center justify-between rounded-lg border bg-muted/50 p-4 text-sm font-medium text-primary disabled:cursor-wait disabled:opacity-50"
        disabled={busy || searchInProgress}
        onClick={() => onRequestSearch ? onRequestSearch() : void discover()}
      >
        잡플래닛에서 회사 찾기
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <ExternalLink className="size-4" />
        )}
      </button>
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
      {searchInProgress && (
        <p className="mb-4 rounded-lg bg-muted p-3 text-xs">
          선택한 회사의 평점 검색이 진행 중입니다. 채용공고를 확인하거나 이 창을
          닫을 수 있습니다.
        </p>
      )}
      <div className="space-y-5">
        <Button
          variant="outline"
          className="w-full"
          disabled={busy || searchInProgress}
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
                  " 기업을 선택했습니다. 별점을 가져온 뒤 저장해주세요.",
              );
            }}
          >
            {candidate.name} · {new URL(candidate.url).pathname.split("/")[2]}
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
          disabled={busy || searchInProgress || !info.url}
          onClick={() => void crawl()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Star />}잡플래닛
          페이지에서 별점 가져오기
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
          확장 프로그램으로 로그인한 잡플래닛 계정에서 검색합니다. 후보의 기업
          페이지를 확인한 뒤 선택해주세요.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-2 text-xs font-medium">
            잡플래닛 별점 (0–5)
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
            주관적 별점 (0–5)
            <Input
              type="number"
              step="0.1"
              min="0"
              max="5"
              placeholder="미평가"
              value={info.personalRating ?? ""}
              onChange={(event) =>
                setInfo({
                  ...info,
                  personalRating:
                    event.target.value === ""
                      ? undefined
                      : Number(event.target.value),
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
        <Button variant="outline" onClick={close}>
          취소
        </Button>
        <Button
          disabled={busy}
          onClick={async () => {
            if (
              info.personalRating !== undefined &&
              (!Number.isFinite(info.personalRating) ||
                info.personalRating < 0 ||
                info.personalRating > 5)
            ) {
              setMessage("주관적 별점은 0~5 사이로 입력해주세요.");
              return;
            }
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
              if (active.current) setBusy(false);
            }
          }}
        >
          별점·메모 저장
        </Button>
      </div>
    </dialog>
  );
}
