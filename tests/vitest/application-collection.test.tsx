import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  ApplicationCollection,
  collectionRequest,
} from "@/components/application-collection";

const bridgeListeners: {
  name: string;
  listener: EventListener;
  options?: boolean;
}[] = [];
afterEach(() => {
  for (const { name, listener, options } of bridgeListeners.splice(0))
    document.removeEventListener(name, listener, options);
  vi.useRealTimers();
});

function bridge(sendMessage: (message: any) => Promise<unknown>) {
  runInNewContext(readFileSync("extension/jobplanet-webapp.js", "utf8"), {
    document: {
      addEventListener(
        name: string,
        listener: EventListener,
        options?: boolean,
      ) {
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

it.each(["중복 건너뛰고 계속", "수집 중지"])(
  "waits at an overlap and handles %s",
  async (choice) => {
    let status = "awaitingOverlapDecision";
    const stopReason = "기존 지원이력과 겹쳐 수집을 중지했습니다.";
    bridge(async (message) => {
      if (message.type === "applicationCollectionPing")
        return { ok: true, autoUpload: true, incremental: true };
      if (message.type === "startApplicationCollection") return { ok: true };
      if (message.type === "continueApplicationCollection") status = "done";
      if (message.type === "stopApplicationCollection") status = "stopped";
      return {
        ok: true,
        status,
        count: status === "done" ? 2 : 0,
        uploaded: status === "done",
        overlapCount: status === "done" ? 4 : 1,
        stopReason: status === "stopped" ? stopReason : undefined,
      };
    });
    const onUploaded = vi.fn();
    render(
      <ApplicationCollection
        userId="account"
        disabled={false}
        onUploaded={onUploaded}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "원티드 수집·업로드하기" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("1건");
    expect(onUploaded).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: choice }));
    await waitFor(
      () =>
        expect(screen.getByRole("status")).toHaveTextContent(
          choice === "수집 중지" ? stopReason : "기존 이력 4건",
        ),
      { timeout: 3000 },
    );
    expect(onUploaded).toHaveBeenCalledTimes(choice === "수집 중지" ? 0 : 1);
  },
);

it("automatically uploads all platforms and refreshes the ledger after each success", async () => {
  const starts: string[] = [];
  bridge(async (message) => {
    if (message.type === "applicationCollectionPing")
      return { ok: true, autoUpload: true, incremental: true };
    if (message.type === "startApplicationCollection") {
      starts.push(message.platform);
      expect(message.autoUpload).toBe(true);
      return { ok: true };
    }
    return { ok: true, status: "done", uploaded: true, count: 2 };
  });
  const onUploaded = vi.fn();
  render(
    <ApplicationCollection
      userId="account"
      disabled={false}
      onUploaded={onUploaded}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "전체 플랫폼 수집·업로드하기" }),
  );
  await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(3));
  expect(starts).toEqual(["wanted", "jobkorea", "saramin"]);
  expect(screen.getByRole("status")).toHaveTextContent("6건 자동 업로드 완료");
  expect(
    screen.getByLabelText("플랫폼별 수집 및 업로드 진행 상황"),
  ).toHaveTextContent("업로드 완료");
});

it("shows uploading in the page and only reports success after server acknowledgement", async () => {
  let statusCalls = 0;
  bridge(async (message) => {
    if (message.type === "applicationCollectionPing")
      return { ok: true, autoUpload: true, incremental: true };
    if (message.type === "startApplicationCollection") return { ok: true };
    return ++statusCalls === 1
      ? { ok: true, status: "uploading", count: 4 }
      : { ok: true, status: "done", uploaded: true, count: 4 };
  });
  const onUploaded = vi.fn();
  render(
    <ApplicationCollection
      userId="account"
      disabled={false}
      onUploaded={onUploaded}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "원티드 수집·업로드하기" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("4건 자동 업로드 중"),
  );
  expect(onUploaded).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "잡코리아 수집·업로드하기" }),
  ).toBeDisabled();
  await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1), {
    timeout: 3000,
  });
});

it("continues after a platform upload fails and leaves the failure visible", async () => {
  let platform = "";
  bridge(async (message) => {
    if (message.type === "applicationCollectionPing")
      return { ok: true, autoUpload: true, incremental: true };
    if (message.type === "startApplicationCollection") {
      platform = message.platform;
      return { ok: true };
    }
    return platform === "jobkorea"
      ? { status: "error", error: "자동 업로드 실패" }
      : { status: "done", uploaded: true, count: 1 };
  });
  const onUploaded = vi.fn();
  render(
    <ApplicationCollection
      userId="account"
      disabled={false}
      onUploaded={onUploaded}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "전체 플랫폼 수집·업로드하기" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "잡코리아: 자동 업로드 실패",
    ),
  );
  expect(onUploaded).toHaveBeenCalledTimes(2);
});

