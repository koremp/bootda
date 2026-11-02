import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
import React, { act } from "react";
const dom = new JSDOM(
  '<!doctype html><html><body><div id="root"></div></body></html>',
  { url: "http://localhost/kanban" },
);
for (const name of [
  "window",
  "document",
  "HTMLElement",
  "HTMLInputElement",
  "HTMLSelectElement",
  "HTMLDialogElement",
  "Event",
  "MouseEvent",
  "Node",
  "MutationObserver",
])
  Object.defineProperty(globalThis, name, {
    value: (dom.window as any)[name],
    configurable: true,
  });
Object.defineProperty(globalThis, "self", {
  value: dom.window,
  configurable: true,
});
Object.defineProperty(globalThis, "navigator", {
  value: dom.window.navigator,
  configurable: true,
});
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(dom.window.HTMLDialogElement.prototype as any).showModal = function () {
  this.open = true;
};
(globalThis as any).confirm = () => true;
const { createRoot } = await import("react-dom/client");
const { default: Ledger } = await import("../app/ledger");
let records: any[] = [
  {
    source: "manual",
    applicationId: "one",
    company: "테스트회사",
    position: "개발자",
    appliedAt: "2026-11-02",
    status: "지원완료",
    url: "",
    notes: "",
    history: [],
    dbKey: "a".repeat(64),
    revision: 1,
  },
  {
    source: "manual",
    applicationId: "two",
    company: "테스트회사",
    position: "디자이너",
    appliedAt: "2026-11-01",
    status: "서류통과",
    url: "",
    notes: "",
    history: [],
    dbKey: "b".repeat(64),
    revision: 1,
  },
];
let writes: any[] = [],
  fail = false;
globalThis.fetch = (async (_url: any, options: any = {}) => {
  if (!options.method)
    return Response.json({
      records: structuredClone(records),
      userId: "test-user",
    });
  const body = JSON.parse(options.body);
  writes.push(body);
  if (fail)
    return Response.json({ error: "저장 실패 테스트" }, { status: 500 });
  for (const item of body.records) {
    if (item.op === "delete")
      records = records.filter((r) => r.dbKey !== item.key);
    else {
      const old = records.find((r) => r.dbKey === item.previousKey);
      if (old) Object.assign(old, item.data, { revision: old.revision + 1 });
    }
  }
  return Response.json({ result: {}, userId: "test-user" });
}) as any;
const root = createRoot(document.getElementById("root")!);
await act(async () => {
  root.render(<Ledger userId="test-user" board />);
});
assert.ok(document.body.textContent?.includes("한눈에 보는 지원 여정"));
const select = document.querySelector(
  'select[aria-label="테스트회사 지원 상태"]',
) as HTMLSelectElement;
await act(async () => {
  select.value = "면접예정";
  select.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
});
assert.equal(records[0].status, "면접예정");
assert.equal(writes[0].records[0].revision, 1);
assert.equal(writes[0].expectedUserId, "test-user");
fail = true;
const retrySelect = document.querySelector(
  'select[aria-label="테스트회사 지원 상태"]',
) as HTMLSelectElement;
await act(async () => {
  retrySelect.value = "합격";
  retrySelect.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
});
assert.equal(records[0].status, "면접예정");
assert.ok(
  document.querySelector('[role="alert"]')?.textContent?.includes("저장 실패"),
);
fail = false;
const article = [...document.querySelectorAll("article")].find((el) =>
  el.textContent?.includes("개발자"),
)!;
let dragged = "";
const transfer = {
  setData: (_kind: string, value: string) => {
    dragged = value;
  },
  getData: () => dragged,
};
const dragEvent = new dom.window.Event("dragstart", { bubbles: true });
Object.defineProperty(dragEvent, "dataTransfer", { value: transfer });
await act(async () => {
  article.dispatchEvent(dragEvent);
});
const target = [...document.querySelectorAll("h2")].find((el) =>
  el.textContent?.startsWith("합격"),
)?.parentElement;
assert.ok(target);
const dropEvent = new dom.window.Event("drop", {
  bubbles: true,
  cancelable: true,
});
Object.defineProperty(dropEvent, "dataTransfer", { value: transfer });
await act(async () => {
  target.dispatchEvent(dropEvent);
});
assert.equal(records.find((r) => r.applicationId === "one").status, "합격");
const deleteButton = document.querySelector(
  'button[aria-label="테스트회사 삭제"]',
) as HTMLButtonElement;
await act(async () => {
  deleteButton.click();
});
assert.equal(records.length,2,'opening delete confirmation must not delete');
const localDialog=document.querySelector('dialog[aria-labelledby="delete-records-title"]');assert.ok(localDialog);
await act(async()=>{(document.querySelector('dialog button:last-child') as HTMLButtonElement).click();});
assert.equal(records.length, 1);
assert.ok(writes.at(-1).records.some((r: any) => r.op === "delete"));
await act(async () => {
  root.unmount();
});
console.log(
  "Workspace UI passed: board renders, state updates persist with revision checks, failed saves preserve records, individual delete persists.",
);
