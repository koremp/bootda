"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { fields, key, type Row } from "../shared/core.mjs";
export type CloudRow = Row & { dbKey?: string; revision?: number };
export function useCloudLedger(userId: string) {
  const [rows, setRows] = useState<CloudRow[]>([]),
    [ready, setReady] = useState(false),
    [saving, setSaving] = useState(false),
    [refreshing, setRefreshing] = useState(false),
    [error, setError] = useState("");
  const locked = useRef(false),
    mounted = useRef(true);
  const refresh = useCallback(async () => {
    if (mounted.current) setRefreshing(true);
    try {
      const response = await fetch("/api/applications", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || "DB 조회 실패");
      if (body.userId !== userId)
        throw Error("로그인 계정이 변경되었습니다. 다시 로그인하세요.");
      if (mounted.current) {
        setRows(body.records);
        setReady(true);
      }
    } finally {
      if (mounted.current) setRefreshing(false);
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
    window.addEventListener("job-ledger-synced", update);
    const timer = setInterval(update, 15000);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("job-ledger-synced", update);
    };
  }, [refresh]);
  async function write(mode: "import" | "mutate", records: unknown[]) {
    if (locked.current) return false;
    locked.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Job-Ledger": "1" },
        body: JSON.stringify({ mode, records, expectedUserId: userId }),
      });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || "DB 저장 실패");
      await refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "DB 저장 실패");
      return false;
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }
  async function save(next: Row[]) {
    const oldMap = new Map(rows.map((row) => [key(row), row])),
      nextMap = new Map(next.map((row) => [key(row), row]));
    const actions = [];
    for (const old of rows)
      if (!nextMap.has(key(old)))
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
    return write("mutate", actions);
  }
  return {
    rows,
    ready,
    refreshing,
    saving,
    error,
    setError,
    save,
    importRows: (records: Row[]) => write("import", records),
    refresh: () => refresh().catch((e) => setError(e.message)),
  };
}
