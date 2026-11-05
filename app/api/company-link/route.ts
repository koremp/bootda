import { createClient } from "@/lib/supabase/server";
import {
  readBody,
  packRecord,
  validWriteOrigin,
} from "@/lib/application-input.mjs";
import { companyKey } from "@/lib/career.mjs";
import { companyUrl } from "@/lib/jobplanet.mjs";
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(request: Request) {
  if (!validWriteOrigin(request))
    return json({ error: "허용되지 않은 요청입니다." }, 403);
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return json({ error: "웹앱에 로그인하세요." }, 401);
  try {
    const body = await readBody(request);
    if (body.expectedUserId !== user.id)
      return json(
        {
          error:
            "로그인 계정이 변경되었습니다. 원래 계정으로 로그인한 뒤 다시 연결해주세요.",
        },
        409,
      );
    if (
      typeof body.company !== "string" ||
      !companyKey(body.company) ||
      body.company.length > 100 ||
      typeof body.url !== "string"
    )
      return json({ error: "회사명과 기업 페이지 주소를 확인해주세요." }, 400);
    const canonicalUrl = (value: string) => {
      const valid = companyUrl(value);
      return (
        "https://www.jobplanet.co.kr/companies/" +
        new URL(valid).pathname.match(/\/companies\/(\d+)/)![1]
      );
    };
    const url = canonicalUrl(body.url),
      target = companyKey(body.company),
      actions = [];
    let complete = false,
      matched = 0;
    for (let offset = 0; offset < 100000; offset += 1000) {
      const { data, error } = await supabase
        .from("applications")
        .select("record_key,data,revision")
        .eq("user_id", user.id)
        .order("record_key")
        .range(offset, offset + 999);
      if (error)
        return json({ error: "지원 기록을 확인하지 못했습니다." }, 500);
      for (const row of data) {
        if (companyKey(row.data.company) !== target) continue;
        matched++;
        const previous = row.data.jobplanet;
        let sameCompany = false;
        try {
          sameCompany = !!previous?.url && canonicalUrl(previous.url) === url;
        } catch {}
        const hasRating = body.rating !== undefined;
        const hasReviewCount = body.reviewCount !== undefined;
        if (!hasRating && !hasReviewCount && previous?.url === url && ["ok", "linked"].includes(previous.state) && (previous.logoUrl || !body.logoUrl))
          continue;
        const info = {
          ...row.data.jobplanet,
          logoUrl: sameCompany ? (previous?.logoUrl || body.logoUrl) : body.logoUrl,
          url,
          state: sameCompany && previous?.state === "ok" ? "ok" : "linked",
          ...(!sameCompany
            ? {
                rating: undefined,
                reviewCount: undefined,
                checkedAt: undefined,
              }
            : {}),
          ...(hasRating ? { rating: body.rating, state: "ok" } : {}),
          ...(hasReviewCount ? { reviewCount: body.reviewCount } : {}),
          ...(hasRating || hasReviewCount
            ? { checkedAt: new Date().toISOString() }
            : {}),
        };
        actions.push({
          op: "put",
          ...packRecord({ ...row.data, history: undefined, jobplanet: info }),
          previousKey: row.record_key,
          revision: row.revision,
        });
      }
      if (data.length < 1000) {
        complete = true;
        break;
      }
    }
    if (!complete || actions.length > 5000)
      return json(
        { error: "지원 기록이 너무 많아 한 번에 연결할 수 없습니다." },
        413,
      );
    if (!matched)
      return json(
        {
          error:
            "연결 대상 회사의 지원 기록이 없습니다. 회사명이 바뀌었는지 확인해주세요.",
        },
        404,
      );
    if (actions.length) {
      const { error } = await supabase.rpc("apply_application_changes", {
        p_mode: "mutate",
        p_rows: actions,
      });
      if (error)
        return json(
          {
            error:
              "기록이 변경되었거나 저장에 실패했습니다. 웹앱을 새로고침하고 다시 연결해주세요.",
          },
          409,
        );
    }
    return json({ ok: true, matchedRows: matched, userId: user.id, url });
  } catch (error) {
    return json(
      {
        error: error instanceof Error ? error.message : "기업 페이지 연결 실패",
      },
      400,
    );
  }
}
