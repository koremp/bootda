import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  ApplicationCollection,
  collectionRequest,
} from "@/components/application-collection";

const bridgeListeners: { name: string; listener: EventListener; options?: boolean }[] = [];
afterEach(() => {
  for (const { name, listener, options } of bridgeListeners.splice(0)) document.removeEventListener(name, listener, options);
  vi.useRealTimers();
});

function bridge(sendMessage: (message: any) => Promise<unknown>) {
  runInNewContext(readFileSync("extension/jobplanet-webapp.js", "utf8"), {
    document: {
      addEventListener(name: string, listener: EventListener, options?: boolean) {
        bridgeListeners.push({ name, listener, options });
        document.addEventListener(name, listener, options);
      },
      dispatchEvent: document.dispatchEvent.bind(document),
    },
    Element,
    CustomEvent,
    chrome: {
      runtime: { id: "test", sendMessage, onMessage: { addListener() {} } },
    },
  });
}

it("starts the selected platform through the extension and returns collected records for review", async () => {
  const records = [
    { source: "wanted", applicationId: "a", company: "회사", position: "개발" },
  ];
  const sendMessage = vi.fn(async (message) =>
    message.type === "startApplicationCollection"
      ? { ok: true }
      : { ok: true, status: "done", records },
  );
  bridge(sendMessage);
  const onCollected = vi.fn();
  render(
    <ApplicationCollection
      userId="account"
      disabled={false}
      onCollected={onCollected}
    />,
  );
  expect(
    screen.getAllByRole("button", { name: /지원이력 수집하기/ }),
  ).toHaveLength(3);
  fireEvent.click(
    screen.getByRole("button", { name: "원티드 지원이력 수집하기" }),
  );
  await waitFor(() => expect(onCollected).toHaveBeenCalledWith(records));
  const start = sendMessage.mock.calls[0][0];
  expect(start).toMatchObject({
    type: "startApplicationCollection",
    platform: "wanted",
    userId: "account",
  });
  expect(sendMessage.mock.calls[1][0]).toMatchObject({
    type: "applicationCollectionStatus",
    requestId: start.requestId,
  });
  expect(screen.getByRole("status")).toHaveTextContent(
    "확인 후 선택 기록을 저장",
  );
});

it("reports a missing extension and ignores an unrelated response", async () => {
  vi.useFakeTimers();
  const pending = collectionRequest(
    { type: "applicationCollectionStatus" },
    new AbortController().signal,
  );
  const assertion = expect(pending).rejects.toThrow("확장 응답이 없습니다");
  document.dispatchEvent(
    new CustomEvent("boot-applications-response", {
      detail: JSON.stringify({ id: "other", response: { ok: true } }),
    }),
  );
  await vi.advanceTimersByTimeAsync(15000);
  await assertion;
});

it("cleans up a pending request on account change or unmount", async () => {
  const controller = new AbortController();
  const pending = collectionRequest(
    { type: "applicationCollectionStatus" },
    controller.signal,
  );
  controller.abort();
  await expect(pending).rejects.toThrow("취소");
});
