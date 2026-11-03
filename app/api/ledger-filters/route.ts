import { createClient } from "@/lib/supabase/server";
import { readBody, validWriteOrigin } from "@/lib/application-input.mjs";
import { parseLedgerFilters } from "@/lib/ledger-filters";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return json({ error: "로그인이 필요합니다." }, 401);
  try {
    const saved = user.user_metadata?.ledger_filters;
    return json({
      userId: user.id,
      filters: saved == null ? null : parseLedgerFilters(saved),
    });
  } catch {
    return json({ error: "저장된 필터를 불러오지 못했습니다." }, 500);
  }
}

export async function POST(request: Request) {
  if (!validWriteOrigin(request))
    return json({ error: "허용되지 않은 요청입니다." }, 403);
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return json({ error: "로그인이 필요합니다." }, 401);
  try {
    const body = await readBody(request);
    if (body.expectedUserId !== user.id)
      return json(
        { error: "로그인 계정이 변경되었습니다. 다시 로그인하세요." },
        409,
      );
    const filters = parseLedgerFilters(body.filters);
    // Store preferences only; metadata is never used for authorization.
    const { error } = await supabase.auth.updateUser({
      data: { ledger_filters: filters },
    });
    if (error)
      return json(
        { error: "계정에 필터를 저장하지 못했습니다. 다시 시도해주세요." },
        500,
      );
    return json({ userId: user.id, filters });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "잘못된 요청입니다." },
      400,
    );
  }
}
