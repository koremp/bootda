import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { JSDOM } from "jsdom";
import { afterEach, expect, it, vi } from "vitest";
import { lookupJobplanet } from "@/lib/jobplanet-browser";
afterEach(() => vi.unstubAllGlobals());
function bridge(sendMessage?: (message: any) => Promise<unknown>) {
  const dom = new JSDOM("", { url: "http://localhost:3000" });
  vi.stubGlobal("document", dom.window.document);
  vi.stubGlobal("CustomEvent", dom.window.CustomEvent);
  let receiver: any;
  const runtime = {
    id: "test" as string | undefined,
    sendMessage,
    onMessage: { addListener: (fn: any) => (receiver = fn) },
  };
  const context = createContext({
      document: dom.window.document,
      window: dom.window,
      CustomEvent: dom.window.CustomEvent,
      chrome: {
        runtime,
      },
    });
  const inject = () => runInContext(readFileSync("extension/jobplanet-webapp.js", "utf8"), context);
  if (sendMessage) inject();
  return Object.assign((message: any) => receiver(message, { id: "test" }, () => {}), {
    inject,
    invalidate: () => { runtime.id = undefined; },
  });
}
it("checks the extension before starting a search and waits for user selection", async () => {
  let request: any;
  const sendMessage = vi.fn(async (message: any) => {
    if (message.type === "jobplanetBridgePing")
      return { ok: true, version: "1.11.3" };
    request = message;
    return { ok: true, pending: true };
  });
  const deliver = bridge(sendMessage);
  const result = lookupJobplanet({ company: "샘플" });
  await vi.waitFor(() => expect(request).toBeDefined());
  expect(sendMessage.mock.calls.map(([m]) => m.type)).toEqual([
    "jobplanetBridgePing",
    "lookupJobplanet",
  ]);
  deliver({
    type: "jobplanetSelectionResult",
    id: request.requestId,
    result: { state: "ok", matched: true, rating: 4.2 },
  });
  expect(await result).toMatchObject({ state: "ok", rating: 4.2 });
});
it("returns the user's no-company selection without manufacturing a rating", async () => {
  let request: any;
  const deliver = bridge(async (message: any) => {
    if (message.type === "jobplanetBridgePing") return { ok: true };
    request = message;
    return { pending: true };
  });
  const result = lookupJobplanet({ company: "없는회사" });
  await vi.waitFor(() => expect(request).toBeDefined());
  deliver({
    type: "jobplanetSelectionResult",
    id: request.requestId,
    result: { state: "missing" },
  });
  expect(await result).toEqual({ state: "missing" });
});
it("reports a background failure without calling it missing", async () => {
  bridge(async () => {
    throw Error("확장 연결 실패");
  });
  await expect(lookupJobplanet({ company: "샘플" })).rejects.toThrow(
    "확장 연결 실패",
  );
});
it("identifies an absent content script promptly", async () => {
  vi.useFakeTimers();
  bridge();
  const result = expect(lookupJobplanet({ company: "샘플" })).rejects.toThrow(
    "확장을 확인할 수 없습니다",
  );
  await vi.advanceTimersByTimeAsync(3000);
  await result;
  vi.useRealTimers();
});

it("explains how to recover when an older bridge reports an invalidated context", async () => {
  bridge(async () => { throw Error("Extension context invalidated."); });
  await expect(lookupJobplanet({ company: "샘플" })).rejects.toThrow("붙다 페이지를 새로고침");
});

it("does not duplicate requests when the recovery script is injected twice", async () => {
  const send = vi.fn(async (message: any) => message.type === "jobplanetBridgePing"
    ? { ok: true } : { result: { state: "missing" } });
  const connection = bridge(send);
  connection.inject();
  await expect(lookupJobplanet({ company: "샘플" })).resolves.toEqual({ state: "missing" });
  expect(send).toHaveBeenCalledTimes(2);
});

it("ignores disconnected listeners while a replacement bridge handles the same page", async () => {
  const oldSend = vi.fn();
  const old = bridge(oldSend);
  old.invalidate();
  const send = vi.fn(async (message: any) => message.type === "jobplanetBridgePing"
    ? { ok: true } : { result: { state: "missing" } });
  // A new extension context shares the page's DOM with the invalidated one.
  runInContext(readFileSync("extension/jobplanet-webapp.js", "utf8"), createContext({
    document, CustomEvent,
    chrome: { runtime: { id: "test", sendMessage: send, onMessage: { addListener() {} } } },
  }));
  await expect(lookupJobplanet({ company: "샘플" })).resolves.toEqual({ state: "missing" });
  expect(oldSend).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledTimes(2);
});
