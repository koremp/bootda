import { POST as importApplications } from "@/app/api/applications/route";
import { extensionOrigin } from "@/lib/extension-auth";
import { readBody } from "@/lib/application-input.mjs";
import { requestOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";
const json = (error: string, status: number) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );

// Chrome host permissions grant the extension cookie-backed network access.
// This endpoint allows approved imports only; normal web mutations stay same-origin.
export async function POST(request: Request) {
  if (
    !extensionOrigin(request.headers.get("origin")) ||
    (request.headers.get("x-boot-da") !== "1" &&
      request.headers.get("x-boot-da-good-job") !== "1") ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  ) {
    return json("허용되지 않은 확장 요청입니다.", 403);
  }
  let body;
  try {
    body = await readBody(request);
  } catch {
    return json("전송 데이터가 올바르지 않거나 너무 큽니다.", 400);
  }
  if (body?.mode !== "import" || body?.fromExtension !== true)
    return json("확장에서는 승인한 기록 가져오기만 허용됩니다.", 400);
  const headers = new Headers(request.headers);
  headers.set("origin", requestOrigin(request));
  // Reuse verified cookie identity, expectedUserId, batch receipts and validation.
  return importApplications(
    new Request(new URL("/api/applications", request.url), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}
