"use client";
import { lookupJobplanet } from "@/lib/jobplanet-browser";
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
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
  }, [paused]);
  useEffect(() => {
    if (!ready || saving || paused || loading) return;
    const group = groupCompanies(rows).find(
      (g) =>
        !attempted.current.has(g.id) &&
        !g.rows.some(
          (r) =>
            r.jobplanet?.url ||
            (r.jobplanet?.state && r.jobplanet.state !== "unlinked"),
        ),
    );
    if (!group) return;
    const currentGeneration = generation.current;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      attempted.current.add(group.id);
      setLoading(true);
      setStatus(group.name + " · 확장 연결 확인 후 잡플래닛 화면에서 회사를 선택해주세요.");
      try {
        const result = await lookupJobplanet({ company: group.name });
        if (cancelled || generation.current !== currentGeneration) return;
        if (result.state === "blocked") {
          setPaused(true);
          setStatus(
            "잡플래닛이 자동 조회를 차단했습니다. 잠시 후 다시 시도하거나 기업 페이지를 직접 연결해주세요.",
          );
          return;
        }
        if (result.state === "unavailable") {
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
          checkedAt: result.checkedAt,
        };
        const ok = await saveLatest.current(
          snapshot.map((r) =>
            companyKey(r.company) === group.id && !r.jobplanet?.url
              ? { ...r, jobplanet: { ...r.jobplanet, ...info } }
              : r,
          ),
        );
        setStatus(
          ok
            ? group.name +
                (result.matched
                  ? " · 선택한 기업 평점 저장 완료"
                  : result.state === "missing"
                    ? " · 회사 페이지 없음"
                    : " · 후보 확인 필요")
            : "기업정보 저장 실패",
        );
      } catch (e) {
        if (!cancelled) {
          setPaused(true);
          setStatus(e instanceof Error ? e.message : "자동 연결 실패");
        }
      } finally {
        if (cancelled) attempted.current.delete(group.id);
        if (mounted.current) {
          setLoading(false);
          setTick((n) => n + 1);
        }
      }
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, saving, paused, tick, companySignature]);
  return {
    loading,
    status,
    paused,
    retry: () => {
      attempted.current.clear();
      setPaused(false);
      setTick((n) => n + 1);
    },
    pause: () => {
      generation.current++;
      setPaused(true);
      setLoading(false);
      setStatus("자동 연결을 일시 중지했습니다.");
    },
  };
}
