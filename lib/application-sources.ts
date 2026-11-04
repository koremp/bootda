export const applicationSources: Record<string, string> = {
  manual: "직접 추가",
  saramin: "사람인",
  jobkorea: "잡코리아",
  wanted: "원티드",
  email: "이메일",
  company: "자사페이지(그리팅, 노션, 나인하이어)",
};

export function sourceLabel(source: string) {
  return Object.hasOwn(applicationSources, source)
    ? applicationSources[source]
    : source || "플랫폼 미입력";
}
