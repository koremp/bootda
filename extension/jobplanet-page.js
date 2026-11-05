let progressHost;
function displayProgress(progress) {
  if (
    !progress ||
    !Number.isSafeInteger(progress.total) ||
    progress.total <= 0 ||
    !Number.isSafeInteger(progress.completed) ||
    progress.completed < 0 ||
    progress.completed > progress.total
  )
    return;
  if (!progressHost) {
    progressHost = document.createElement("div");
    progressHost.id = "bootda-jobplanet-progress";
    progressHost.attachShadow({ mode: "open" }).innerHTML =
      `<style>:host{all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483647;width:min(280px,calc(100vw - 40px));font:13px/1.6 system-ui,sans-serif;color:#203424}section{padding:16px;background:white;border:1px solid #dce4e2;border-radius:12px;box-shadow:0 4px 20px #0002}strong,p{display:block;margin:0 0 6px}progress{width:100%;height:8px;accent-color:#245b35}p{overflow-wrap:anywhere}</style><section role="status"><strong>붙다 · 자동연결 진행현황</strong><p id="count"></p><progress aria-label="자동연결 진행률"></progress><p id="label"></p></section>`;
    document.body.append(progressHost);
  }
  const root = progressHost.shadowRoot;
  root.querySelector("#count").textContent =
    `${progress.completed} / ${progress.total}개 완료 (${Math.round((progress.completed / progress.total) * 100)}%) · ${progress.current}번째 회사`;
  root.querySelector("progress").max = progress.total;
  root.querySelector("progress").value = progress.completed;
  let breakdown = root.querySelector("#breakdown");
  if (!breakdown) {
    breakdown = document.createElement("p");
    breakdown.id = "breakdown";
    root.querySelector("#count").after(breakdown);
  }
  const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  breakdown.textContent = `자동 연동 완료 ${count(progress.automaticCompleted)}개 · 직접 선택 필요 ${count(progress.manualRemaining)}개`;
  root.querySelector("#label").textContent = progress.label || "회사 선택 대기";
}
chrome.runtime.onMessage?.addListener((message, sender) => {
  if (sender.id === chrome.runtime.id && message.type === "jobplanetProgress")
    displayProgress(message.progress);
});
let lastKey = "",
  host = null,
  busy = false,
  renderVersion = 0,
  lastResultAnchor = null;
