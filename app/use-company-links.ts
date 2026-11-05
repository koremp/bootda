"use client";
import {
  lookupJobplanet,
  publishJobplanetProgress,
} from "@/lib/jobplanet-browser";
import { useEffect, useRef, useState } from "react";
import { companyKey, groupCompanies } from "@/lib/career.mjs";
import type { CloudRow } from "./use-cloud-ledger";
import type { Row } from "@/shared/core.mjs";
export function useCompanyLinks(
  rows: CloudRow[],
  ready: boolean,
  saving: boolean,
  save: (rows: Row[]) => Promise<boolean>,
) {
  const latest = useRef(rows);
  latest.current = rows;
  const saveLatest = useRef(save);
  saveLatest.current = save;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const attempted = useRef(new Set<string>());
  const deferred = useRef(new Set<string>());
  const manualPhase = useRef(false);
  const directSelection = useRef(false);
  const targets = useRef(new Set<string>());
  const refreshExisting = useRef(false);
  const [paused, setPaused] = useState(true),
    [loading, setLoading] = useState(false),
    [status, setStatus] = useState(
      "로그인한 잡플래닛 계정으로 평점을 검색하세요.",
    ),
    [tick, setTick] = useState(0);
  const companySignature = groupCompanies(rows)
    .map(
      (g) =>
        g.id +
        ":" +
        g.rows.length +
        ":" +
        (g.rows.find((r) => r.jobplanet)?.jobplanet?.url ||
          g.rows.find((r) => r.jobplanet)?.jobplanet?.state ||
          ""),
    )
    .join("|");
  const [progress, setProgress] = useState({
    total: 0,
    completed: 0,
    automaticCompleted: 0,
    linkedCompleted: 0,
    manualRemaining: 0,
    automaticChecked: 0,
    phase: "automatic" as "automatic" | "manual",
    directSelection: false,
    current: 0,
    label: "",
  });
  const batch = useRef(progress);
  function updateProgress(next: typeof progress, publish = true) {
    batch.current = next;
    setProgress(next);
    if (publish) publishJobplanetProgress(next);
  }
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
  }, [paused]);
  useEffect(() => {
    if (!ready || saving || paused || loading) return;
    const groups = groupCompanies(rows);
    let group = groups.find(
      (g) => targets.current.has(g.id) && !attempted.current.has(g.id),
    );
    if (!group && deferred.current.size) {
      manualPhase.current = true;
      group = groups.find((g) => deferred.current.has(g.id));
    }
    if (!group) {
      if (batch.current.total && batch.current.current) {
        setStatus(
          batch.current.completed === batch.current.total
            ? "잡플래닛 평점 검색 완료"
            : "검색 종료 · 저장하지 못한 회사는 다시 검색해주세요.",
        );
        setPaused(true);
      }
      return;
    }
    const currentGeneration = generation.current;
    let cancelled = false;
    let started = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      started = true;
      attempted.current.add(group.id);
      if (manualPhase.current) deferred.current.delete(group.id);
      setLoading(true);
      setStatus(
        group.name +
          (manualPhase.current
            ? directSelection.current ? " · 검색 결과에서 회사를 직접 선택해주세요." : " · 자동 연동 완료 · 남은 회사를 직접 선택해주세요."
            : " · 백그라운드 평점 확인 중 · 미일치 회사는 나중에 선택합니다."),
      );
      try {
        const currentProgress = {
          ...batch.current,
          phase: manualPhase.current ? "manual" as const : "automatic" as const,
          current: manualPhase.current ? batch.current.completed + 1 : attempted.current.size,
          label: group.name + (manualPhase.current ? " · 남은 회사 직접 선택" : " · 백그라운드 평점 확인 중"),
        };
        updateProgress(currentProgress, false);
        const result = await lookupJobplanet({
          mode: directSelection.current ? "direct" : manualPhase.current ? "manual" : "automatic",
          company: group.name,
          postings: latest.current
            .filter((row) => companyKey(row.company) === group.id && row.url)
            .map((row) => ({
              title: row.position || "채용공고 원문",
              url: row.url,
            })),
          progress: currentProgress,
        });
        if (
          !mounted.current ||
          cancelled ||
          generation.current !== currentGeneration
        )
          return;
        if (result.state === "deferred") {
          deferred.current.add(group.id);
          updateProgress({ ...batch.current, automaticChecked: batch.current.automaticChecked + 1, manualRemaining: batch.current.manualRemaining + 1, label: group.name + " · 자동 검색 후 직접 선택 예정" });
          setStatus(group.name + " · 직접 선택 대기 · 다음 회사 자동 검색 중");
          return;
        }
        if (result.state === "blocked") {
          updateProgress({ ...batch.current, label: "접근 차단 · 검색 중지" });
          setPaused(true);
          setStatus(
            "잡플래닛이 자동 조회를 차단했습니다. 잠시 후 다시 시도하거나 기업 페이지를 직접 연결해주세요.",
          );
          return;
        }
        if (result.state === "unavailable") {
          updateProgress({ ...batch.current, label: "조회 실패 · 검색 중지" });
          setPaused(true);
          setStatus(
            "기업정보를 확인할 수 없어 자동 조회를 잠시 멈췄습니다. 회사가 없는 것으로 판단하지 않습니다.",
          );
          return;
        }
        const snapshot = latest.current;
        if (!snapshot.some((r) => companyKey(r.company) === group.id)) return;
        const info = {
          state: result.state as NonNullable<Row["jobplanet"]>["state"],
          url: result.matched && result.state === "ok" ? result.url : undefined,
          rating:
            result.matched && result.state === "ok" ? result.rating : undefined,
          reviewCount:
            result.matched && result.state === "ok"
              ? result.reviewCount
              : undefined,
          logoUrl: result.matched && result.state === "ok" ? result.logoUrl : undefined,
          checkedAt: result.checkedAt,
        };
        const ok = await saveLatest.current(
          snapshot.map((r) =>
            companyKey(r.company) === group.id &&
            (refreshExisting.current || !r.jobplanet?.url)
              ? { ...r, jobplanet: { ...r.jobplanet, ...info } }
              : r,
          ),
        );
        if (!mounted.current || generation.current !== currentGeneration)
          return;
        updateProgress({
          ...batch.current,
          completed: batch.current.completed + (ok ? 1 : 0),
          linkedCompleted: batch.current.linkedCompleted + (ok && result.matched && result.state === "ok" ? 1 : 0),
          automaticChecked: batch.current.automaticChecked + (!manualPhase.current ? 1 : 0),
          automaticCompleted: batch.current.automaticCompleted + (ok && !manualPhase.current && result.matched && result.state === "ok" ? 1 : 0),
          manualRemaining: batch.current.manualRemaining - (ok && manualPhase.current ? 1 : 0),
          label: group.name + (ok ? " · 저장 완료" : " · 저장 실패"),
        });
        setStatus(
          ok
            ? group.name +
                (result.matched
                  ? " · 선택한 기업 평점 저장 완료"
                  : result.state === "missing"
                    ? " · 잡플래닛 평점 없음"
                    : " · 후보 확인 필요")
            : "기업정보 저장 실패",
        );
      } catch (e) {
        if (
          !cancelled &&
          mounted.current &&
          generation.current === currentGeneration
        ) {
          updateProgress({
            ...batch.current,
            label: "검색 중지 · 붙다에서 안내를 확인해주세요.",
          });
          setPaused(true);
          setStatus(e instanceof Error ? e.message : "자동 연결 실패");
        }
      } finally {
        if (cancelled) attempted.current.delete(group.id);
        if (mounted.current && generation.current === currentGeneration) {
          setLoading(false);
          setTick((n) => n + 1);
        }
      }
    }, 150);
    return () => {
      // Saving a personal rating must not discard a company selection already
      // pending in Jobplanet. Pause and unmount are checked before applying it.
      if (!started) cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, saving, paused, tick, companySignature]);
  return {
    loading,
    progress,
    status,
    paused,
    retry: (companyIds?: string[], mode: "automatic" | "direct" = "automatic") => {
      generation.current++;
      attempted.current.clear();
      deferred.current.clear();
      directSelection.current = mode === "direct";
      manualPhase.current = directSelection.current;
      refreshExisting.current = companyIds !== undefined;
      const selected = companyIds === undefined ? null : new Set(companyIds);
      targets.current = new Set(
        groupCompanies(latest.current)
          .filter((g) =>
            selected
              ? selected.has(g.id)
              : !g.rows.some(
                  (r) =>
                    r.jobplanet?.url ||
                    (r.jobplanet?.state && r.jobplanet.state !== "unlinked"),
                ),
          )
          .map((g) => g.id),
      );
      updateProgress(
        {
          total: targets.current.size,
          completed: 0,
          automaticCompleted: 0,
          linkedCompleted: 0,
          manualRemaining: directSelection.current ? targets.current.size : 0,
          automaticChecked: 0,
          phase: directSelection.current ? "manual" : "automatic",
          directSelection: directSelection.current,
          current: 0,
          label: "검색 준비 중",
        },
        false,
      );
      setStatus(
        batch.current.total
          ? "잡플래닛 평점 검색 준비 중"
          : "새로 검색할 회사가 없습니다.",
      );
      setLoading(false);
      setPaused(batch.current.total === 0);
      setTick((n) => n + 1);
    },
    pause: () => {
      generation.current++;
      updateProgress({ ...batch.current, label: "일시 중지" });
      setPaused(true);
      setLoading(false);
      setStatus("자동 연결을 일시 중지했습니다.");
    },
  };
}
