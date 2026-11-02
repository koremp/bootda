import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCloudLedger } from "@/app/use-cloud-ledger";

const row = {
  source: "manual",
  applicationId: "1",
  company: "회사",
  position: "개발",
  status: "지원완료",
  appliedAt: "",
  url: "",
  notes: "메모",
  dbKey: "a".repeat(64),
  revision: 1,
};
const changed = { ...row, status: "면접예정" };
const records = (data = [row]) =>
  Response.json({ userId: "user", records: data });
function deferred() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

it("queues consecutive moves and keeps later cards optimistic while refreshing", async () => {
  const other = {
    ...row,
    applicationId: "2",
    company: "다른회사",
    dbKey: "b".repeat(64),
  };
  const first = deferred(),
    second = deferred();
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(records([row, other]))
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(records([{ ...changed, revision: 2 }, other]))
    .mockReturnValueOnce(second.promise)
    .mockResolvedValueOnce(
      records([
        { ...changed, revision: 2 },
        { ...other, status: "합격", revision: 2 },
      ]),
    );
  const { result } = renderHook(() => useCloudLedger("user"));
  await waitFor(() => expect(result.current.ready).toBe(true));
  act(() => {
    void result.current.changeStatus(
      JSON.stringify(["manual", "1"]),
      "면접예정",
    );
    void result.current.changeStatus(JSON.stringify(["manual", "2"]), "합격");
  });
  expect(result.current.rows.map((r) => r.status)).toEqual([
    "면접예정",
    "합격",
  ]);
  expect(fetch).toHaveBeenCalledTimes(2);
  await act(async () => {
    first.resolve(Response.json({ userId: "user" }));
  });
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(4));
  expect(result.current.rows[1].status).toBe("합격");
  expect(result.current.saving).toBe(true);
  await act(async () => {
    second.resolve(Response.json({ userId: "user" }));
  });
  await waitFor(() => expect(result.current.saving).toBe(false));
  expect(result.current.rows.every((r) => r.revision === 2)).toBe(true);
});

it("uses the latest revision for repeated moves of the same card and rolls back only a failed move", async () => {
  const first = deferred(),
    second = deferred();
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(records())
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(records([{ ...changed, revision: 2 }]))
    .mockReturnValueOnce(second.promise)
    .mockResolvedValueOnce(records([{ ...changed, revision: 2 }]));
  const { result } = renderHook(() => useCloudLedger("user"));
  await waitFor(() => expect(result.current.ready).toBe(true));
  act(() => {
    void result.current.changeStatus(
      JSON.stringify(["manual", "1"]),
      "면접예정",
    );
    void result.current.changeStatus(JSON.stringify(["manual", "1"]), "합격");
  });
  expect(result.current.rows[0].status).toBe("합격");
  await act(async () => {
    first.resolve(Response.json({ userId: "user" }));
  });
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(4));
  const request = JSON.parse(fetch.mock.calls[3][1]!.body as string);
  expect(request.records[0].revision).toBe(2);
  expect(result.current.rows[0].status).toBe("합격");
  await act(async () => {
    second.resolve(Response.json({ error: "충돌" }, { status: 409 }));
  });
  await waitFor(() => expect(result.current.saving).toBe(false));
  expect(result.current.rows[0].status).toBe("면접예정");
  expect(result.current.error).toContain("충돌");
  expect(result.current.error).toContain("회사");
});

it("moves a card before the POST finishes and refreshes its revision after saving", async () => {
  const post = deferred();
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(records())
    .mockReturnValueOnce(post.promise)
    .mockResolvedValueOnce(records([{ ...changed, revision: 2 }]));
  const { result } = renderHook(() => useCloudLedger("user"));
  await waitFor(() => expect(result.current.ready).toBe(true));
  let saving!: Promise<boolean>;
  act(() => {
    saving = result.current.save([changed]);
  });
  expect(result.current.rows[0].status).toBe("면접예정");
  expect(result.current.saving).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
  await act(async () => {
    post.resolve(Response.json({ userId: "user" }));
    await saving;
  });
  expect(result.current.rows[0].revision).toBe(2);
  expect(result.current.saving).toBe(false);
});

it("restores the card and reports a failed write", async () => {
  const post = deferred();
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(records())
    .mockReturnValueOnce(post.promise);
  const { result } = renderHook(() => useCloudLedger("user"));
  await waitFor(() => expect(result.current.ready).toBe(true));
  let saving!: Promise<boolean>;
  act(() => {
    saving = result.current.save([changed]);
  });
  await act(async () => {
    post.resolve(Response.json({ error: "충돌" }, { status: 409 }));
    expect(await saving).toBe(false);
  });
  expect(result.current.rows).toEqual([row]);
  expect(result.current.error).toBe("충돌");
});

it("ignores an older read that completes during a write", async () => {
  const stale = deferred(),
    post = deferred();
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(records())
    .mockReturnValueOnce(stale.promise)
    .mockReturnValueOnce(post.promise)
    .mockResolvedValueOnce(records([{ ...changed, revision: 2 }]));
  const { result } = renderHook(() => useCloudLedger("user"));
  await waitFor(() => expect(result.current.ready).toBe(true));
  let reading: unknown, saving!: Promise<boolean>;
  act(() => {
    reading = result.current.refresh();
  });
  act(() => {
    saving = result.current.save([changed]);
  });
  await act(async () => {
    stale.resolve(records());
    await reading;
  });
  expect(result.current.rows[0].status).toBe("면접예정");
  await act(async () => {
    post.resolve(Response.json({ userId: "user" }));
    await saving;
  });
});

it("keeps a committed edit when the subsequent refresh fails", async () => {
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(records())
    .mockResolvedValueOnce(Response.json({ userId: "user" }))
    .mockRejectedValueOnce(new Error("offline"));
  const { result } = renderHook(() => useCloudLedger("user"));
  await waitFor(() => expect(result.current.ready).toBe(true));
  await act(async () => {
    expect(await result.current.save([changed])).toBe(true);
  });
  expect(result.current.rows[0].status).toBe("면접예정");
  expect(result.current.error).toContain("저장되었습니다");
});
