export type LedgerFilters = {
  query: string;
  source?: string;
  sources?: string[];
  filter: string;
  dateFrom: string;
  dateTo: string;
  repeatedOnly?: boolean;
};

export function validFilterDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export function parseLedgerFilters(value: unknown): LedgerFilters {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("필터 형식이 올바르지 않습니다.");
  const input = value as Record<string, unknown>;
  if (
    input.repeatedOnly !== undefined &&
    typeof input.repeatedOnly !== "boolean"
  )
    throw Error("필터 값이 올바르지 않습니다.");
  const text = (name: string, limit: number) => {
    const v = input[name];
    if (typeof v !== "string" || v.length > limit)
      throw Error("필터 값이 올바르지 않습니다.");
    return v;
  };
  const date = (name: string) => {
    const v = text(name, 10);
    if (v && !validFilterDate(v)) throw Error("유효한 날짜를 입력하세요.");
    return v;
  };
  if (
    input.sources !== undefined &&
    (!Array.isArray(input.sources) ||
      input.sources.length > 100 ||
      input.sources.some((v) => typeof v !== "string" || !v || v.length > 2000))
  )
    throw Error("필터 값이 올바르지 않습니다.");
  const sources = input.sources as string[] | undefined;
  const result = {
    query: text("query", 2000),
    ...(sources?.length ? { sources: Array.from(new Set(sources)) } : {}),
    ...(input.source !== undefined && input.source !== ""
      ? { source: text("source", 2000) }
      : {}),
    filter: text("filter", 2000),
    dateFrom: date("dateFrom"),
    dateTo: date("dateTo"),
    ...(input.repeatedOnly === true ? { repeatedOnly: true } : {}),
  };
  if (result.dateFrom && result.dateTo && result.dateFrom > result.dateTo)
    throw Error("시작일은 종료일보다 늦을 수 없습니다.");
  return result;
}
