"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useCloudLedger } from "./use-cloud-ledger";
import {
  fields,
  key,
  normalize,
  preview,
  toCSV,
  type Row,
  type Change,
  type CompanyInfo,
} from "../shared/core.mjs";
import {
  stages,
  statusOptions,
  stageFor,
  groupCompanies,
  companyKey,
  jobplanetSearch,
} from "@/lib/career.mjs";
import { parseCSV } from "../shared/core.mjs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Plus,
  Search,
  RefreshCw,
  Table2,
  Columns3,
  Building2,
  BriefcaseBusiness,
  MessagesSquare,
  Trophy,
  Trash2,
  ExternalLink,
  Star,
  Pencil,
  X,
  Inbox,
  Check,
  GripVertical,
  Loader2,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { debounce, throttle } from "@/lib/timing";
import { useCompanyLinks } from "./use-company-links";
import DeleteRecordsDialog from "./delete-records-dialog";
import { CompanyApplicationsTree } from "@/components/company-applications-tree";
import CompanyDialog from "./company-dialog";
import { parseLedgerFilters } from "@/lib/ledger-filters";
import { applicationSources, sourceLabel } from "@/lib/application-sources";
const labels: Record<string, string> = {
  source: "출처",
  applicationId: "지원 ID",
  company: "회사",
  position: "직무",
  appliedAt: "지원일",
  status: "지원 상태",
  url: "공고 URL",
  notes: "메모",
};
type SortField = "company" | "appliedAt" | "status" | "notes";
type Sort = { field: SortField; direction: "asc" | "desc" } | null;
const statusColors: Record<string, string> = {
  지원완료: "bg-stone-100 text-stone-600",
  서류통과: "bg-sky-50 text-sky-700",
  면접예정: "bg-amber-50 text-amber-700",
  합격: "bg-emerald-50 text-emerald-700",
  불합격: "bg-rose-50 text-rose-600",
  기타: "bg-violet-50 text-violet-600",
};
function RecordEditor({
  row,
  onSave,
  onClose,
}: {
  row: Row;
  onSave: (r: Row) => Promise<boolean>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [draft, setDraft] = useState(row),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      aria-labelledby="record-title"
      className="fixed inset-0 m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-xl overflow-auto rounded-2xl border bg-white p-7 shadow-2xl backdrop:bg-black/30 backdrop:backdrop-blur-sm"
    >
      <div className="mb-6 flex justify-between">
        <div>
          <p className="eyebrow">APPLICATION DETAILS</p>
          <h2 id="record-title" className="mt-2 text-xl font-semibold">
            지원 기록 편집
          </h2>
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
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            const r = normalize(draft);
            setBusy(true);
            if (await onSave({ ...draft, ...r })) onClose();
            else setError("저장하지 못했습니다. 다시 시도해주세요.");
          } catch (e) {
            setError(String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <label
              key={f}
              className={cn(
                "grid gap-2 text-xs font-medium",
                f === "notes" && "sm:col-span-2",
              )}
            >
              {labels[f]}
              {f === "source" ? (
                <select
                  className="native-select"
                  value={draft.source}
                  onChange={(e) =>
                    setDraft({ ...draft, source: e.target.value })
                  }
                >
                  {!Object.hasOwn(applicationSources, draft.source) && (
                    <option value={draft.source}>
                      {sourceLabel(draft.source)}
                    </option>
                  )}
                  {Object.entries(applicationSources).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              ) : f === "status" ? (
                <select
                  className="native-select"
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value })
                  }
                >
                  {!statusOptions.includes(draft.status) && (
                    <option>{draft.status}</option>
                  )}
                  {statusOptions.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              ) : f === "notes" ? (
                <Textarea
                  rows={4}
                  maxLength={2000}
                  value={draft.notes}
                  onChange={(e) =>
                    setDraft({ ...draft, notes: e.target.value })
                  }
                />
              ) : (
                <Input
                  type={
                    f === "appliedAt" ? "date" : f === "url" ? "url" : "text"
                  }
                  required={f === "company" || f === "position"}
                  maxLength={2000}
                  value={String(draft[f] ?? "")}
                  onChange={(e) => setDraft({ ...draft, [f]: e.target.value })}
                />
              )}
            </label>
          ))}
        </fieldset>
        {error && (
          <p role="alert" className="error mt-4">
            {error}
          </p>
        )}
        <div className="mt-7 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            취소
          </Button>
          <Button disabled={busy}>{busy ? "저장 중…" : "기록 저장"}</Button>
        </div>
      </form>
    </dialog>
  );
}
export default function Ledger({
  userId,
  board = false,
}: {
  userId: string;
  board?: boolean;
}) {
  const {
    rows,
    ready,
    saving,
    refreshing,
    error,
    setError,
    save,
    changeStatus,
    importRows,
    refresh,
  } = useCloudLedger(userId);
  const [companyMenu, setCompanyMenu] = useState<{
    company: string;
    x: number;
    y: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null),
    menuTarget = useRef<HTMLElement | null>(null);
  function openCompanyMenu(event: React.MouseEvent<HTMLElement>, name: string) {
    event.preventDefault();
    menuTarget.current = event.currentTarget;
    setCompanyMenu({
      company: name,
      x: Math.min(event.clientX, window.innerWidth - 270),
      y: Math.min(event.clientY, window.innerHeight - 140),
    });
  }
  useEffect(() => {
    if (!companyMenu) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const close = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node))
        setCompanyMenu(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCompanyMenu(null);
        menuTarget.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
    };
  }, [companyMenu]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchInput, setSearchInput] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [repeatedOnly, setRepeatedOnly] = useState(false);
  const [filtersOwner, setFiltersOwner] = useState<string | null>(null);
  const [filterStorageError, setFilterStorageError] = useState(false);
  const [accountFilterMessage, setAccountFilterMessage] = useState("");
  const [accountFilterSaving, setAccountFilterSaving] = useState(false);
  const filterEdits = useRef(0);
  const filterSession = useRef(0);
  function editFilters() {
    filterEdits.current++;
    setAccountFilterMessage(
      "변경한 조건을 다른 기기에도 적용하려면 계정에 저장해주세요.",
    );
  }
  const searchUpdate = useRef(
    debounce((value: string) => setQuery(value), 300),
  );
  useEffect(() => () => searchUpdate.current.cancel(), []);
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState(""),
    [sort, setSort] = useState<Sort>(null),
    [bulkStatus, setBulkStatus] = useState(""),
    [tab, setTab] = useState<"records" | "companies">("records"),
    [changes, setChanges] = useState<Change[]>([]),
    [selected, setSelected] = useState<string[]>([]),
    [checked, setChecked] = useState<string[]>([]),
    [editor, setEditor] = useState<{ row: Row; index: number } | null>(null),
    [company, setCompany] = useState<string | null>(null),
    [dropTarget, setDropTarget] = useState(""),
    [pendingDelete, setPendingDelete] = useState<{
      ids: string[];
      versions: string;
    } | null>(null);
  useEffect(() => {
    if (
      !board &&
      new URLSearchParams(window.location.search).get("view") === "companies"
    )
      setTab("companies");
  }, [board]);
  useEffect(() => {
    setPage(1);
  }, [query, filter, dateFrom, dateTo, repeatedOnly, sort, tab, pageSize]);
  useEffect(() => {
    searchUpdate.current.cancel();
    const session = ++filterSession.current;
    filterEdits.current = 0;
    setAccountFilterSaving(false);
    setAccountFilterMessage("계정에 저장된 필터를 불러오는 중…");
    let saved: Record<string, unknown> = {};
    try {
      const value = JSON.parse(
        localStorage.getItem(`job-ledger.filters.v1.${userId}`) || "{}",
      );
      if (value && typeof value === "object" && !Array.isArray(value))
        saved = value;
      setFilterStorageError(false);
    } catch {
      setFilterStorageError(true);
    }
    const text = (name: string) =>
      typeof saved[name] === "string" ? (saved[name] as string) : "";
    const date = (name: string) =>
      /^\d{4}-\d{2}-\d{2}$/.test(text(name)) ? text(name) : "";
    setSearchInput(text("query"));
    setQuery(text("query"));
    setFilter(text("filter"));
    setDateFrom(date("dateFrom"));
    setDateTo(date("dateTo"));
    setRepeatedOnly(saved.repeatedOnly === true);
    setFiltersOwner(userId);
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/ledger-filters", {
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw Error(body.error || "계정 필터 조회 실패");
        if (body.userId !== userId)
          throw Error("로그인 계정이 변경되었습니다.");
        if (!active || session !== filterSession.current || filterEdits.current)
          return;
        if (body.filters) {
          const saved = parseLedgerFilters(body.filters);
          searchUpdate.current.cancel();
          setSearchInput(saved.query);
          setQuery(saved.query);
          setFilter(saved.filter);
          setDateFrom(saved.dateFrom);
          setDateTo(saved.dateTo);
          setRepeatedOnly(saved.repeatedOnly === true);
          setAccountFilterMessage("계정에 저장된 필터를 적용했습니다.");
        } else
          setAccountFilterMessage(
            "현재 조건을 계정에 저장하면 다른 기기에서도 사용할 수 있습니다.",
          );
      } catch {
        if (active && !filterEdits.current)
          setAccountFilterMessage(
            "계정 필터를 불러오지 못했습니다. 새로고침하여 다시 시도해주세요.",
          );
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);
  async function saveAccountFilters() {
    if (accountFilterSaving) return;
    const session = filterSession.current;
    const edits = filterEdits.current;
    setAccountFilterSaving(true);
    setAccountFilterMessage("계정에 필터 저장 중…");
    // Prevent an outstanding account read from replacing the selected conditions.
    filterEdits.current++;
    try {
      const filters = parseLedgerFilters({
        query: searchInput,
        filter,
        dateFrom,
        dateTo,
        ...(repeatedOnly ? { repeatedOnly: true } : {}),
      });
      const response = await fetch("/api/ledger-filters", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Boot-Da": "1",
        },
        body: JSON.stringify({ expectedUserId: userId, filters }),
      });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || "계정 필터 저장 실패");
      if (body.userId !== userId) throw Error("로그인 계정이 변경되었습니다.");
      if (
        session === filterSession.current &&
        filterEdits.current === edits + 1
      )
        setAccountFilterMessage(
          "계정에 필터를 저장했습니다. 다른 기기에서 접속하면 적용됩니다.",
        );
    } catch (error) {
      if (session === filterSession.current)
        setAccountFilterMessage(
          error instanceof Error ? error.message : "계정 필터 저장 실패",
        );
    } finally {
      if (session === filterSession.current) setAccountFilterSaving(false);
    }
  }
  useEffect(() => {
    if (filtersOwner !== userId) return;
    try {
      localStorage.setItem(
        `job-ledger.filters.v1.${userId}`,
        JSON.stringify({
          query: searchInput,
          filter,
          dateFrom,
          dateTo,
          ...(repeatedOnly ? { repeatedOnly: true } : {}),
        }),
      );
      setFilterStorageError(false);
    } catch {
      setFilterStorageError(true);
    }
  }, [
    userId,
    filtersOwner,
    searchInput,
    filter,
    dateFrom,
    dateTo,
    repeatedOnly,
  ]);
  const refreshLatest = useRef(refresh);
  refreshLatest.current = refresh;
  const throttledRefresh = useRef(
    throttle(() => void refreshLatest.current(), 1000),
  ).current;
  const autoLinks = useCompanyLinks(rows, ready, saving, save);
  const groups = groupCompanies(rows),
    companyGroups = new Map(groups.map((g) => [g.id, g]));
  const visible = rows
    .map((r, i) => ({ r, i }))
    .filter(
      ({ r }) =>
        (!repeatedOnly ||
          (companyGroups.get(companyKey(r.company))?.rows.length || 0) > 1) &&
        (!filter ||
          r.status === filter ||
          (filter === "면접 진행 전체" && stageFor(r.status) === "면접예정") ||
          (filter === "불합격 전체" && stageFor(r.status) === "불합격")) &&
        (!dateFrom || (!!r.appliedAt && r.appliedAt >= dateFrom)) &&
        (!dateTo || (!!r.appliedAt && r.appliedAt <= dateTo)) &&
        [r.company, r.position, r.notes]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    );
  const columns = [
    ...stages,
    ...(rows.some((r) => stageFor(r.status) === "기타") ? ["기타"] : []),
  ];
  const statusSort = sort?.field === "status" ? sort.direction : "default";
  function toggleSort(field: SortField) {
    setSort((current) =>
      current?.field !== field
        ? { field, direction: "asc" }
        : current.direction === "asc"
          ? { field, direction: "desc" }
          : null,
    );
  }
  function sortHeader(field: SortField, label: string) {
    const direction = sort?.field === field ? sort.direction : null;
    const Icon =
      direction === "asc"
        ? ArrowUp
        : direction === "desc"
          ? ArrowDown
          : ArrowUpDown;
    return (
      <TableHead
        aria-sort={
          direction === "asc"
            ? "ascending"
            : direction === "desc"
              ? "descending"
              : "none"
        }
      >
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-sm py-2 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring",
            direction && "text-primary",
          )}
          onClick={() => toggleSort(field)}
          title={`${label}: ${direction === "asc" ? "내림차순 정렬" : direction === "desc" ? "기본 정렬로 복원" : "오름차순 정렬"}`}
        >
          {label}
          <Icon aria-hidden="true" className="size-3.5" />
        </button>
      </TableHead>
    );
  }
  if (sort) {
    const order = [...stages, "기타"];
    visible.sort((a, b) => {
      const left = a.r[sort.field].trim(),
        right = b.r[sort.field].trim();
      if (!left || !right) return (left ? -1 : right ? 1 : 0) || a.i - b.i;
      const difference =
        sort.field === "status"
          ? order.indexOf(stageFor(left)) - order.indexOf(stageFor(right))
          : left.localeCompare(right, "ko", {
              numeric: true,
              sensitivity: "base",
            }) ||
            (sort.field === "company"
              ? a.r.position.localeCompare(b.r.position, "ko", {
                  numeric: true,
                })
              : 0);
      return (sort.direction === "asc" ? difference : -difference) || a.i - b.i;
    });
    if (statusSort === "desc") columns.reverse();
  }
  const visibleCompanies = groupCompanies(visible.map(({ r }) => r));
  const totalItems =
    !board && tab === "companies" ? visibleCompanies.length : visible.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pageRows = visible.slice(pageStart, pageStart + pageSize);
  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);
  const checkedIds = new Set(checked);
  const selectedCount = rows.filter((r) => checkedIds.has(key(r))).length;
  async function updateSelectedStatus() {
    if (!bulkStatus || saving) return;
    const next = rows.map((r) =>
      checkedIds.has(key(r)) ? { ...r, status: bulkStatus } : r,
    );
    if (!next.some((r, i) => r.status !== rows[i].status)) return;
    if (await save(next)) {
      setChecked([]);
      setBulkStatus("");
    }
  }
  async function load(file: File) {
    try {
      if (file.size > 2_000_000) throw Error("파일은 2MB 이하만 가능합니다.");
      const text = await file.text(),
        parsed = file.name.endsWith(".csv") ? parseCSV(text) : JSON.parse(text),
        data = Array.isArray(parsed) ? parsed : parsed.records;
      if (!Array.isArray(data) || data.length > 5000)
        throw Error("최대 5,000개 기록만 가져올 수 있습니다.");
      const p = preview(rows, data);
      setChanges(p);
      setSelected(
        p.filter((c) => ["new", "changed"].includes(c.kind)).map((c) => c.id),
      );
      setError("");
    } catch (e) {
      setError(String(e));
    }
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([toCSV(rows)], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "applications.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function update(index: number, patch: Partial<Row>) {
    try {
      const updated = normalize({ ...rows[index], ...patch });
      if (rows.some((r, i) => i !== index && key(r) === key(updated)))
        throw Error("이미 같은 지원 기록이 있습니다.");
      const next = [...rows];
      next[index] = { ...rows[index], ...updated };
      return await save(next);
    } catch (e) {
      setError(String(e));
      return false;
    }
  }
  function remove(ids: string[]) {
    if (!ids.length || saving) return;
    setPendingDelete({
      ids: [...ids],
      versions: JSON.stringify(
        rows
          .filter((r) => ids.includes(key(r)))
          .map((r) => [key(r), r.revision]),
      ),
    });
  }
  function legacy() {
    try {
      const scoped = JSON.parse(
          localStorage.getItem("job-ledger.v1." + userId) || "[]",
        ),
        old = JSON.parse(localStorage.getItem("job-ledger.v1") || "[]");
      if (!Array.isArray(scoped) || !Array.isArray(old))
        throw Error("기존 기록 형식 오류");
      const p = preview(rows, [...scoped, ...old]);
      setChanges(p);
      setSelected(
        p.filter((c) => ["new", "changed"].includes(c.kind)).map((c) => c.id),
      );
    } catch (e) {
      setError(String(e));
    }
  }
  function add() {
    setEditor({
      row: normalize({
        company: "새 회사",
        position: "새 직무",
        applicationId: crypto.randomUUID(),
        appliedAt: new Date().toLocaleDateString("en-CA"),
      }),
      index: -1,
    });
  }
  const currentCompany = company ? companyGroups.get(company) : null;
  return (
    <main className="mx-auto max-w-[1480px] px-5 py-9 md:px-10 md:py-12">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="eyebrow">MY CAREER WORKSPACE</p>
          <h1 className="mt-3 text-[28px] font-semibold tracking-[-.045em] md:text-3xl">
            {board ? "한눈에 보는 지원 여정" : "나의 지원 기록"}
            <span className="text-primary">.</span>
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            {board
              ? "카드를 이동하며 다음 단계를 준비하세요."
              : "어제의 지원부터 내일의 기회까지, 빠짐없이 기록하세요."}
          </p>
        </div>
        <Button disabled={!ready || saving} onClick={add}>
          <Plus />
          지원 기록 추가
        </Button>
      </header>
      <section
        aria-label="지원 현황"
        className="my-8 grid grid-cols-2 gap-3 lg:grid-cols-5"
      >
        {[
          {
            label: "전체 지원",
            value: rows.length,
            unit: "건",
            icon: BriefcaseBusiness,
            hint: "지금까지의 모든 도전",
          },
          {
            label: "지원한 회사",
            value: groups.length,
            unit: "곳",
            icon: Building2,
            hint: `여러 번 지원한 회사 ${groups.filter((g) => g.rows.length > 1).length}곳`,
          },
          {
            label: "면접 진행",
            value: rows.filter((r) => stageFor(r.status) === "면접예정").length,
            unit: "건",
            icon: MessagesSquare,
            hint: "예정된 면접과 면접 후 결과 대기",
          },
          {
            label: "불합격",
            value: rows.filter((r) => stageFor(r.status) === "불합격").length,
            unit: "건",
            icon: X,
            hint: "서류 · 면접 단계별 결과를 확인해요",
          },
          {
            label: "최종 합격",
            value: rows.filter((r) => stageFor(r.status) === "합격").length,
            unit: "건",
            icon: Trophy,
            hint: "새로운 시작을 응원해요",
          },
        ].map((stat, i) => (
          <Card
            key={stat.label}
            className={cn(
              "gap-0 border p-5 shadow-none",
              i === 4 && "border-[#dde6d5] bg-[#edf2e7]",
            )}
          >
            <div className="mb-5 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                {stat.label}
              </span>
              <stat.icon className="size-4 text-primary/60" />
            </div>
            <p className="text-[30px] font-semibold leading-none tracking-tight">
              {ready ? stat.value : "–"}
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                {stat.unit}
              </span>
            </p>
            <p className="mt-3 text-[10px] text-muted-foreground">
              {stat.hint}
            </p>
          </Card>
        ))}
      </section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b">
        <nav aria-label="보기 방식" className="flex gap-5 text-xs">
          <Link
            className={cn(
              "flex items-center gap-2 border-b-2 pb-4",
              !board && tab === "records"
                ? "border-primary font-semibold text-primary"
                : "border-transparent text-muted-foreground",
            )}
            href="/"
            onClick={() => setTab("records")}
          >
            <Table2 className="size-3.5" />
            전체 기록
          </Link>
          <Link
            className={cn(
              "flex items-center gap-2 border-b-2 pb-4",
              board
                ? "border-primary font-semibold text-primary"
                : "border-transparent text-muted-foreground",
            )}
            href="/kanban"
          >
            <Columns3 className="size-3.5" />
            칸반 보드
          </Link>
          <button
            className={cn(
              "flex items-center gap-2 border-b-2 pb-4",
              !board && tab === "companies"
                ? "border-primary font-semibold text-primary"
                : "border-transparent text-muted-foreground",
            )}
            onClick={() => {
              if (board) window.location.assign("/?view=companies");
              else setTab("companies");
            }}
          >
            <Building2 className="size-3.5" />
            회사별 보기
          </button>
        </nav>
        <div
          role="status"
          className="mb-3 flex items-center gap-2 text-[10px] text-muted-foreground"
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              error ? "bg-red-400" : ready ? "bg-emerald-500" : "bg-amber-400",
            )}
          />
          {saving && <Loader2 className="size-3 animate-spin" />}
          {saving
            ? "변경사항 저장 중…"
            : error
              ? "저장 또는 동기화 오류 · 아래 오류를 확인하세요"
              : ready
                ? "모든 변경사항 저장됨"
                : "기록을 불러오는 중…"}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="기록 새로고침"
            disabled={saving || refreshing}
            onClick={() => throttledRefresh()}
          >
            <RefreshCw
              className={cn("size-3", (saving || refreshing) && "animate-spin")}
            />
          </Button>
        </div>
      </div>
      {autoLinks.status && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border bg-white px-4 py-3 text-xs text-muted-foreground"
        >
          {autoLinks.loading && <Loader2 className="size-3.5 animate-spin" />}
          <span className="flex-1">{autoLinks.status}</span>
          {autoLinks.paused && (
            <a
              className="text-primary underline"
              href="https://github.com/koremp/boot-da-good-job/releases"
              target="_blank"
              rel="noopener noreferrer"
            >
              확장 설치·업데이트
            </a>
          )}
          {autoLinks.paused ? (
            <Button variant="ghost" size="xs" onClick={() => autoLinks.retry()}>
              잡플래닛 평점 검색
            </Button>
          ) : (
            <Button variant="ghost" size="xs" onClick={autoLinks.pause}>
              일시 중지
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="error mb-5">
          {error}
        </p>
      )}
      <fieldset disabled={!ready || (saving && !board)} className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-3 size-3.5 text-muted-foreground" />
              <Input
                className="w-60 bg-white pl-9"
                aria-label="검색"
                placeholder="회사, 직무, 메모 검색"
                value={searchInput}
                onChange={(e) => {
                  editFilters();
                  setSearchInput(e.target.value);
                  searchUpdate.current(e.target.value);
                }}
              />
            </div>
            <select
              aria-label="상태 필터"
              className="native-select"
              value={filter}
              onChange={(e) => {
                editFilters();
                setFilter(e.target.value);
              }}
            >
              <option value="">모든 상태</option>
              <option>면접 진행 전체</option>
              <option>불합격 전체</option>
              {Array.from(new Set(rows.map((r) => r.status))).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <label className="flex cursor-pointer items-center gap-2 rounded-md border bg-white px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={repeatedOnly}
                onChange={(e) => {
                  editFilters();
                  setRepeatedOnly(e.target.checked);
                }}
              />
              여러 번 지원한 회사만
            </label>
            <label className="flex items-center gap-2 text-xs">
              지원일 시작
              <Input
                type="date"
                aria-label="지원일 시작"
                className="w-40 bg-white"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => {
                  editFilters();
                  setDateFrom(e.target.value);
                }}
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              지원일 종료
              <Input
                type="date"
                aria-label="지원일 종료"
                className="w-40 bg-white"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => {
                  editFilters();
                  setDateTo(e.target.value);
                }}
              />
            </label>
            <Button
              variant="outline"
              onClick={() => {
                editFilters();
                searchUpdate.current.cancel();
                setSearchInput("");
                setQuery("");
                setFilter("");
                setDateFrom("");
                setDateTo("");
                setRepeatedOnly(false);
              }}
            >
              필터 초기화
            </Button>
            <Button
              variant="outline"
              disabled={
                accountFilterSaving ||
                !!(dateFrom && dateTo && dateFrom > dateTo)
              }
              onClick={() => void saveAccountFilters()}
            >
              {accountFilterSaving ? "필터 저장 중…" : "계정에 필터 저장"}
            </Button>
            <p
              role="status"
              className="flex items-center text-xs text-muted-foreground"
            >
              {accountFilterMessage}
            </p>
            <p
              role="status"
              className="flex items-center text-xs text-muted-foreground"
            >
              검색 결과 총 {totalItems}건
              {!board && tab === "companies"
                ? ` · 지원 기록 ${visible.length}건`
                : ""}
            </p>
            <p className="flex items-center text-xs text-muted-foreground">
              {filterStorageError
                ? "필터를 저장하지 못했습니다. 브라우저 저장 설정을 확인해주세요."
                : "검색 조건은 이 브라우저에 자동 저장됩니다."}
            </p>
            {dateFrom && dateTo && dateFrom > dateTo && (
              <p role="alert" className="error text-xs">
                시작일은 종료일보다 늦을 수 없습니다.
              </p>
            )}
            <select
              aria-label="지원 상태 정렬"
              className="native-select"
              value={statusSort}
              onChange={(e) =>
                setSort(
                  e.target.value === "default"
                    ? null
                    : {
                        field: "status",
                        direction: e.target.value as "asc" | "desc",
                      },
                )
              }
            >
              <option value="default">기본 정렬</option>
              <option value="asc">지원 상태 오름차순</option>
              <option value="desc">지원 상태 내림차순</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={legacy}
              className="text-xs text-muted-foreground"
            >
              이전 기록 가져오기
            </Button>
            <Button variant="outline" size="sm" asChild>
              <label className="cursor-pointer">
                <ArrowUpFromLine className="size-3.5" />
                가져오기
                <input
                  aria-label="CSV 또는 JSON 파일 가져오기"
                  type="file"
                  accept=".json,.csv"
                  disabled={!ready || saving}
                  onChange={(e) => {
                    if (e.target.files?.[0]) void load(e.target.files[0]);
                    e.target.value = "";
                  }}
                  hidden
                />
              </label>
            </Button>
            <Button variant="outline" size="sm" onClick={download}>
              <ArrowDownToLine className="size-3.5" />
              CSV 내보내기
            </Button>
          </div>
        </div>
        {!!changes.length && (
          <section className="mb-5 rounded-xl border bg-[#edf2e7] p-5">
            <h2 className="font-semibold">가져오기 미리보기</h2>
            <p className="my-2 text-xs text-muted-foreground">
              상태 변경만 반영하며 기존 메모와 기업 정보는 유지합니다.
            </p>
            <div className="max-h-60 overflow-auto">
              {changes.map((c, i) => (
                <label
                  key={i}
                  className="flex items-center gap-3 border-b py-3 text-xs"
                >
                  <input
                    type="checkbox"
                    disabled={!["new", "changed"].includes(c.kind)}
                    checked={
                      selected.includes(c.id) &&
                      ["new", "changed"].includes(c.kind)
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, c.id]
                          : selected.filter((id) => id !== c.id),
                      )
                    }
                  />
                  <Badge variant="outline">
                    {
                      (
                        {
                          new: "신규",
                          changed:
                            c.old?.status === c.row.status
                              ? "공고 링크 추가"
                              : "상태 변경",
                          same: "동일",
                          duplicate: "동일 지원 중복",
                        } as Record<string, string>
                      )[c.kind]
                    }
                  </Badge>
                  {c.row.company} · {c.row.position} / {c.old?.status}
                  {c.kind === "changed" ? " → " : ""}
                  {c.row.status}
                </label>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <Button
                disabled={!selected.length}
                onClick={async () => {
                  if (
                    await importRows(
                      changes
                        .filter(
                          (c) =>
                            selected.includes(c.id) && c.kind !== "duplicate",
                        )
                        .map((c) => c.row),
                    )
                  )
                    setChanges([]);
                }}
              >
                선택 기록 저장
              </Button>
              <Button variant="outline" onClick={() => setChanges([])}>
                취소
              </Button>
            </div>
          </section>
        )}
        {selectedCount > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border bg-white p-3 text-xs">
            <span>{selectedCount}건 선택</span>
            <select
              aria-label="일괄 변경할 지원 상태"
              className="native-select"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
            >
              <option value="">변경할 상태 선택</option>
              {statusOptions.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <Button
              size="sm"
              disabled={
                !bulkStatus ||
                !rows.some(
                  (r) => checkedIds.has(key(r)) && r.status !== bulkStatus,
                )
              }
              onClick={() => void updateSelectedStatus()}
            >
              선택 상태 변경
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void remove(checked)}
            >
              <Trash2 />
              선택 삭제
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setChecked([])}>
              선택 해제
            </Button>
          </div>
        )}
        {!ready ? (
          <div className="flex min-h-72 items-center justify-center gap-3 rounded-xl border bg-white text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            지원 기록을 불러오고 있어요.
          </div>
        ) : board ? (
          <>
            <label className="mb-3 flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                aria-label="현재 검색 결과 전체 선택"
                checked={
                  visible.length > 0 &&
                  visible.every(({ r }) => checkedIds.has(key(r)))
                }
                onChange={(e) =>
                  setChecked(
                    e.target.checked
                      ? Array.from(
                          new Set([
                            ...checked,
                            ...visible.map(({ r }) => key(r)),
                          ]),
                        )
                      : checked.filter(
                          (id) => !visible.some(({ r }) => key(r) === id),
                        ),
                  )
                }
              />
              현재 검색 결과 전체 선택
            </label>
            <p className="mb-4 text-xs text-muted-foreground">
              카드를 다른 열로 끌어놓거나, 카드의 상태 선택 메뉴를 이용하세요.
              변경은 계정에 저장됩니다.
            </p>
            <div className="grid auto-cols-[270px] grid-flow-col gap-4 overflow-x-auto pb-5">
              {columns.map((stage) => (
                <section
                  key={stage}
                  className={cn(
                    "min-h-[420px] rounded-xl border border-transparent bg-[#eef0eb] p-3",
                    dropTarget === stage && "border-primary bg-[#e5eddd]",
                  )}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropTarget(stage);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node))
                      setDropTarget("");
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropTarget("");
                    if (stage === "기타") return;
                    const id = e.dataTransfer.getData("text/plain"),
                      index = rows.findIndex((r) => key(r) === id);
                    if (index >= 0 && stageFor(rows[index].status) !== stage)
                      void changeStatus(id, stage);
                  }}
                >
                  <h2 className="mb-4 flex items-center gap-2 px-1 text-xs font-semibold">
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        stage === "합격"
                          ? "bg-emerald-500"
                          : stage === "면접예정"
                            ? "bg-amber-400"
                            : "bg-stone-400",
                      )}
                    />
                    {stage === "면접예정" ? "면접 진행" : stage}
                    <span className="ml-auto text-muted-foreground">
                      {
                        visible.filter(({ r }) => stageFor(r.status) === stage)
                          .length
                      }
                    </span>
                  </h2>
                  {visible
                    .filter(({ r }) => stageFor(r.status) === stage)
                    .map(({ r, i }) => (
                      <article
                        draggable
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text/plain", key(r))
                        }
                        key={key(r)}
                        className="mb-3 rounded-lg border bg-white p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between">
                          <input
                            type="checkbox"
                            className="mr-2 mt-0.5"
                            aria-label={`${r.company} ${r.position} 선택`}
                            checked={checkedIds.has(key(r))}
                            onChange={(e) =>
                              setChecked(
                                e.target.checked
                                  ? [...checked, key(r)]
                                  : checked.filter((id) => id !== key(r)),
                              )
                            }
                            onDragStart={(e) => e.preventDefault()}
                          />
                          <button
                            onContextMenu={(event) =>
                              openCompanyMenu(event, r.company)
                            }
                            onClick={() => setCompany(companyKey(r.company))}
                            className="text-left text-[13px] font-semibold hover:text-primary"
                          >
                            {r.company}
                          </button>
                          <GripVertical className="size-3.5 text-muted-foreground/50" />
                        </div>
                        <p className="mb-3 mt-2 text-xs text-muted-foreground">
                          {r.position}
                        </p>
                        {(companyGroups.get(companyKey(r.company))?.rows
                          .length || 0) > 1 && (
                          <span className="mb-3 inline-block rounded bg-muted px-2 py-1 text-[10px] text-primary">
                            같은 회사{" "}
                            {
                              companyGroups.get(companyKey(r.company))?.rows
                                .length
                            }
                            건
                          </span>
                        )}
                        <div className="flex items-center justify-between border-t pt-3 text-[10px] text-muted-foreground">
                          <span>{r.appliedAt || "날짜 미입력"}</span>
                          <div className="flex">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`${r.company} 편집`}
                              disabled={saving}
                              onClick={() => setEditor({ row: r, index: i })}
                            >
                              <Pencil className="size-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              className="text-muted-foreground hover:text-destructive"
                              aria-label={`${r.company} 삭제`}
                              disabled={saving}
                              onClick={() => void remove([key(r)])}
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        </div>
                        <select
                          aria-label={`${r.company} 지원 상태`}
                          className="native-select mt-3 h-8 w-full text-xs"
                          value={r.status}
                          onChange={(e) =>
                            void changeStatus(key(r), e.target.value)
                          }
                        >
                          {!statusOptions.includes(r.status) && (
                            <option>{r.status}</option>
                          )}
                          {statusOptions.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </article>
                    ))}
                  {!visible.some(({ r }) => stageFor(r.status) === stage) && (
                    <p className="py-12 text-center text-[11px] text-muted-foreground">
                      {stage === "기타"
                        ? "직접 입력한 상태"
                        : "이 단계의 지원 기록이 없어요"}
                    </p>
                  )}
                </section>
              ))}
            </div>
          </>
        ) : tab === "companies" ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleCompanies
              .slice(pageStart, pageStart + pageSize)
              .map((g) => {
                const info = g.rows.find((r) => r.jobplanet)?.jobplanet;
                return (
                  <Card key={g.id} className="gap-4 p-5 shadow-none">
                    <div className="flex justify-between">
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-sm font-semibold text-primary">
                          {g.name[0]}
                        </span>
                        <div>
                          <h2
                            tabIndex={0}
                            onContextMenu={(event) =>
                              openCompanyMenu(event, g.name)
                            }
                            className="text-sm font-semibold"
                          >
                            {g.name}
                          </h2>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            지원 {g.rows.length}건 · 직무{" "}
                            {new Set(g.rows.map((r) => r.position)).size}개
                          </p>
                        </div>
                      </div>
                      {g.rows.length > 1 && (
                        <Badge variant="secondary" className="h-6 text-[10px]">
                          여러 번 지원
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(new Set(g.rows.map((r) => r.status))).map(
                        (s) => (
                          <Badge
                            key={s}
                            variant="secondary"
                            className={statusColors[stageFor(s)]}
                          >
                            {s}
                          </Badge>
                        ),
                      )}
                    </div>
                    <div className="rounded-lg bg-muted/70 p-3 text-xs">
                      <div className="flex items-center gap-1.5">
                        <Star className="size-3 text-amber-500" />
                        {info?.rating !== undefined
                          ? `${info.rating.toFixed(1)} / 5.0`
                          : "평점 미확인"}
                        <span className="ml-auto text-muted-foreground">
                          {info?.reviewCount !== undefined
                            ? `리뷰 ${info.reviewCount.toLocaleString()}건`
                            : info?.state === "missing"
                              ? "회사 페이지 없음"
                              : info?.state === "blocked"
                                ? "접근 차단"
                                : "잡플래닛 미연결"}
                        </span>
                      </div>
                      {info?.note && (
                        <p className="mt-2 line-clamp-2 leading-5 text-muted-foreground">
                          {info.note}
                        </p>
                      )}
                    </div>
                    <CompanyApplicationsTree rows={g.rows} />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCompany(g.id)}
                    >
                      기업 정보 · 잡플래닛 연결
                      <ExternalLink className="size-3" />
                    </Button>
                  </Card>
                );
              })}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border bg-white">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="w-10 pl-4">
                    <input
                      type="checkbox"
                      aria-label="현재 페이지 전체 선택"
                      checked={
                        pageRows.length > 0 &&
                        pageRows.every(({ r }) => checked.includes(key(r)))
                      }
                      onChange={(e) =>
                        setChecked(
                          e.target.checked
                            ? Array.from(
                                new Set([
                                  ...checked,
                                  ...pageRows.map(({ r }) => key(r)),
                                ]),
                              )
                            : checked.filter(
                                (id) =>
                                  !pageRows.some(({ r }) => key(r) === id),
                              ),
                        )
                      }
                    />
                  </TableHead>
                  {sortHeader("company", "회사 / 직무")}
                  {sortHeader("appliedAt", "지원일")}
                  {sortHeader("status", "지원 상태")}
                  <TableHead>기업 정보</TableHead>
                  {sortHeader("notes", "메모 / 이력")}
                  <TableHead className="w-20">관리</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map(({ r, i }) => {
                  const g = companyGroups.get(companyKey(r.company)),
                    info = g?.rows.find((x) => x.jobplanet)?.jobplanet;
                  return (
                    <TableRow key={key(r)}>
                      <TableCell className="pl-4">
                        <input
                          type="checkbox"
                          aria-label={`${r.company} ${r.position} 선택`}
                          checked={checked.includes(key(r))}
                          onChange={(e) =>
                            setChecked(
                              e.target.checked
                                ? [...checked, key(r)]
                                : checked.filter((id) => id !== key(r)),
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="min-w-56 py-4">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/60 text-xs font-semibold text-primary">
                            {r.company[0]}
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <button
                                className="text-[13px] font-semibold hover:text-primary"
                                onContextMenu={(event) =>
                                  openCompanyMenu(event, r.company)
                                }
                                onClick={() =>
                                  setCompany(companyKey(r.company))
                                }
                              >
                                {r.company}
                              </button>
                              {g && g.rows.length > 1 && (
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] text-muted-foreground">
                                  {g.rows.length}건 지원
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {r.position}
                            </p>
                            <span className="mt-1 inline-block text-[9px] text-muted-foreground/70">
                              {sourceLabel(r.source)}{" "}
                              {r.url && (
                                <a
                                  href={r.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="ml-2 underline"
                                >
                                  공고 보기
                                </a>
                              )}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs tabular-nums text-muted-foreground">
                        {r.appliedAt || "–"}
                      </TableCell>
                      <TableCell>
                        <select
                          aria-label={`${r.company} 지원 상태`}
                          className={cn(
                            "h-8 max-w-40 rounded-md border-0 px-2 text-xs font-medium outline-none focus:ring-2 focus:ring-ring/30",
                            statusColors[stageFor(r.status)],
                          )}
                          value={r.status}
                          onChange={(e) =>
                            void update(i, { status: e.target.value })
                          }
                        >
                          {!statusOptions.includes(r.status) && (
                            <option>{r.status}</option>
                          )}
                          {statusOptions.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell>
                        <button
                          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
                          onContextMenu={(event) =>
                            openCompanyMenu(event, r.company)
                          }
                          onClick={() => setCompany(companyKey(r.company))}
                        >
                          <Star className="size-3 text-amber-500" />
                          {info?.rating !== undefined
                            ? info.rating.toFixed(1)
                            : info?.state === "missing"
                              ? "페이지 없음"
                              : "기업 정보 연결"}
                        </button>
                      </TableCell>
                      <TableCell className="max-w-52">
                        <Input
                          aria-label={`${r.company} notes`}
                          title={r.notes || undefined}
                          key={r.notes}
                          defaultValue={r.notes}
                          maxLength={2000}
                          className="h-8 min-w-36 truncate border-transparent px-2 text-xs shadow-none hover:border-input"
                          placeholder="메모 남기기…"
                          onBlur={(e) => {
                            if (
                              e.target.value !== r.notes.replace(/[\r\n]/g, "")
                            )
                              void update(i, { notes: e.target.value });
                          }}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.nativeEvent.isComposing
                            ) {
                              e.preventDefault();
                              e.currentTarget.blur();
                            }
                          }}
                        />
                        {!!r.history?.length && (
                          <details className="mt-1 px-2 text-[10px] text-muted-foreground">
                            <summary>변경 이력 {r.history.length}회</summary>
                            {r.history.map((h, j) => (
                              <p className="py-2" key={j}>
                                {h.from} → {h.to}
                                <br />
                                {new Date(h.at).toLocaleString("ko-KR")}
                              </p>
                            ))}
                          </details>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${r.company} 편집`}
                            onClick={() => setEditor({ row: r, index: i })}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={`${r.company} 삭제`}
                            onClick={() => void remove([key(r)])}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {!visible.length && (
              <div className="px-6 py-20 text-center">
                <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-muted">
                  <Inbox className="size-5 text-primary/70" />
                </span>
                <h2 className="mb-2 mt-5 text-sm font-semibold">
                  {rows.length
                    ? "조건에 맞는 기록이 없어요"
                    : "첫 지원 기록을 남겨보세요"}
                </h2>
                <p className="mx-auto max-w-sm text-xs leading-6 text-muted-foreground">
                  {rows.length
                    ? "검색어나 상태, 지원일 필터를 변경해보세요."
                    : "직접 기록을 추가하거나, CSV·JSON 파일을 가져오세요. Chrome 확장으로 모은 기록도 함께 관리할 수 있어요."}
                </p>
                {!rows.length && (
                  <Button
                    variant="outline"
                    className="mt-5"
                    size="sm"
                    onClick={add}
                  >
                    <Plus />첫 기록 추가하기
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {!board && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <p aria-live="polite">
              {tab === "companies" ? "회사" : "기록"} {totalItems}건 중{" "}
              {totalItems ? pageStart + 1 : 0}–
              {Math.min(pageStart + pageSize, totalItems)}건 표시
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2">
                페이지당 표시
                <select
                  className="rounded-md border bg-background px-2 py-1.5"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                >
                  {[20, 50, 100].map((size) => (
                    <option key={size} value={size}>
                      {size}개
                    </option>
                  ))}
                </select>
              </label>
              <nav aria-label="페이지 이동" className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 1}
                  onClick={() => setPage(1)}
                >
                  처음
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  이전
                </Button>
                <span className="px-2 tabular-nums" aria-label="현재 페이지">
                  {currentPage} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  다음
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage(totalPages)}
                >
                  마지막
                </Button>
              </nav>
            </div>
          </div>
        )}
        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[10px] leading-6 text-muted-foreground">
          <p>
            {board
              ? "드래그 또는 상태 메뉴로 지원 단계를 바꿀 수 있습니다."
              : "메모는 Enter 또는 포커스를 옮기면 저장됩니다. 여러 줄 메모는 관리의 편집 버튼에서 작성할 수 있습니다."}
            <br />
            회사명 표기를 정리해 같은 회사를 묶습니다. 법인이 다른 경우 회사명을
            구분해서 기록해주세요.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="text-[10px] text-muted-foreground hover:text-destructive"
            disabled={!rows.length}
            onClick={() => void remove(rows.map(key))}
          >
            <Trash2 className="size-3" />
            전체 기록 삭제
          </Button>
        </footer>
      </fieldset>
      {companyMenu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="회사 메뉴"
          style={{
            left: Math.max(8, companyMenu.x),
            top: Math.max(8, companyMenu.y),
          }}
          className="fixed z-50 min-w-64 rounded-lg border bg-white p-1.5 shadow-xl"
        >
          <a
            role="menuitem"
            href={jobplanetSearch(companyMenu.company)}
            target="_blank"
            rel="noopener noreferrer"
            data-boot-da-company={companyMenu.company}
            data-job-ledger-company={companyMenu.company}
            onClick={() => setCompanyMenu(null)}
            className="flex items-center gap-2 rounded-md p-2.5 text-xs outline-none hover:bg-muted focus:bg-muted"
          >
            <ExternalLink className="size-3.5" />
            잡플래닛에서 찾아 연결
          </a>
          <button
            role="menuitem"
            className="w-full rounded-md p-2.5 text-left text-xs outline-none hover:bg-muted focus:bg-muted"
            onClick={() => {
              setCompany(companyKey(companyMenu.company));
              setCompanyMenu(null);
            }}
          >
            지원일별 기록 · 기업 정보
          </button>
          <p className="px-2.5 py-1 text-[10px] text-muted-foreground">
            페이지 연결에는 확장 v1.7.0이 필요합니다.
          </p>
        </div>
      )}
      {pendingDelete && (
        <DeleteRecordsDialog
          count={pendingDelete.ids.length}
          onClose={() => setPendingDelete(null)}
          onConfirm={async () => {
            const current = JSON.stringify(
              rows
                .filter((r) => pendingDelete.ids.includes(key(r)))
                .map((r) => [key(r), r.revision]),
            );
            if (current !== pendingDelete.versions) return false;
            const ok = await save(
              rows.filter((r) => !pendingDelete.ids.includes(key(r))),
            );
            if (ok) setChecked([]);
            return ok;
          }}
        />
      )}
      {editor && (
        <RecordEditor
          row={editor.row}
          onClose={() => setEditor(null)}
          onSave={(r) =>
            editor.index < 0 ? save([...rows, r]) : update(editor.index, r)
          }
        />
      )}
      {currentCompany && (
        <CompanyDialog
          company={currentCompany.name}
          count={currentCompany.rows.length}
          applications={currentCompany.rows}
          initial={currentCompany.rows.find((r) => r.jobplanet)?.jobplanet}
          onClose={() => setCompany(null)}
          onSave={async (info: CompanyInfo) => {
            try {
              const next = rows.map((r) =>
                companyKey(r.company) === currentCompany.id
                  ? { ...r, jobplanet: info }
                  : r,
              );
              return await save(next);
            } catch (e) {
              setError(String(e));
              return false;
            }
          }}
        />
      )}
    </main>
  );
}