it("requires the updated extension before opening any collection tabs", async () => {
  const send = vi.fn(async () => ({ ok: true, autoUpload: false }));
  bridge(send);
  render(
    <ApplicationCollection
      userId="account"
      disabled={false}
      onUploaded={vi.fn()}
    />,
  );
  const collect = screen.getByRole("button", {
    name: "전체 플랫폼 수집·업로드하기",
  });
  fireEvent.click(collect);
  const dialog = await screen.findByRole("alertdialog", {
    name: "붙다 확장 프로그램이 필요합니다",
  });
  expect(dialog).toHaveTextContent("1.11.10");
  expect(screen.getByRole("link", { name: "Chrome 웹 스토어에서 설치하기" }))
    .toHaveAttribute("href", expect.stringContaining("chromewebstore.google.com"));
  fireEvent.click(screen.getByRole("button", { name: "닫기" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await waitFor(() => expect(collect).toHaveFocus());
  expect(send).toHaveBeenCalledTimes(1);
});

it("keeps automatic collection working with extensions without overlap detection", async () => {
  const send = vi.fn(async (message) => {
    if (message.type === "applicationCollectionPing")
      return { ok: true, autoUpload: true };
    if (message.type === "startApplicationCollection") return { ok: true };
    return { ok: true, status: "done", uploaded: true, count: 2 };
  });
  bridge(send);
  const onUploaded = vi.fn();
  render(<ApplicationCollection userId="account" disabled={false} onUploaded={onUploaded} />);
  fireEvent.click(screen.getByRole("button", { name: "원티드 수집·업로드하기" }));
  await waitFor(() => expect(onUploaded).toHaveBeenCalledOnce());
  expect(send.mock.calls.find(([message]) => message.type === "startApplicationCollection")?.[0])
    .not.toHaveProperty("incremental");
});

it("does not start the next platform when stopped during startup", async () => {
  let acknowledge: (value: unknown) => void = () => {};
  const send = vi.fn(async (message) => {
    if (message.type === "applicationCollectionPing")
      return { ok: true, autoUpload: true, incremental: true };
    if (message.type === "startApplicationCollection")
      return new Promise((resolve) => {
        acknowledge = resolve;
      });
    return { ok: true, status: "stopped" };
  });
  bridge(send);
  const onUploaded = vi.fn();
  render(
    <ApplicationCollection
      userId="account"
      disabled={false}
      onUploaded={onUploaded}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "전체 플랫폼 수집·업로드하기" }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "수집 중지" }));
  acknowledge({ ok: true });
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("수집을 중지했습니다"),
  );
  expect(
    send.mock.calls.filter(
      ([message]) => message.type === "startApplicationCollection",
    ),
  ).toHaveLength(1);
  expect(onUploaded).not.toHaveBeenCalled();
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

it("shows deduplicated companies, exact page progress and a stale progress warning", async () => {
  let polls = 0;
  bridge(async (message) => {
    if (message.type === "applicationCollectionPing")
      return { ok: true, autoUpload: true, incremental: true };
    if (message.type === "startApplicationCollection") return { ok: true };
    return ++polls === 1
      ? {
          status: "running",
          companyNames: ["같은회사", "같은회사"],
          count: 3,
          pages: 1,
          detailProgress: { index: 1, total: 4 },
          updatedAt: Date.now() - 31000,
        }
      : {
          status: "done",
          uploaded: true,
          companyNames: ["같은회사"],
          count: 4,
        };
  });
  const onUploaded = vi.fn();
  render(
    <ApplicationCollection
      userId="account"
      disabled={false}
      onUploaded={onUploaded}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "원티드 수집·업로드하기" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("progressbar", { name: "현재 페이지 공고 확인률" }),
    ).toHaveAttribute("value", "25"),
  );
  expect(screen.getByText("1곳")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "30초 이상 진행이 갱신되지 않았습니다",
  );
  expect(screen.getByText(/확장 마지막 응답/)).toBeInTheDocument();
  await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1), {
    timeout: 3000,
  });
  expect(
    screen.getByRole("progressbar", { name: "전체 플랫폼 완료율" }),
  ).toHaveAttribute("value", "100");
});

it("shows the Wanted planned total and collection progress separately from page progress", async () => {
  let polls = 0;
  bridge(async (message) => {
    if (message.type === "applicationCollectionPing")
      return { ok: true, autoUpload: true, incremental: true };
    if (message.type === "startApplicationCollection") return { ok: true };
    return ++polls === 1
      ? {
          status: "running",
          plannedTotal: 88,
          processed: 22,
          count: 20,
          companyNames: ["회사"],
        }
      : {
          status: "done",
          uploaded: true,
          plannedTotal: 88,
          processed: 88,
          count: 88,
        };
  });
  const onUploaded = vi.fn();
  render(
    <ApplicationCollection
      userId="account"
      disabled={false}
      onUploaded={onUploaded}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "원티드 수집·업로드하기" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("progressbar", { name: "전체 지원이력 수집 진행률" }),
    ).toHaveAttribute("max", "88"),
  );
  expect(
    screen.getByText("원티드 수집 예정 88건 · 처리 22건"),
  ).toBeInTheDocument();
  expect(screen.getByText("25%")).toBeInTheDocument();
  await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1), {
    timeout: 3000,
  });
});
