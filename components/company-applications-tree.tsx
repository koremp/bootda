import { ChevronRight, CalendarDays, ExternalLink } from "lucide-react";
import { groupApplicationDates } from "@/lib/career.mjs";
import { key, type Row } from "@/shared/core.mjs";
export function CompanyApplicationsTree({ rows }: { rows: Row[] }) {
  const dates = groupApplicationDates(rows);
  const platforms = Array.from(new Set(rows.map((row) => row.source)))
    .map((source) => ({
      source,
      label:
        (
          {
            saramin: "사람인",
            jobkorea: "잡코리아",
            wanted: "원티드",
            manual: "직접 추가",
          } as Record<string, string>
        )[source] ||
        source ||
        "플랫폼 미입력",
      rows: rows.filter((row) => row.source === source),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "ko"));
  return (
    <div>
      <p className="py-2 text-xs font-medium">
        총 {rows.length}회 지원 · {platforms.length}개 플랫폼
      </p>
      <div className="mb-1 flex flex-wrap gap-1.5">
        {platforms.map((platform) => (
          <span
            key={platform.source}
            className="rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground"
          >
            {platform.label} {platform.rows.length}회
          </span>
        ))}
      </div>
      <details className="group/company text-xs">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md py-2 text-muted-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 transition-transform group-open/company:rotate-90" />
          <span>플랫폼·지원일별 기록 보기</span>
          <span className="ml-auto">
            {dates.filter((group) => group.date).length}개 지원일 ·{" "}
            {rows.length}건
          </span>
        </summary>
        <div className="ml-1.5 border-l pl-4">
          {platforms.map((platform) => (
            <details
              key={platform.source}
              className="group/platform border-b last:border-b-0"
              open
            >
              <summary className="flex cursor-pointer list-none items-center gap-2 py-3 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-3 transition-transform group-open/platform:rotate-90" />
                <span className="font-medium">{platform.label}</span>
                <span className="ml-auto text-muted-foreground">
                  {platform.rows.length}회 지원
                </span>
              </summary>
              <div className="ml-1.5 border-l pl-3">
                {groupApplicationDates(platform.rows).map((group) => (
                  <details
                    key={group.date}
                    className="group/date border-b last:border-b-0"
                  >
                    <summary className="flex cursor-pointer list-none items-center gap-2 py-3 [&::-webkit-details-marker]:hidden">
                      <ChevronRight className="size-3 transition-transform group-open/date:rotate-90" />
                      <CalendarDays className="size-3 text-muted-foreground" />
                      <span className="font-medium tabular-nums">
                        {group.date || "지원일 미입력"}
                      </span>
                      <span className="ml-auto text-muted-foreground">
                        {group.rows.length}건
                      </span>
                    </summary>
                    <ul className="mb-3 ml-5 space-y-3 border-l pl-3">
                      {group.rows.map((row) => (
                        <li key={key(row)}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{row.position}</span>
                            <span className="rounded bg-muted px-2 py-1 text-[10px]">
                              {row.status}
                            </span>
                          </div>
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {platform.label}
                            {row.applicationId
                              ? " · 지원 ID " + row.applicationId
                              : ""}
                          </p>
                          {row.url && (
                            <a
                              href={row.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-[10px] text-primary underline"
                            >
                              채용공고 보기
                              <ExternalLink className="size-2.5" />
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </details>
          ))}
        </div>
      </details>
    </div>
  );
}
