export const LEGAL_VERSION = "2026-11-02";
export function legalDetails() {
  const operator = process.env.LEGAL_OPERATOR_NAME?.trim();
  const email = process.env.LEGAL_CONTACT_EMAIL?.trim();
  const infrastructure = process.env.LEGAL_INFRASTRUCTURE_DETAILS?.trim();
  return {
    operator: operator || "미정",
    email: email || "미정",
    infrastructure: infrastructure || "수탁자의 처리 국가·연락처·로그 및 백업 보유기간 등 세부사항 확인 중",
    ready: Boolean(operator && email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && infrastructure),
  };
}
