import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { supabaseConfig } from "../../../lib/supabase/config";
import { readBody, validWriteOrigin } from "../../../lib/application-input.mjs";
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  return json(
    error || !user
      ? { error: "웹앱에 로그인해주세요." }
      : {
          userId: user.id,
          email: user.email || "로그인 계정",
          // Public project URL identifies the DB; never return API keys or tokens.
          databaseUrl: supabaseConfig()?.url,
        },
    error || !user ? 401 : 200,
  );
}
export async function DELETE(request: NextRequest) {
  if (!validWriteOrigin(request))
    return json({ error: "허용되지 않은 요청입니다." }, 403);
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user)
    return json({ error: "다시 로그인한 후 탈퇴해주세요." }, 401);
  let body;
  try {
    body = await readBody(request);
  } catch {
    return json({ error: "탈퇴 확인 내용을 다시 입력해주세요." }, 400);
  }
  if (body?.expectedUserId !== user.id || body?.confirmation !== "탈퇴")
    return json({ error: "계정과 탈퇴 확인 문구를 확인해주세요." }, 400);
  const { error: deleteError } = await supabase.rpc("delete_own_account", {
    p_expected_user_id: user.id,
    p_confirmation: body.confirmation,
  });
  if (deleteError)
    return json(
      {
        error:
          deleteError.code === "42501"
            ? "로그인이 만료되었습니다. 다시 로그인한 후 탈퇴해주세요."
            : "탈퇴하지 못했습니다. 잠시 후 다시 시도해주세요.",
      },
      deleteError.code === "42501" ? 401 : 500,
    );
  // Deletion is committed. Cookie cleanup failures must not report it as failed.
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {}
  const response = json({ deleted: true });
  const config = supabaseConfig();
  if (config) {
    const prefix =
      "sb-" + new URL(config.url).hostname.split(".")[0] + "-auth-token";
    for (const cookie of request.cookies.getAll())
      if (cookie.name.startsWith(prefix))
        response.cookies.set(cookie.name, "", { path: "/", maxAge: 0 });
  }
  return response;
}
