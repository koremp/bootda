const pendingJobplanetRequests = new Set();
document.addEventListener("boot-applications-request", async (event) => {
  let request;
  try { request = JSON.parse(event.detail); } catch { return; }
  if (typeof request?.id !== "string" || !["startApplicationCollection", "applicationCollectionStatus", "stopApplicationCollection"].includes(request.input?.type)) return;
  let response;
  try { response = await chrome.runtime.sendMessage(request.input); }
  catch (error) { response = { error: error.message || String(error) }; }
  document.dispatchEvent(new CustomEvent("boot-applications-response", {
    detail: JSON.stringify({ id: request.id, response: response || { error: "확장을 업데이트하고 새로고침해주세요." } }),
  }));
});
chrome.runtime.onMessage?.addListener((message, sender, respond) => {
  if (
    sender.id !== chrome.runtime.id ||
    message.type !== "jobplanetSelectionResult"
  )
    return;
  if (!pendingJobplanetRequests.has(message.id)) {
    respond({ received: false });
    return;
  }
  pendingJobplanetRequests.delete(message.id);
  document.dispatchEvent(
    new CustomEvent("boot-jobplanet-response", {
      detail: JSON.stringify({
        id: message.id,
        result: message.result,
        error: message.error,
      }),
    }),
  );
  respond({ received: true });
});
// The web app supplies a company label, never an account id or a credential.
document.addEventListener("boot-jobplanet-request", async (event) => {
  let request;
  try {
    request = JSON.parse(event.detail);
  } catch {
    return;
  }
  if (typeof request?.id !== "string" || !request.input) return;
  const { id, input } = request;
  pendingJobplanetRequests.add(id);
  const reply = (data) =>
    document.dispatchEvent(
      new CustomEvent("boot-jobplanet-response", {
        detail: JSON.stringify({ id, ...data }),
      }),
    );
  if (input.action !== "ping") reply({ ready: true });
  try {
    const response = await chrome.runtime.sendMessage(
      input.action === "ping"
        ? { type: "jobplanetBridgePing" }
        : { type: "lookupJobplanet", input, requestId: id },
    );
    if (response?.pending) return;
    pendingJobplanetRequests.delete(id);
    reply(
      input.action === "ping" && response?.ok
        ? { result: { state: "ready", version: response.version } }
        : response || {
            error: "붙다 확장의 백그라운드가 응답하지 않습니다.",
          },
    );
  } catch (error) {
    pendingJobplanetRequests.delete(id);
    reply({ error: error.message || String(error) });
  }
});
document.addEventListener(
  "click",
  async (event) => {
    const link =
      event.target instanceof Element
        ? event.target.closest(
            "a[data-boot-da-company],a[data-boot-da-good-job-company],a[data-job-ledger-company]",
          )
        : null;
    if (!link || event.button !== 0 || !event.isTrusted) return;
    const company =
      link.getAttribute("data-boot-da-company") ||
      link.getAttribute("data-boot-da-good-job-company") ||
      link.getAttribute("data-job-ledger-company");
    if (!company) return;
    event.preventDefault();
    try {
      const response = await chrome.runtime.sendMessage({
        type: "startJobplanetLink",
        company,
      });
      if (response?.error) throw Error(response.error);
      if (!response?.ok) throw Error("확장을 새로고침해주세요.");
    } catch (error) {
      let notice = document.getElementById("boot-da-link-notice");
      if (!notice) {
        notice = document.createElement("div");
        notice.id = "boot-da-link-notice";
        notice.setAttribute("role", "alert");
        Object.assign(notice.style, {
          position: "fixed",
          bottom: "24px",
          right: "24px",
          zIndex: "2147483647",
          maxWidth: "360px",
          background: "#fff",
          border: "1px solid #dce4e2",
          borderRadius: "12px",
          padding: "20px",
          boxShadow: "0 8px 30px #0002",
          fontSize: "14px",
          color: "#203424",
        });
        document.body.append(notice);
      }
      notice.textContent = error.message || String(error);
      setTimeout(() => notice.remove(), 8000);
    }
  },
  true,
);
