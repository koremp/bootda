import type { DiscoveryResult } from "./jobplanet.mjs";

// The extension performs requests inside Jobplanet's own browser session.
function extensionRequest(input: {
  action?: "ping" | "progress";
  progress?: {
    total: number;
    completed: number;
    current: number;
    label: string;
  };
  postings?: { title: string; url: string }[];
  company?: string;
  url?: string;
}): Promise<DiscoveryResult> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const readyTimer = setTimeout(
      () =>
        finish(
          undefined,
          "붙다 확장을 확인할 수 없습니다. 확장을 설치·활성화하고 사이트를 새로고침해주세요.",
        ),
      3000,
    );
    const timer = setTimeout(
      () =>
        finish(
          undefined,
          "회사 선택 시간이 만료되었습니다. 사이트에서 평점 검색을 다시 눌러주세요.",
        ),
      20 * 60 * 1000,
    );
    function finish(result?: DiscoveryResult, error?: string) {
      clearTimeout(timer);
      clearTimeout(readyTimer);
      document.removeEventListener("boot-jobplanet-response", receive);
      if (error) reject(new Error(error));
      else resolve(result!);
    }
    function receive(event: Event) {
      let data;
      try {
        data = JSON.parse((event as CustomEvent<string>).detail);
      } catch {
        return;
      }
      if (data?.id !== id) return;
      if (data.ready) {
        clearTimeout(readyTimer);
        return;
      }
      if (!data.result && !data.error)
        return finish(undefined, "확장의 검색 응답이 올바르지 않습니다.");
      finish(data.result, data.error);
    }
    document.addEventListener("boot-jobplanet-response", receive);
    document.dispatchEvent(
      new CustomEvent("boot-jobplanet-request", {
        detail: JSON.stringify({ id, input }),
      }),
    );
  });
}

export async function lookupJobplanet(input: {
  postings?: { title: string; url: string }[];
  company?: string;
  url?: string;
  progress?: {
    total: number;
    completed: number;
    current: number;
    label: string;
  };
}): Promise<DiscoveryResult> {
  await extensionRequest({ action: "ping" });
  return extensionRequest(input);
}

export function publishJobplanetProgress(progress: {
  total: number;
  completed: number;
  current: number;
  label: string;
}) {
  void extensionRequest({ action: "progress", progress }).catch(() => {});
}
