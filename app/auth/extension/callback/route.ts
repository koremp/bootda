import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  extensionFlowCookie,
  extensionReturnUrl,
  validExtensionState,
} from "@/lib/extension-auth";

export async function GET(request: NextRequest) {
  const store = await cookies();
  const raw = store.get(extensionFlowCookie)?.value;
  store.set(extensionFlowCookie, "", {
    path: "/auth/extension/callback",
    maxAge: 0,
  });
  let flow;
  try {
    flow = JSON.parse(raw || "null");
  } catch {
    /* Invalid or expired flow. */
  }
  const destination = extensionReturnUrl(flow?.returnUrl);
  if (
    !destination ||
    !validExtensionState(flow?.state) ||
    !Number.isFinite(flow?.at) ||
    Date.now() - flow.at > 600_000 ||
    flow.at > Date.now()
  ) {
    return NextResponse.json(
      { error: "확장 로그인이 만료되었습니다. 확장에서 다시 시도해주세요." },
      { status: 400 },
    );
  }
  destination.searchParams.set("state", flow.state);
  const code = request.nextUrl.searchParams.get("code");
  let ok = false;
  if (code && !request.nextUrl.searchParams.has("error")) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      ok = !error;
    } catch {
      /* Return only a generic failure to the extension. */
    }
  }
  destination.searchParams.set(ok ? "ok" : "error", ok ? "1" : "callback");
  return NextResponse.redirect(destination, {
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
