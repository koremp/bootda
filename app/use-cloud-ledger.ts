"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { fields, key, type Row } from "../shared/core.mjs";
export type CloudRow = Row & { dbKey?: string; revision?: number };
type StatusChange = {
  id: string;
  status: string;
  resolve: (saved: boolean) => void;
};
export function useCloudLedger(userId: string) {
  const [rows, setRows] = useState<CloudRow[]>([]),
    [ready, setReady] = useState(false),
    [saving, setSaving] = useState(false),
    [refreshing, setRefreshing] = useState(false),
    [error, setError] = useState("");
  const locked = useRef(false),
    mounted = useRef(true),
    refreshVersion = useRef(0),
    confirmed = useRef<CloudRow[]>([]),
    statusQueue = useRef<StatusChange[]>([]);
  function showRows() {
    const next = confirmed.current.map((row) => {
      const changes = statusQueue.current.filter(
        (change) => change.id === key(row),
      );
      return changes.length
        ? { ...row, status: changes[changes.length - 1].status }
        : row;
    });
    if (mounted.current) setRows(next);
  }
  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    if (mounted.current) setRefreshing(true);
    try {
      const response = await fetch("/api/applications", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || "DB 조회 실패");
      if (body.userId !== userId)
        throw Error("로그인 계정이 변경되었습니다. 다시 로그인하세요.");
      if (mounted.current && version === refreshVersion.current) {
        confirmed.current = body.records;
        showRows();
        setReady(true);
      }
    } finally {
      if (mounted.current && version === refreshVersion.current)
        setRefreshing(false);
    }
  }, [userId]);
  useEffect(() => {
    mounted.current = true;
    refresh().catch((e) => setError(e.message));
    const update = () => {
      if (
        !locked.current &&
        document.visibilityState === "visible" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          document.activeElement?.tagName || "",
        )
      )
        refresh().catch((e) => setError(e.message));
    };
    window.addEventListener("focus", update);
    window.addEventListener("boot-da-synced", update);
    window.addEventListener("boot-da-good-job-synced", update);
    window.addEventListener("job-ledger-synced", update);
    const timer = setInterval(update, 15000);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("boot-da-synced", update);
      window.removeEventListener("boot-da-good-job-synced", update);
      window.removeEventListener("job-ledger-synced", update);
    };
  }, [refresh]);
  async function write(
    mode: "import" | "mutate" | "deleteAll",
    records: unknown[],
    optimisticRows?: CloudRow[],
    snapshot?: string,
  ) {
    if (locked.current) return false;
    locked.current = true;
    const previousRows = rows;
    // Ignore reads started before this edit so they cannot move a card back.
    refreshVersion.current++;
    setRefreshing(false);
    if (optimisticRows) setRows(optimisticRows);
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Boot-Da": "1" },
        body: JSON.stringify({ mode, records, expectedUserId: userId, snapshot }),
      });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || "DB 저장 실패");
      if (body.userId !== userId)
        throw Error("로그인 계정이 변경되었습니다. 다시 로그인하세요.");
      try {
        await refresh();
      } catch {
        // The write has already committed; do not undo it on a read failure.
        if (mounted.current)
          setError(
            "저장되었습니다. 최신 기록을 불러오지 못해 DB 새로고침이 필요합니다.",
          );
      }
      return true;
    } catch (e) {
      if (mounted.current) {
        if (optimisticRows) setRows(previousRows);
        setError(e instanceof Error ? e.message : "DB 저장 실패");
      }
      return false;
    } finally {
      locked.current = false;
      if (mounted.current) setSaving(false);
      void drainStatuses();
    }
  }
  async function drainStatuses() {
    if (locked.current || !statusQueue.current.length || !mounted.current)
      return;
    locked.current = true;
    setSaving(true);
    refreshVersion.current++;
    setRefreshing(false);
    try {
      while (statusQueue.current.length && mounted.current) {
        const change = statusQueue.current[0];
        const row = confirmed.current.find((row) => key(row) === change.id);
        let saved = false;
        try {
          if (!row) throw Error("지원 기록을 찾을 수 없습니다.");
          const response = await fetch("/api/applications", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Boot-Da": "1",
            },
            body: JSON.stringify({
              mode: "mutate",
              expectedUserId: userId,
              records: [
                {
                  op: "put",
                  data: { ...row, status: change.status },
                  previousKey: row.dbKey,
                  revision: row.revision || 0,
                },
              ],
            }),
          });
          const body = await response.json();
          if (!response.ok) throw Error(body.error || "DB 저장 실패");
          if (body.userId !== userId)
            throw Error("로그인 계정이 변경되었습니다. 다시 로그인하세요.");
          saved = true;
          confirmed.current = confirmed.current.map((item) =>
            item === row
              ? {
                  ...row,
                  status: change.status,
                  revision: (row.revision || 0) + 1,
                }
              : item,
          );
        } catch (e) {
          if (mounted.current)
            setError(
              `${row?.company || "지원 기록"} → ${change.status}: ${e instanceof Error ? e.message : "DB 저장 실패"}`,
            );
        }
        statusQueue.current.shift();
        showRows();
        change.resolve(saved);
        try {
          await refresh();
        } catch {
          // Stop rather than send subsequent edits with an unverified revision.
          for (const pending of statusQueue.current.splice(0))
            pending.resolve(false);
          showRows();
          if (mounted.current)
            setError(
              "최신 기록 조회에 실패했습니다. 대기 중인 변경을 취소했습니다. DB 새로고침 후 다시 시도하세요.",
            );
          break;
        }
      }
    } finally {
      locked.current = false;
      if (mounted.current) setSaving(false);
    }
  }
  function changeStatus(id: string, status: string) {
    if (!mounted.current) return Promise.resolve(false);
    if (!locked.current && !statusQueue.current.length) setError("");
    return new Promise<boolean>((resolve) => {
      statusQueue.current.push({ id, status, resolve });
      showRows();
      void drainStatuses();
    });
  }
  async function save(next: Row[], rename?: { from: string; to: string }) {
    const oldMap = new Map(rows.map((row) => [key(row), row])),
      nextMap = new Map(next.map((row) => [key(row), row]));
    const actions = [];
    if (rename) {
      const original = oldMap.get(rename.from);
      if (!original?.dbKey) return false;
      oldMap.set(rename.to, original);
    }
    for (const old of rows)
      if (key(old) !== rename?.from && !nextMap.has(key(old)))
        actions.push({ op: "delete", key: old.dbKey, revision: old.revision });
    for (const row of next) {
      const old = oldMap.get(key(row));
      if (
        !old ||
        fields.some((f) => old[f] !== row[f]) ||
        JSON.stringify(old.jobplanet) !== JSON.stringify(row.jobplanet)
      )
        actions.push({
          op: "put",
          data: row,
          previousKey: old?.dbKey,
          revision: old?.revision || 0,
        });
    }
    if (!actions.length) return true;
    return write("mutate", actions, next);
  }
  async function deleteAll() {
    if (rows.some((row) => !row.dbKey || !Number.isSafeInteger(row.revision))) {
      setError("기록의 버전을 확인할 수 없습니다. DB 새로고침 후 다시 시도하세요.");
      return false;
    }
    try {
      const fingerprint = rows.map((row) => `${row.dbKey}:${row.revision}`).sort().join(",");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fingerprint));
      const snapshot = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      return write("deleteAll", [], [], snapshot);
    } catch {
      setError("삭제할 기록을 확인하지 못했습니다. 다시 시도해주세요.");
      return false;
    }
  }
  return {
    rows,
    ready,
    refreshing,
    saving,
    error,
    setError,
    save,
    deleteAll,
    changeStatus,
    importRows: (records: Row[]) => write("import", records),
    refresh: () =>
      !locked.current && refresh().catch((e) => setError(e.message)),
  };
}