let inlineCardCleanups = [];
const automaticSelections = new Set();
let manualSelectionTimer;
async function revealManualSelection(context, renderUrl) {
  try {
    await chrome.runtime.sendMessage({ type: "revealJobplanetSelection", expectedRequestId: context.requestId, expectedQuery: new URL(renderUrl).searchParams.get("query") });
  } catch {}
}
let areaCleanup = () => {};
function clearInlineCards() {
  areaCleanup();
  areaCleanup = () => {};
  for (const cleanup of inlineCardCleanups) cleanup();
  inlineCardCleanups = [];
  document.getElementById("bootda-inline-company-style")?.remove();
}
function enableInlineCard(card, select, status) {
  if (!document.getElementById("bootda-inline-company-style")) {
    const style = document.createElement("style");
    style.id = "bootda-inline-company-style";
    style.textContent = `[data-bootda-company-choice]{position:relative!important;cursor:pointer;outline-offset:3px;border-radius:12px}
[data-bootda-company-choice]>div:first-child{background-color:#fff!important;border-color:#ddd!important;box-shadow:none;transition:background-color .15s,border-color .15s,box-shadow .15s}
[data-bootda-company-choice]:hover>div:first-child,[data-bootda-company-choice]:focus-visible>div:first-child{background-color:#f5f8f6!important;border-color:#87968b!important;box-shadow:0 0 0 1px #87968b33}
[data-bootda-company-choice][data-bootda-selected]>div:first-child{background-color:#e5f4e9!important;border-color:#245b35!important;box-shadow:0 0 0 3px #245b35}
[data-bootda-selected]>.bootda-company-choice-badge{background:#245b35;border-color:#245b35;color:white}
.bootda-company-choice-badge{position:absolute;top:12px;right:12px;z-index:4;padding:4px 8px;border-radius:999px;background:#f7f8f7;border:1px solid #d6ddd8;color:#526058;font:700 11px/1.5 system-ui,sans-serif;pointer-events:none}
.bootda-company-tooltip{position:absolute;z-index:5;left:12px;right:12px;bottom:12px;padding:10px 12px;border-radius:8px;background:#245b35;color:#fff;font:600 13px/1.5 system-ui,sans-serif;text-align:center;pointer-events:none;opacity:0;visibility:hidden;transform:translateY(4px);transition:opacity .15s,transform .15s,visibility .15s}
[data-bootda-company-choice]:hover>.bootda-company-tooltip,[data-bootda-company-choice]:focus-visible>.bootda-company-tooltip,[data-bootda-company-choice][data-bootda-selected]>.bootda-company-tooltip{opacity:1;visibility:visible;transform:none}
@media(hover:none){[data-bootda-company-choice]>.bootda-company-tooltip{opacity:1;visibility:visible;transform:none}}
@media(prefers-reduced-motion:reduce){[data-bootda-company-choice]>div:first-child,.bootda-company-tooltip{transition:none}}`;
    document.head.append(style);
  }
  const badge = document.createElement("span");
  badge.className = "bootda-company-choice-badge";
  badge.textContent = "선택 가능 · 카드 클릭";
  badge.setAttribute("aria-hidden", "true");
  card.append(badge);
  const tooltip = document.createElement("span");
  tooltip.className = "bootda-company-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.id = "bootda-company-tooltip-" + inlineCardCleanups.length;
  tooltip.textContent = "이 회사로 선택하시겠어요?";
  const describedBy = card.getAttribute("aria-describedby");
  card.setAttribute("data-bootda-company-choice", "");
  card.setAttribute(
    "aria-describedby",
    [describedBy, tooltip.id].filter(Boolean).join(" "),
  );
  card.append(tooltip);
  const activate = async (event) => {
    if (!event.isTrusted) return;
    if (
      event.type === "click" &&
      (event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey)
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest("button,input,select,textarea")
    )
      return;
    if (event.type === "keydown" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    if (
      select.disabled ||
      busy ||
      status.textContent.startsWith("선택 완료") ||
      status.textContent.startsWith("회사 없음 선택 완료")
    )
      return;
    await select.onclick(event);
    if (status.textContent.startsWith("선택 완료")) {
      card.setAttribute("data-bootda-selected", "");
      tooltip.textContent = "이 회사로 선택했습니다.";
      badge.textContent = "✓ 선택 완료";
    }
  };
  card.addEventListener("click", activate, true);
  card.addEventListener("keydown", activate, true);
  inlineCardCleanups.push(() => {
    card.removeEventListener("click", activate, true);
    card.removeEventListener("keydown", activate, true);
    card.removeAttribute("data-bootda-company-choice");
    card.removeAttribute("data-bootda-selected");
    if (describedBy === null) card.removeAttribute("aria-describedby");
    else card.setAttribute("aria-describedby", describedBy);
    tooltip.remove();
    badge.remove();
  });
}
function companyResultsHeading() {
  const matches = (element) =>
    /^기업\s*[\d,]+$/.test(element.textContent.trim());
  return (
    [...document.querySelectorAll("h1,h2,h3,h4,h5,h6,[role=heading]")].find(
      matches,
    ) ||
    [
      ...document.querySelectorAll(
        "#contentsWrap div,#contentsWrap p,#contentsWrap span,main div,main p,main span,.searchWrap div,.searchWrap p,.searchWrap span",
      ),
    ].find(
      (element) => matches(element) && ![...element.children].some(matches),
    )
  );
}
function highlightResultsArea(grid) {
  const results =
    grid?.closest(".searchWrap") || document.querySelector(".searchWrap");
  if (!results) return;
  const heading = companyResultsHeading();
  let headingBlock = heading;
  while (headingBlock && headingBlock.parentElement !== results.parentElement)
    headingBlock = headingBlock.parentElement;
  const parts = [[results, "bootda-results-area"]];
  if (headingBlock && headingBlock !== results)
    parts.push([headingBlock, "bootda-results-heading"]);
  const style = document.createElement("style");
  style.id = "bootda-results-area-style";
  style.textContent = `.bootda-results-area{box-sizing:border-box!important;background:#f2f6fc!important;border:2px solid #7e9dc8!important;border-radius:18px!important;padding:20px 24px 28px!important;margin-bottom:32px!important}.bootda-results-heading{box-sizing:border-box!important;background:#f2f6fc!important;border:2px solid #7e9dc8!important;border-bottom:0!important;border-radius:18px 18px 0 0!important;padding:20px 24px 4px!important;margin-top:32px!important}.bootda-results-heading+.bootda-results-area{border-top:0!important;border-radius:0 0 18px 18px!important}.bootda-results-area .searchFilterContainer{background:#f2f6fc!important}@media(max-width:640px){.bootda-results-area{padding:16px 12px 20px!important}.bootda-results-heading{padding:16px 12px 4px!important}}`;
  document.head.append(style);
  for (const [element, name] of parts) element.classList.add(name);
  areaCleanup = () => {
    for (const [element, name] of parts) element.classList.remove(name);
    style.remove();
  };
}
async function renderLinkPanel() {
  const name =
    document.querySelector("h1")?.textContent?.trim() || document.title;
  const cards = [...document.querySelectorAll('a[href*="/companies/"]')]
    .filter(
      (a) =>
        a.getClientRects().length &&
        a.querySelector("h4") &&
        [...a.querySelectorAll("button")].some(
          (b) => b.textContent.trim() === "팔로우",
        ),
    )
    .map((a) => ({
      element: a,
      name: a.querySelector("h4").textContent.trim(),
      url: a.href,
      rating: a
        .querySelector(".jp-star-solid")
        ?.parentElement?.nextElementSibling?.textContent?.trim(),
    }));
  const key =
    location.href +
    "|" +
    name +
    "|" +
    JSON.stringify(cards.map(({ element, ...card }) => card)) +
    "|" +
    document.title;
  const resultAnchor =
    cards[0]?.element ||
    companyResultsHeading() ||
    document.querySelector(".searchWrap, main");
  if (key === lastKey && host?.isConnected && resultAnchor === lastResultAnchor)
    return;
  lastResultAnchor = resultAnchor;
  lastKey = key;
  const version = ++renderVersion,
    renderUrl = location.href;
  const expectedCompanyId = location.pathname.match(
    /^\/companies\/(\d+)(?:\/|$)/,
  )?.[1];
  let context;
  try {
    context = await chrome.runtime.sendMessage({
      type: "jobplanetLinkContext",
    });
  } catch {
    return;
  }
  if (version !== renderVersion || location.href !== renderUrl) return;
  clearInlineCards();
  if (!context?.ok) {
    host?.remove();
    return;
  }
  displayProgress(context.progress);
  host?.remove();
  host = document.createElement("div");
  host.id = "boot-da-company-link";
  // Automatic searches must never present manual choice controls.
  if (context.mode === "automatic") {
    host.hidden = true;
    host.style.setProperty("display", "none", "important");
  }
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>:host{all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483647;width:min(360px,calc(100vw - 40px));max-height:calc(100dvh - 40px);overflow:auto;font:13px system-ui,sans-serif;color:#203424}section{background:white;border:1px solid #dce4e2;padding:20px;border-radius:16px;box-shadow:0 10px 45px #0003}h2{font-size:15px;margin:0 0 12px}p{font-size:12px;line-height:1.7;overflow-wrap:anywhere}small{color:#768078}button{border:1px solid #345439;background:#345439;color:#fff;border-radius:8px;padding:10px 12px;cursor:pointer;font:inherit}button:disabled{opacity:.5;cursor:wait}.close{float:right;background:white;border:0;color:#768078;padding:0 4px}button:focus-visible{outline:3px solid #a6c88e;outline-offset:2px}.spin{display:inline-block;width:10px;height:10px;border:2px solid #fff6;border-top-color:white;border-radius:50%;animation:spin .7s linear infinite;margin-right:6px}@keyframes spin{to{transform:rotate(360deg)}}</style><section><button class="close" aria-label="연결 패널 닫기">×</button><h2>붙다 · 기업 연결</h2><p id="target"></p><p id="page"></p><div id="variants"></div><div id="candidates"></div><small id="account"></small><p id="status" role="status"></p><button id="connect"></button><button id="missing" hidden>해당하는 회사가 없어요.</button></section>`;
  root.querySelector("#target").textContent = "연결 대상: " + context.company;
  root.querySelector("#account").textContent =
    "붙다에서 확인한 계정으로 연결합니다.";
  const isCompany = /^\/companies\/\d+(?:\/|$)/.test(location.pathname),
    button = root.querySelector("#connect"),
    status = root.querySelector("#status");
  root.querySelector("#page").textContent = isCompany
    ? "현재 기업: " + name
    : "검색 결과에서 해당 기업 페이지를 열어주세요.";
  if (isCompany && context.selection) {
    const title =
      document.querySelector('meta[property="og:title"]')?.content ||
      document.title;
    const rating = title.match(/([0-5]\.\d)\s*(?:리뷰평점|평점)/)?.[1];
    root.querySelector("#page").textContent =
      "현재 기업: " +
      name +
      (rating !== undefined ? " · ★ " + rating : " · 별점 확인 중");
  }
  button.textContent = isCompany
    ? context.selection
      ? "이 회사가 맞아요 · 별점 저장"
      : "이 기업 페이지 연결하기"
    : "기업 페이지를 먼저 선택해주세요";
  button.disabled = !isCompany;
  button.hidden = context.selection && !isCompany;

  if (context.selection && !isCompany) {
    clearTimeout(manualSelectionTimer);
    let automaticSelect;
    const exactCompanies = new Set(
      cards
        .filter((card) => card.name === context.company.trim())
        .map((card) => {
          const url = new URL(card.url);
          return url.origin === location.origin
            ? url.pathname.match(/^\/companies\/(\d+)(?:\/|$)/)?.[1]
            : undefined;
        })
        .filter(Boolean),
    );
    root.querySelector("#page").textContent =
      "연결할 회사 카드를 선택해주세요.";
    const bare = context.company
      .normalize("NFKC")
      .replace(/주식회사|\(\s*주\s*\)|유한회사|\(유\)/g, "")
      .replace(/^주\s+|\s+주$/g, "")
      .trim();
    for (const query of [
      ...new Set(
        context.searchQueries || [bare.replace(/\s*\([^()]*\)\s*$/, "").trim()],
      ),
    ]) {
      const a = document.createElement("a");
      a.href =
        "https://www.jobplanet.co.kr/search/companies?query=" +
        encodeURIComponent(query);
      a.textContent = query;
      Object.assign(a.style, {
        display: "inline-block",
        padding: "6px",
        color: "#345439",
      });
      root.querySelector("#variants").append(a);
    }
    for (const candidate of [
      ...new Map(cards.map((c) => [c.url, c])).values(),
    ]) {
      const u = new URL(candidate.url);
      if (
        u.origin !== location.origin ||
        !/^\/companies\/\d+(?:\/|$)/.test(u.pathname)
      )
        continue;
      if (location.pathname === "/search/companies") {
        const select = document.createElement("button");
        const hasRating =
          /^[0-5](?:\.\d+)?$/.test(candidate.rating || "") &&
          Number(candidate.rating) <= 5;
        select.textContent =
          candidate.name +
          (hasRating ? " · ★ " + candidate.rating : " · 별점 확인 필요") +
          " · 이 회사 선택";
        select.disabled = !hasRating;
        Object.assign(select.style, {
          display: "block",
          width: "100%",
          marginBottom: "12px",
        });
        const saveSelection = async () => {
          if (busy) return;
          busy = true;
          select.disabled = true;
          status.textContent = "선택한 회사의 별점을 저장하고 있습니다…";
          try {
            const response = await chrome.runtime.sendMessage({
              type: "selectJobplanetSearchCompany",
              expectedCompanyId: u.pathname.match(/^\/companies\/(\d+)/)[1],
              expectedName: candidate.name,
              expectedQuery: new URL(renderUrl).searchParams.get("query"),
            });
            if (response?.error) throw Error(response.error);
            if (!response?.ok) throw Error("선택 응답을 받지 못했습니다.");
            status.textContent =
              "선택 완료 · 붙다에서 저장 결과를 확인해주세요.";
            root.querySelectorAll("button").forEach((button) => {
              button.disabled = true;
            });
          } catch (error) {
            status.textContent = error.message || String(error);
            select.disabled = false;
            void revealManualSelection(context, renderUrl);
          } finally {
            busy = false;
          }
        };
        select.onclick = async (event) => {
          if (!event.isTrusted) return;
          await saveSelection();
        };
        if (
          context.mode !== "direct" &&
          hasRating &&
          exactCompanies.size === 1 &&
          candidate.name === context.company.trim()
        ) {
          const attemptKey = (context.requestId || "") + "|" + renderUrl + "|" + context.company;
          automaticSelect = () => {
            if (automaticSelections.has(attemptKey) || busy) return;
            automaticSelections.add(attemptKey);
            void saveSelection();
          };
        }

        if (hasRating)
          for (const original of cards.filter(
            (card) => card.url === candidate.url,
          ))
            enableInlineCard(original.element, select, status);
      }
    }
    if (
      !cards.length &&
      /검색\s*결과가?\s*없/.test(
        document.querySelector("main")?.textContent || "",
      )
    )
      root.querySelector("#page").textContent =
        "검색 결과가 없습니다. 다른 표기로 검색하거나 ‘해당하는 회사가 없어요.’ 버튼을 눌러주세요.";
    const missing = root.querySelector("#missing");
    missing.hidden = false;
    missing.onclick = async (event) => {
      if (!event.isTrusted || busy) return;
      busy = true;
      missing.disabled = true;
      try {
        const response = await chrome.runtime.sendMessage({
          type: "confirmJobplanetMissing",
        });
        if (response?.error) throw Error(response.error);
        if (!response?.ok) throw Error("선택 응답이 없습니다.");
        status.textContent =
          "회사 없음 선택 완료 · 붙다에서 저장 결과를 확인해주세요.";
      } catch (error) {
        status.textContent = error.message || String(error);
        missing.disabled = false;
      } finally {
        busy = false;
      }
    };
    // Use the same verified save path as a manual choice, once per search.
    if (automaticSelect) automaticSelect();
    else {
      const noResults = /검색\s*결과가?\s*없|일치하는\s*기업이\s*없/.test(
        document.querySelector("main")?.textContent || "",
      );
      if (context.mode === "automatic" && (cards.length > 0 || noResults)) {
        // Results are present: an exact match must not incur a fallback delay.
        void revealManualSelection(context, renderUrl);
      } else {
        // Only an unresolved loading screen needs a timeout.
        manualSelectionTimer = setTimeout(() => {
          if (version === renderVersion && location.href === renderUrl && !busy)
            void revealManualSelection(context, renderUrl);
        }, context.mode === "direct" ? 0 : context.mode === "automatic" ? 8000 : 2000);
      }
    }
  }
  root.querySelector(".close").onclick = async (event) => {
    if (!event.isTrusted || busy) return;
    if (context.selection) {
      try {
        await chrome.runtime.sendMessage({ type: "cancelJobplanetSelection" });
      } catch {}
    }
    clearInlineCards();
    host.remove();
  };
  button.onclick = async (event) => {
    if (!event.isTrusted || busy) return;
    busy = true;
    button.disabled = true;
    button.innerHTML = '<span class="spin"></span>연결 중…';
    status.textContent = "";
    try {
      const response = await chrome.runtime.sendMessage({
        type: "linkJobplanetCompany",
        expectedCompanyId,
      });
      if (response?.error) throw Error(response.error);
      if (!response?.ok) throw Error("연결 응답을 받지 못했습니다.");
      status.textContent = context.selection
        ? "선택 완료 · 붙다에서 저장 결과를 확인해주세요."
        : "연결 완료 · 붙다에서 기업 정보를 확인해주세요.";
      button.textContent = "연결 완료";
    } catch (error) {
      status.textContent = error.message || String(error);
      button.textContent = "다시 연결하기";
      button.disabled = false;
    } finally {
      busy = false;
      void renderLinkPanel();
    }
  };
  if (context.selection && location.pathname === "/search/companies") {
    const style = document.createElement("style");
    style.textContent = `:host{position:static;display:block;width:100%;max-height:none;overflow:visible;box-sizing:border-box}section{position:relative;display:grid;gap:10px;padding:20px;border:1px solid #cbd9eb;border-radius:12px;box-shadow:0 2px 6px #20342406;background:#fff}h2{display:block;font-size:18px;line-height:1.5;margin:0;padding-right:30px;letter-spacing:-.4px}#jobplanet-job-postings{display:grid;gap:4px}.posting-caption{font-size:11px;color:#687482}.posting-empty{font-size:12px;color:#687482}#jobplanet-job-postings a{justify-self:start;overflow-wrap:anywhere;display:inline-flex;align-items:center;min-height:32px;color:#345b8a;font-size:13px;font-weight:600;text-decoration:underline;text-underline-offset:3px;border-radius:4px}#jobplanet-job-postings a:hover{color:#183b66}#jobplanet-job-postings a:focus-visible{outline:3px solid #7e9dc8;outline-offset:3px}.mode-label{font-size:11px;font-weight:700;color:#46658e;letter-spacing:.3px}#target{display:block;margin:0;padding:10px 12px;background:#f2f6fc;border-radius:8px;color:#203424;font-size:14px;font-weight:700;overflow-wrap:anywhere}#variants,#candidates,#account{display:none}#page{margin:0;color:#526058;font-size:13px}#status{margin:0;color:#245b35;font-weight:600}.no-result-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;border-top:1px solid #edf0f4;padding-top:12px;margin-top:2px}.no-result-actions span{font-size:12px;color:#687482}#missing{background:white;color:#345439;border-color:#b7c5bc;padding:8px 12px;font-size:12px;white-space:nowrap}.close{position:absolute;top:16px;right:16px;float:none;width:28px;height:28px;border-radius:6px;background:#f3f5f7;color:#526058}p:empty{display:none}@media(max-width:640px){section{padding:16px}h2{font-size:16px}}`;
    host.style.setProperty("margin", "12px 0 24px", "important");
    root.querySelector("h2").textContent = "평점을 가져올 회사를 선택해주세요";
    root.querySelector("#target").textContent =
      "연결할 회사 · " + context.company;
    const modeLabel = document.createElement("span");
    modeLabel.className = "mode-label";
    modeLabel.textContent = "붙다 · 회사 선택 모드";
    root.querySelector("section").prepend(modeLabel);
    const jobs = document.createElement("div");
    jobs.id = "jobplanet-job-postings";
    const caption = document.createElement("span");
    caption.className = "posting-caption";
    caption.textContent = "붙다에 저장된 채용공고";
    jobs.append(caption);
    const seenPostings = new Set();
    for (const posting of context.postings || []) {
      let url;
      try {
        url = new URL(posting.url);
      } catch {
        continue;
      }
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        seenPostings.has(url.href)
      )
        continue;
      seenPostings.add(url.href);
      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = (posting.title || "채용공고 원문") + " · 원문 보기 ↗";
      link.setAttribute(
        "aria-label",
        (posting.title || "채용공고") + " 원문 보기 (새 탭)",
      );
      jobs.append(link);
    }
    if (!seenPostings.size) {
      const empty = document.createElement("span");
      empty.className = "posting-empty";
      empty.textContent = "저장된 채용공고 원문 링크가 없습니다.";
      jobs.append(empty);
    }
    root.querySelector("#target").after(jobs);
    const actions = document.createElement("div");
    actions.className = "no-result-actions";
    const help = document.createElement("span");
    help.textContent = "찾는 회사가 검색되지 않나요?";
    actions.append(help, root.querySelector("#missing"));
    root.querySelector("section").append(actions, status);
    root.append(style);
    const grid =
      cards[0]?.element.closest(".grid") ||
      document.querySelector(".searchWrap .grid");
    highlightResultsArea(grid);
    if (grid) grid.before(host);
    else {
      const heading = companyResultsHeading();
      if (heading) heading.after(host);
      else
        (document.querySelector(".searchWrap, main") || document.body).append(
          host,
        );
    }
  } else {
    document.body.append(host);
  }
}
void renderLinkPanel();
let timer;
new MutationObserver(() => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!busy) void renderLinkPanel();
  }, 200);
}).observe(document.documentElement, { childList: true, subtree: true });
