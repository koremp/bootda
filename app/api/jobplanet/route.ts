import { createClient } from "@/lib/supabase/server";
import { validWriteOrigin } from "@/lib/application-input.mjs";
import { crawlCompany, resolveCompany } from "@/lib/jobplanet.mjs";
export const runtime = "nodejs";
const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const requests = new Map<string, number>();
export async function POST(request: Request) {
  if (!validWriteOrigin(request))
    return json({ error: "허용되지 않은 요청입니다." }, 403);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ error: "로그인이 필요합니다." }, 401);
  const now = Date.now();
  for (const [id, at] of requests) if (now - at > 1000) requests.delete(id);
  if (requests.has(user.id))
    return json({ error: "잠시 후 다시 조회해주세요." }, 429);
  requests.set(user.id, now);
  try {
    const raw = await request.text();
    if (raw.length > 2000) return json({ error: "주소가 너무 깁니다." }, 400);
    const { url, company } = JSON.parse(raw);
    if (typeof company === "string")
      return json(await resolveCompany(company.trim()));
    if (typeof url !== "string")
      return json({ error: "기업 페이지 주소를 입력하세요." }, 400);
    return json(await crawlCompany(url));
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException)
      return json({
        state: "unavailable",
        error: "외부 페이지를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.",
      });
    return json(
      { error: error instanceof Error ? error.message : "조회 실패" },
      400,
    );
  }
}
