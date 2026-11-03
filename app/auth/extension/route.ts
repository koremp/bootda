import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/request-origin";
import {
  extensionFlowCookie,
  extensionReturnUrl,
  validExtensionState,
} from "@/lib/extension-auth";

export async function GET(request: NextRequest) {
  const returnUrl = extensionReturnUrl(
    request.nextUrl.searchParams.get("return_url"),
  );
  const state = request.nextUrl.searchParams.get("state");
  if (!returnUrl || !validExtensionState(state)) {
    return NextResponse.json(
      { error: "올바른 확장 로그인 요청이 아닙니다." },
      { status: 400 },
    );
  }
  const store = await cookies();
  store.set(
    extensionFlowCookie,
    JSON.stringify({ returnUrl: returnUrl.href, state, at: Date.now() }),
    {
      httpOnly: true,
      secure: requestOrigin(request).startsWith("https:"),
      sameSite: "lax",
      path: "/auth/extension/callback",
      maxAge: 600,
    },
  );
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: new URL("/auth/extension/callback", requestOrigin(request))
        .href,
      skipBrowserRedirect: true,
      queryParams: { scope: "openid email", prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    returnUrl.searchParams.set("state", state!);
    returnUrl.searchParams.set("error", "oauth_start");
    return NextResponse.redirect(returnUrl, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  return NextResponse.redirect(data.url, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
