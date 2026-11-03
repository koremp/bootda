import type { SupabaseClient } from "@supabase/supabase-js";

export async function signupStatus(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("signup_status");
  if (error || !["active", "pending", "blocked"].includes(data))
    throw Error("가입 상태를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.");
  return data as "active" | "pending" | "blocked";
}

export async function signupGuard(supabase: SupabaseClient) {
  const status = await signupStatus(supabase);
  if (status === "active") return null;
  return Response.json(
    { error: status === "blocked" ? "카카오 로그인은 일시 중단되었습니다. 다른 로그인 방법을 이용해주세요." : "회원가입 동의를 먼저 완료해주세요.", redirectTo: "/signup/consent" },
    { status: 403, headers: { "Cache-Control": "private, no-store" } },
  );
}
