import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "./lib/supabase/config";
export async function proxy(request: NextRequest) {
  const protectedPage = ["/", "/kanban"].includes(request.nextUrl.pathname);
  const signInDestination =
    request.nextUrl.pathname === "/" ? "/intro" : "/login";
  const config = supabaseConfig();
  if (!config)
    return protectedPage
      ? NextResponse.redirect(new URL(signInDestination, request.url))
      : NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([name, value]) =>
          response.headers.set(name, value),
        );
      },
    },
  });
  const { data, error } = await supabase.auth.getClaims();
  if (protectedPage && (error || !data?.claims?.sub)) {
    const redirect = NextResponse.redirect(
      new URL(signInDestination, request.url),
    );
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: ["/kanban", "/", "/login", "/auth/:path*", "/api/:path*"],
};
