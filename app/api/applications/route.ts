import { createClient } from "../../../lib/supabase/server";
import {
  parseBatch,
  readBody,
  validWriteOrigin,
} from "../../../lib/application-input.mjs";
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
  const records = [];
  for (let offset = 0; offset < 100000; offset += 1000) {
    const { data, error } = await supabase
      .from("applications")
      .select("record_key,data,revision,updated_at")
      .eq("user_id", user.id)
      .order("record_key")
      .range(offset, offset + 999);
    if (error) return json({ error: "DB 기록을 불러오지 못했습니다." }, 500);
    records.push(
      ...data.map((item) => ({
        ...item.data,
        dbKey: item.record_key,
        revision: item.revision,
        updatedAt: item.updated_at,
      })),
    );
    if (data.length < 1000) return json({ records, userId: user.id });
  }
  return json({ error: "기록이 너무 많아 목록을 읽지 못했습니다." }, 413);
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
        {
          error:
            "로그인 계정이 변경되었습니다. 원래 계정으로 로그인하거나 연결을 다시 확인하세요.",
        },
        409,
      );
    if (body.mode === "deleteAll") {
      if (typeof body.snapshot !== "string" || !/^[a-f0-9]{64}$/.test(body.snapshot))
        return json({ error: "삭제할 기록의 버전을 확인해주세요." }, 400);
      const { data, error } = await supabase.rpc("delete_all_applications", {
        p_snapshot: body.snapshot,
      });
      if (error?.code === "40001")
        return json({ error: "기록이 변경되었습니다. DB 새로고침 후 다시 시도하세요." }, 409);
      if (error) return json({ error: "전체 기록을 삭제하지 못했습니다." }, 500);
      return json({ result: { removed: data }, userId: user.id });
    }
    const records = parseBatch(body);
    if (
      body.batchId !== undefined &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        body.batchId,
      )
    )
      return json({ error: "잘못된 배치 ID입니다." }, 400);
    const { data, error } = await supabase.rpc("apply_application_changes", {
      p_mode: body.mode,
      p_rows: records,
      p_preserve_status: body.preserveStatus === true,
      p_extension: body.fromExtension === true,
      p_batch_id: body.batchId || null,
    });
    if (error) {
      if (["40001", "23505"].includes(error.code))
        return json(
          {
            error:
              "다른 곳에서 기록이 변경되었거나 중복됩니다. DB 새로고침 후 다시 시도하세요.",
          },
          409,
        );
      return json({ error: "DB에 저장하지 못했습니다. 다시 시도하세요." }, 500);
    }
    return json({ result: data, userId: user.id });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "잘못된 요청입니다." },
      400,
    );
  }
}
