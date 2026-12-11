/* D. PARK Journal — AI 도우미 (규격: AI 백엔드 규격/API_SPEC.md, 통합: _AI_NOTES.md)
   load 후 유휴 시 {BASE}/health 확인 → 살아 있을 때만 UI 생성, 아니면 조용히 종료. 대화 = OpenAI 호환 SSE + tool_calls(화이트리스트).
   액션 = 답변 속 마커 [라벨](action:이름?키=값) 기본, tools/tool_calls 는 meta ai-assist-tools=on 일 때만.
   meta: ai-assist=off · ai-assist-endpoint · ai-assist-model · ai-assist-tools=on. 개발: ?ai_dev=http://127.0.0.1:8799(로컬만) */
(function () {
  "use strict";
  var VERSION = "1.0.0", ENABLED = true, DEFAULT_BASE = "https://llm.daeseungpark.com";
  var D = document, W = window, H = D.documentElement;
  if (!ENABLED || W.__aiAssist || !W.fetch || !W.AbortController || !W.TextDecoder || !W.URL) return;
  function meta(n) { var m = D.querySelector('meta[name="' + n + '"]'); return m ? (m.getAttribute("content") || "").trim() : ""; }
  if (/^(off|false|0|disabled)$/i.test(meta("ai-assist"))) return;

  var SCRIPT = D.currentScript, SRC = SCRIPT && SCRIPT.src || "";
  var ROOT = /assets\/js\/ai-assist\.js/.test(SRC) ? SRC.replace(/assets\/js\/ai-assist\.js.*$/, "") : location.origin + "/";
  var ROOT_PATH = new URL(ROOT).pathname, EN = /^en/i.test(H.lang || "");
  var CFG = {
    model: meta("ai-assist-model") || "homepage-assistant",
    tools: meta("ai-assist-tools") === "on", graph: "graph.html", timeline: "timeline.html",
    delay: 4000, warm: 800, healthMs: 8000, retry: 10000, maxChars: 2000, maxTurns: 10, maxTokens: 1024, cooldown: 2500
  };
  var T = EN ? {
    fab: "Ask AI", title: "AI Assistant", ph: "Ask anything…", send: "Send", stop: "Stop", reset: "Clear chat", close: "Close",
    note: "Don't enter personal info. Answers are based on this site and may be wrong.",
    hello: "Hi! Ask about Daeseung Park's research, papers, patents, projects or articles. I can open pages for you, too.",
    wait: "Thinking…", stopped: "(stopped)", cut: "(truncated)", src: "Sources", done: "Done: ", bad: "Ignored a disallowed action.",
    long: "Too long (max {n} chars).", slow: "Please wait a moment.", many: "Too many questions. Try again later.",
    rate: "Busy right now. Try again in {n}s.", err: "No answer: ", down: "The assistant went offline. Closing it for now.",
    copied: "Copied: ", none: "No matching pages.", res: "Pages matching “{q}”:", ok: "Answer ready. ", gone: "That page isn't on this site.", gl: "list view",
    a: { navigate: "Open", open_graph: "Knowledge graph", open_timeline: "Timeline", filter_articles: "Articles", filter_portfolio: "Portfolio", search_site: "Search", set_theme: "Theme", switch_lang: "Language", scroll_to: "Go to", copy_citation: "Copy citation" }
  } : {
    fab: "AI에게 묻기", title: "AI 도우미", ph: "무엇이든 물어보세요…", send: "보내기", stop: "중단", reset: "대화 초기화", close: "닫기",
    note: "개인정보는 입력하지 마세요. 답변은 사이트 공개 자료 기반이며 틀릴 수 있어요.",
    hello: "안녕하세요! 박대승의 연구·논문·특허·과제·기고문을 물어보세요. 필요한 페이지도 바로 열어 드려요.",
    wait: "생각하는 중…", stopped: "(중단됨)", cut: "(길이 제한으로 생략)", src: "출처", done: "실행함: ", bad: "허용되지 않은 동작 요청은 무시했어요.",
    long: "질문이 너무 길어요(최대 {n}자).", slow: "잠시 후 다시 보내 주세요.", many: "질문이 많아요. 조금 뒤 이용해 주세요.",
    rate: "요청이 많아요. {n}초 뒤 다시 시도해 주세요.", err: "답변 실패: ", down: "AI 도우미 연결이 끊겨 잠시 닫아 둘게요.",
    copied: "복사함: ", none: "일치하는 페이지가 없어요.", res: "“{q}” 관련 페이지:", ok: "답변 도착. ", gone: "그 페이지는 사이트에 없어요.", gl: "목록 보기",
    a: { navigate: "열기", open_graph: "지식그래프", open_timeline: "타임라인", filter_articles: "기고문 필터", filter_portfolio: "포트폴리오 필터", search_site: "사이트 검색", set_theme: "테마", switch_lang: "언어 전환", scroll_to: "섹션 이동", copy_citation: "인용 복사" }
  };
  var ART = { all: "__all", feature: "__feature", blog: "__blog", ai: "AI · 기술해설", research: "Research · 회고" };
  var PF = { all: "__all", web: "웹 · 서비스", ai: "AI · R&D", indoor: "실내측위 · 내비", sim: "시뮬레이션 · XR", tools: "도구 · 라이브러리", system: "시스템 · 임베디드" };
  function cat(map, v) { if (map.hasOwnProperty(v)) return map[v]; for (var k in map) if (map[k] === v) return v; return null; }
  var S = { type: "string" };
  function en(v) { return { type: "string", "enum": v }; }
  function fn(name, desc, props, req) { return { type: "function", "function": { name: name, description: desc, parameters: { type: "object", properties: props, required: req || [], additionalProperties: false } } }; }
  /* ⚠️ 규격 tools.json 과 동일하게 유지 */
  var TOOLS = [
    fn("navigate", "Open a page of daeseungpark.com by site path (e.g. /articles/<slug>/, /works/<slug>/, /en/...).", { path: S }, ["path"]),
    fn("open_graph", "Open the knowledge graph at a node (me, field:<key>, paper:<slug>, patent:, sw:, pf:, project:, article:, or bare slug) or a search.", { node: S, q: S, view: en(["graph", "list"]) }),
    fn("open_timeline", "Open the timeline by year, type (paper,patent,sw,project,article,portfolio,activity; comma list), lane, or item id.", { year: { type: "integer" }, type: S, lane: en(["llm", "ts", "conv", "radar", "kg", "sys"]), item: S }),
    fn("filter_articles", "Show the article list filtered by category.", { category: en(Object.keys(ART)) }, ["category"]),
    fn("filter_portfolio", "Show the portfolio filtered by category.", { category: en(Object.keys(PF)) }, ["category"]),
    fn("search_site", "List site pages whose titles match a query.", { query: S }, ["query"]),
    fn("set_theme", "Switch the site color theme.", { theme: en(["light", "dark", "toggle"]) }, ["theme"]),
    fn("switch_lang", "Open the Korean or English version of the current page.", { lang: en(["ko", "en"]) }, ["lang"]),
    fn("scroll_to", "Scroll to a section of the current page by id (see page_anchors).", { anchor: S }, ["anchor"]),
    fn("copy_citation", "Offer a button copying a citation (title + URL) of a site page.", { path: S, title: S, format: en(["plain", "markdown"]) })
  ];

  function sg(k) { try { return JSON.parse(sessionStorage.getItem("aia." + k)); } catch (e) { return null; } }
  function ss(k, v) { try { if (v == null) sessionStorage.removeItem("aia." + k); else sessionStorage.setItem("aia." + k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function fmt(s, n) { return s.replace(/\{\w\}/g, function () { return n; }); }
  function pu(s, b) { try { return new URL(s, b); } catch (e) { return null; } }
  function local(u) { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname); }
  function mq(q) { return W.matchMedia && W.matchMedia(q).matches; }
  function sid() { return "s" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); }

  /* ---------- 엔드포인트: 개발 오버라이드는 로컬 주소만 ---------- */
  var BASE = DEFAULT_BASE, DEV = false, rejectedDev = false;
  (function () {
    var q = /[?&]ai_dev=([^&#]*)/.exec(location.search), v = "", u;
    if (q) {
      try { v = decodeURIComponent(q[1]); } catch (e) {}
      u = pu(v);
      if (/^(off|0)$/.test(v)) ss("dev", null);
      else if (u && /^https?:$/.test(u.protocol) && local(u)) ss("dev", u.origin);
      else { rejectedDev = true; ss("dev", null); }
    }
    var dev = sg("dev"), m = pu(meta("ai-assist-endpoint"));
    if (dev) { BASE = dev; DEV = true; }
    else if (m && (m.protocol === "https:" || local(m))) BASE = (m.origin + m.pathname).replace(/\/+$/, "");
    /* TLS·터널 연결을 지연 health 검사 전에 미리 맺어 둔다(1회). credentials:'omit' 요청과 짝이 맞게 crossorigin */
    var o = pu(BASE), l;
    if (o && !D.querySelector('link[rel="preconnect"][href="' + o.origin + '"]')) {
      l = D.createElement("link"); l.rel = "preconnect"; l.href = o.origin; l.crossOrigin = "anonymous"; D.head.appendChild(l);
    }
  })();

  /* ---------- 페이지 맥락(본문은 보내지 않음) ---------- */
  function rel() { var p = location.pathname; return "/" + (p.indexOf(ROOT_PATH) === 0 ? p.slice(ROOT_PATH.length) : p.replace(/^\//, "")); }
  function ctx() {
    var p = rel(), s = p.replace(/^\/en(\/|$)/, "/"), m, type = "page", slug = "", an = [];
    if (s === "/" || s === "/index.html") type = "home";
    else if ((m = /^\/articles\/([^/]+)\//.exec(s))) { type = "article"; slug = m[1]; }
    else if ((m = /^\/works\/([^/]+)\//.exec(s))) { type = /^pf-/.test(m[1]) ? "portfolio_item" : "work"; slug = m[1]; }
    else if ((m = /^\/notices\/(\d+)\//.exec(s))) { type = "notice"; slug = m[1]; }
    else if ((m = /^\/(\w+)\.html$/.exec(s))) type = { articles: "articles_index", portfolio: "portfolio_index", works: "works_index", notices: "notices_index" }[m[1]] || m[1];
    D.querySelectorAll("section[id],h2[id],h3[id]").forEach(function (e) { if (an.length < 25 && !e.closest(".aia")) an.push(e.id); });
    return { path: p, type: (D.body && D.body.getAttribute("data-ai-page")) || meta("ai-assist-page") || type, slug: slug, title: D.title.slice(0, 200), lang: EN ? "en" : "ko", anchors: an };
  }

  /* ---------- 사이트 내부 URL만 통과 ---------- */
  function site(s) {
    if (typeof s !== "string" || !s || s.length > 400) return null;
    s = s.trim();
    if (/^https?:\/\//i.test(s)) {
      var a = pu(s);
      if (!a || !/^(www\.)?daeseungpark\.com$/i.test(a.hostname) && a.origin !== location.origin) return null;
      s = a.pathname + a.search + a.hash;
    } else if (/^[a-z][a-z0-9+.\-]*:|^\/\//i.test(s)) return null;
    if (/[\\\s<>"']/.test(s)) return null;
    s = s.replace(/^(\/?(?:en\/)?)(index|profile|articles|portfolio|works|research|activity|notices|landing|graph|timeline)\/?(?=[?#]|$)/, "$1$2.html");   /* /en/profile · /en/profile/ → .html 보정 */
    var u = pu(s.replace(/^\/+/, ""), ROOT);
    if (!u || u.origin !== pu(ROOT).origin || u.pathname.indexOf(ROOT_PATH) !== 0) return null;
    if (!PAGE.test(u.pathname.slice(ROOT_PATH.length))) return null;
    return u;
  }
  var PAGE = /^(en\/)?((index|profile|articles|portfolio|works|research|activity|notices|landing|graph|timeline)\.html|(articles|works)\/[a-z0-9][a-z0-9-]*\/(index\.html)?|notices\/\d+\/(index\.html)?)?$/;
  function prod(u) { return "https://daeseungpark.com/" + u.pathname.slice(ROOT_PATH.length) + u.search + u.hash; }
  var LP = EN ? "en/" : "";

  /* ---------- health ---------- */
  function getJSON(url) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, CFG.healthMs);
    return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store", signal: c.signal }).then(function (r) {
      return r.text().then(function (x) { clearTimeout(t); var j = null; if (x.length < 32768) try { j = JSON.parse(x); } catch (e) {} return { s: r.status, ok: r.ok, j: j }; });
    }, function (e) { clearTimeout(t); throw e; });
  }
  function no(o) { return !!o && typeof o === "object" && (o.enabled === false || o.upstreamOk === false); }   /* 필드 없으면 통과 */
  function has(list) {   /* models — 배열: 우리 모델이 있어야 함 · 객체(v53 {"homepage-assistant":{enabled,upstreamOk}}): 항목이 있으면 꺼져 있지 않아야 함 */
    if (Array.isArray(list)) return list.some(function (m) { return (m && m.id || m) === CFG.model && !no(m); });
    return !(list && typeof list === "object" && no(list[CFG.model]));
  }
  function probe() {
    return getJSON(BASE + "/health").then(function (r) {
      if (r.s === 404) return getJSON(BASE + "/v1/models").then(function (x) { return !!(x.ok && x.j && Array.isArray(x.j.data) && x.j.data.length && has(x.j.data)); });
      var j = r.j;
      return !!(r.ok && j && (j.ok === true || j.status === "ok") && has(j.models) && !no(j.homepage) && j.upstreamOk !== false);
    }).catch(function (e) { return e && e.name === "AbortError" ? null : false; });   /* null = 시간 초과(네트워크 오류와 구분) */
  }
  var st = sg("st") || { f: 0, n: 0, ok: 0 }, checks = 0, checking = false, active = false, retried = false;
  function idle(f) { if (W.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 50); }
  function check() {
    if (active || checking || checks >= 3 || D.hidden || Date.now() < st.n) return;
    checking = true; checks++;
    probe().then(function (ok) {
      checking = false;
      if (ok) { st = { f: 0, n: 0, ok: Date.now() }; ss("st", st); activate(); }
      else if (ok === null && !retried) { retried = true; setTimeout(function () { idle(check); }, CFG.retry); }   /* 느린 응답은 1회만 재시도 */
      else down();
    });
  }
  function down() { st.f = (st.f || 0) + 1; st.ok = 0; st.n = Date.now() + Math.min(30000 * Math.pow(2, st.f - 1), 600000); ss("st", st); }
  function start() { setTimeout(function () { idle(check); }, st.ok && Date.now() - st.ok < 900000 ? CFG.warm : CFG.delay); }
  if (D.readyState === "complete") start(); else W.addEventListener("load", start, { once: true });
  D.addEventListener("visibilitychange", function () { if (!D.hidden && !active) idle(check); });

  /* ---------- 포트폴리오 ?cat= 딥링크(main.js 미지원분) ---------- */
  function chip(sel, v) { var r = null; D.querySelectorAll(sel + " .pf-chip").forEach(function (b) { if (b.getAttribute("data-filter") === v) r = b; }); return r; }
  function pf(v) { var b = chip("#pfFilter", cat(PF, v)); if (b) b.click(); return !!b; }
  (function () { var q = /[?&]cat=([^&#]*)/.exec(location.search); if (q && D.querySelector("#pfFilter")) try { pf(decodeURIComponent(q[1].replace(/\+/g, " "))); } catch (e) {} })();

  /* ---------- UI ---------- */
  var root, fab, panel, log, input, sendB, stopB, live, busy = false, ctl = null, sent = [];
  var chat = sg("chat") || { sid: "", m: [], open: false };
  if (!chat.sid) chat.sid = sid();
  function save() { chat.m = chat.m.slice(-20); ss("chat", chat); }
  function activate() {
    if (active) return; active = true;
    var l = D.createElement("link");
    l.rel = "stylesheet"; l.href = (SCRIPT && SCRIPT.getAttribute("data-css")) || SRC.replace(/js\/ai-assist\.js/, "css/ai-assist.css");
    l.onload = build; l.onerror = function () { active = false; l.remove(); };
    D.head.appendChild(l);
  }
  function el(t, c, h) { var e = D.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  var ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2l1.9 5.6L19.5 9l-5.6 1.9L12 16.5l-1.9-5.6L4.5 9l5.6-1.4zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z"/></svg>';
  function ib(k, label, txt) { return '<button type="button" class="aia-ib" data-k="' + k + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' + txt + "</button>"; }
  function build() {
    if (root) return;
    root = el("div", "aia no-print"); root.id = "aiAssist";
    fab = el("button", "aia-fab", ICON + "<span>" + esc(T.fab) + "</span>" + (DEV ? '<b class="aia-dev">DEV</b>' : ""));
    fab.type = "button"; fab.setAttribute("aria-haspopup", "dialog"); fab.setAttribute("aria-expanded", "false"); fab.setAttribute("aria-controls", "aiaPanel");
    panel = el("section", "aia-panel",
      '<header class="aia-head"><h2 id="aiaTitle">' + ICON + esc(T.title) + "</h2>" + ib("reset", T.reset, "↺") + ib("close", T.close, "✕") + "</header>" +
      '<div class="aia-log" tabindex="0" aria-labelledby="aiaTitle"></div><div class="aia-sr" role="status" aria-live="polite"></div>' +
      '<form class="aia-form"><label class="aia-sr" for="aiaInput">' + esc(T.ph) + '</label><textarea id="aiaInput" rows="1" maxlength="' + CFG.maxChars + '" placeholder="' + esc(T.ph) + '"></textarea>' +
      '<button type="submit" class="aia-send" aria-label="' + esc(T.send) + '">↑</button><button type="button" class="aia-stop" aria-label="' + esc(T.stop) + '" hidden>■</button></form>' +
      '<p class="aia-note">' + esc(T.note) + "</p>");
    panel.id = "aiaPanel"; panel.hidden = true;
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true"); panel.setAttribute("aria-labelledby", "aiaTitle");
    root.appendChild(fab); root.appendChild(panel); D.body.appendChild(root);
    log = panel.querySelector(".aia-log"); input = panel.querySelector("textarea"); live = panel.querySelector('[role="status"]');
    sendB = panel.querySelector(".aia-send"); stopB = panel.querySelector(".aia-stop");
    fab.addEventListener("click", function () { open(panel.hidden); });
    panel.addEventListener("click", function (e) {
      var b = e.target.closest("[data-k]"); if (!b) return;
      var k = b.getAttribute("data-k");
      if (k === "close") open(false);
      else if (k === "reset") reset();
      else if (k === "q") send(b.textContent);
      else if (k === "act" && b._a) { b.disabled = true; run(b._a); }
    });
    panel.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); send(input.value); });
    stopB.addEventListener("click", function () { if (ctl) ctl.abort(); });
    input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); } });
    input.addEventListener("input", grow);
    panel.addEventListener("keydown", trap);
    paintAll();
    if (chat.open && !mq("(max-width: 640px)")) open(true, true); /* 탐색 후 이어서(포커스는 빼앗지 않음) */
  }
  function grow() {   /* border-box: scrollHeight 에 테두리를 더해야 빈 칸에서 스크롤바가 안 생김 */
    input.style.height = "auto";
    var h = input.scrollHeight + input.offsetHeight - input.clientHeight;
    input.style.height = Math.min(h, 140) + "px"; input.style.overflowY = h > 140 ? "auto" : "hidden";
  }
  function open(o, quiet) {
    if (!panel) return;
    panel.hidden = !o; fab.setAttribute("aria-expanded", o ? "true" : "false");
    H.classList.toggle("aia-open", o);
    chat.open = o; save();
    if (o) { end(); if (!quiet) setTimeout(function () { input.focus(); }, 30); }
    else if (!quiet) fab.focus();   /* 여는 곳은 버튼 하나 → 닫으면 버튼으로 복귀 */
  }
  function trap(e) {
    if (e.key === "Escape") { e.preventDefault(); open(false); return; }
    if (e.key !== "Tab") return;
    var f = [].filter.call(panel.querySelectorAll("button,a[href],textarea,[tabindex='0']"), function (x) { return !x.disabled && !x.hidden && x.offsetParent !== null; });
    if (!f.length) return;
    var a = f[0], z = f[f.length - 1];
    if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function end() { if (log) log.scrollTop = log.scrollHeight; }
  function say(t) { if (live) { live.textContent = ""; setTimeout(function () { if (live) live.textContent = t; }, 60); } }
  function off() {
    if (ctl) ctl.abort();
    H.classList.remove("aia-open");
    if (root) root.remove();
    root = panel = fab = live = null; active = busy = false;
    chat.open = false; save(); down();
  }

  /* ---------- 제안 질문(페이지 맥락별) ---------- */
  var SUG = EN ? {
    home: ["What does Daeseung Park research?", "Top 3 achievements?", "Recommend a recent article"],
    article: ["Summarize this in 3 lines", "Related papers or projects?", "Copy a citation"],
    work: ["Explain this simply", "Related articles?"],
    profile: ["Summarize the career", "How many patents?", "How to get in touch?"],
    graph: ["Find mmWave nodes", "Open the timeline"],
    timeline: ["What happened in 2024?", "Show papers only"],
    articles_index: ["Show blog posts", "Find articles about LLMs"],
    portfolio_index: ["Show AI · R&D only", "Show web services"]
  } : {
    home: ["박대승은 어떤 연구를 하나요?", "대표 성과 3가지만 알려줘", "최근 기고문 추천해줘"],
    article: ["이 글을 3줄로 요약해줘", "관련 논문이나 성과는?", "이 페이지 인용 복사"],
    work: ["쉽게 설명해줘", "관련 기고문 있어?"],
    profile: ["경력을 요약해줘", "특허는 몇 건이야?", "연락 방법 알려줘"],
    graph: ["mmWave 관련 노드 찾아줘", "타임라인으로 보기"],
    timeline: ["2024년엔 어떤 성과가 있었어?", "논문만 보여줘"],
    articles_index: ["블로그 글만 보여줘", "LLM 관련 글 찾아줘"],
    portfolio_index: ["AI · R&D만 보여줘", "웹 서비스 작업 보여줘"]
  };
  SUG.portfolio_item = SUG.work;

  /* ---------- 렌더 ---------- */
  function paintAll() {
    log.innerHTML = "";
    log.appendChild(el("div", "aia-msg aia-bot", "<p>" + esc(T.hello) + "</p>"));
    if (!chat.m.length) {
      var s = el("div", "aia-sug");
      (SUG[ctx().type] || SUG.home).forEach(function (q) { var b = el("button", "aia-chip"); b.type = "button"; b.setAttribute("data-k", "q"); b.textContent = q; s.appendChild(b); });
      log.appendChild(s);
    }
    chat.m.forEach(function (m) {
      if (m.r === "u") me(m.t);
      else { var b = bot(); fin(b, m.t, cites(m.t, (m.c || []).map(function (c) { return c.u; })), m.a || [], 1); if (m.x) note(b, m.x); }
    });
    end();
  }
  function me(t) { var d = el("div", "aia-msg aia-me"); d.textContent = t; log.appendChild(d); }
  function bot() { var d = el("div", "aia-msg aia-bot"), b = el("div", "aia-md"); d.appendChild(b); d._b = b; log.appendChild(d); return d; }
  function note(b, t) { var n = el("p", "aia-sys"); n.textContent = t; b.appendChild(n); end(); }
  function toast(t) { if (!log) return; var b = bot(); b._b.textContent = t; end(); }

  /* 경량 마크다운 — 전부 이스케이프 후 허용 구문만 태그화. 링크는 사이트 경로/https(s)만 */
  /* 액션 마커 [라벨](action:이름?키=값&…) — path 는 항상 마지막 인자(그 뒤 전부). 값의 %XX·+ 디코딩은 관대하게 */
  var MK = [], MKbad = 0;
  function marker(h) {
    var m = /^action:([a-z_]{3,24})(?:\?(.*))?$/.exec(h.trim()), a = {}, q, i;
    if (!m) return null;
    var al = /^(?:open|go|goto|view|show|navigate)_(index|home|profile|articles|portfolio|works|research|activity|notices|papers|publications)$/.exec(m[1]);   /* open_profile 같은 별칭 → navigate */
    if (al) return { name: "navigate", args: { path: { home: "index", papers: "works", publications: "works" }[al[1]] || al[1] } };
    function dec(v, keepPlus) { if (!keepPlus) v = v.replace(/\+/g, " "); try { return decodeURIComponent(v); } catch (e) { return v; } }
    q = m[2] || ""; i = q.search(/(^|&)path=/);
    if (i >= 0) { a.path = dec(q.slice(q.indexOf("path=", i) + 5), 1); q = q.slice(0, i); }
    q.split("&").forEach(function (kv) { var k = kv.split("=")[0]; if (k && k !== "path") a[k] = dec(kv.slice(k.length + 1)); });
    return { name: m[1], args: a };
  }
  function mark(label, h) {
    var c = marker(h), a = c && T.a.hasOwnProperty(c.name) ? vet(c.name, c.args) : null;
    if (!a) { MKbad++; return em(label); }
    a.n = c.name; a.label = T.a[c.name] + (a.d ? " · " + a.d : "");
    return '<button type="button" class="aia-act aia-inl" data-k="act" data-i="' + (MK.push(a) - 1) + '" title="' + esc(a.label) + '">▶ ' + em(label) + "</button>";
  }
  function bind(box) { [].forEach.call(box.querySelectorAll("[data-i]"), function (x) { x._a = MK[+x.getAttribute("data-i")]; }); }
  function inl(s) {
    s = s.replace(/\[(https?:\/\/[^\s\[\]()]{1,400})\](?!\()/g, "$1");   /* [https://…] 는 대괄호 떼고 링크로 */
    var o = "", re = /`([^`\n]{1,300})`|\[([^\]\n]{1,120})\]\((action:[^)\n]{1,300})\)|\[([^\]\n]{1,200})\]\(([^)\s]{1,400})\)|(https?:\/\/[^\s<>()"'\[\]]+[^\s<>()"'\[\].,;:!?])/g, i = 0, m;
    while ((m = re.exec(s))) {
      o += em(s.slice(i, m.index)); i = re.lastIndex;
      o += m[1] != null ? "<code>" + esc(m[1]) + "</code>" : m[2] != null ? mark(m[2], m[3]) : link(m[4] != null ? m[4] : m[6], m[4] != null ? m[5] : m[6]);
    }
    return o + em(s.slice(i));
  }
  function em(s) { return esc(s).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<em>$2</em>"); }
  function link(t, h) {
    var u = site(h), x;
    if (u) return '<a href="' + esc(u.href) + '">' + em(t) + "</a>";
    if (/^https?:\/\//i.test(h) && (x = pu(h)) && !/(^|\.)daeseungpark\.com$/i.test(x.hostname)) return '<a href="' + esc(x.href) + '" target="_blank" rel="noopener noreferrer nofollow">' + em(t) + " ↗</a>";
    return em(t);
  }
  function md(src) {
    MK = []; MKbad = 0;
    var L = String(src).replace(/\r/g, "").split("\n"), h = "", para = [], list = null, i, x, m;
    function fp() { if (para.length) { h += "<p>" + para.map(inl).join("<br>") + "</p>"; para = []; } }
    function fl() { if (list) { h += "</" + list + ">"; list = null; } }
    for (i = 0; i < L.length; i++) {
      x = L[i];
      if (/^\s*```/.test(x)) {
        fp(); fl(); var c = [];
        for (i++; i < L.length && !/^\s*```/.test(L[i]); i++) c.push(L[i]);
        h += "<pre><code>" + esc(c.join("\n")) + "</code></pre>";
      } else if ((m = /^\s{0,3}#{1,6}\s+(.*)$/.exec(x))) { fp(); fl(); h += '<p class="aia-h"><strong>' + inl(m[1]) + "</strong></p>"; }
      else if ((m = /^\s*(?:([-*•])|\d{1,3}[.)])\s+(.*)$/.exec(x))) {
        fp(); var t = m[1] ? "ul" : "ol";
        if (list !== t) { fl(); h += "<" + t + ">"; list = t; }
        h += "<li>" + inl(m[2]) + "</li>";
      } else if (!x.trim()) { fp(); fl(); }
      else { fl(); para.push(x.replace(/^\s*>\s?/, "")); }
    }
    fp(); fl(); return h;
  }

  /* ---------- 액션(tool_calls) 화이트리스트 ---------- */
  var AUTO = { search_site: 1, scroll_to: 1, set_theme: 1 }, ID = /^[A-Za-z0-9][\w:.\-]{0,79}$/;
  function go(u) { return function () { location.href = u.href; }; }
  function chk(u) {   /* 상세(articles·works·notices)는 누를 때 실재 확인, 404면 이동하지 않음 */
    return /\/(articles|works|notices)\/[^/]+\/(index\.html)?$/.test(u.pathname) ? function () {
      fetch(u.href.split("#")[0], { method: "HEAD", credentials: "same-origin", cache: "no-cache" }).then(function (r) { if (r.status === 404) toast(T.gone); else go(u)(); }, go(u));
    } : go(u);
  }
  /* 그래프 노드 id: 형식(GF) 검사 + 공개 데이터의 id 목록(open_graph 가 처음 나올 때 1회 fetch). 없는 id 는 목록 보기로 낮춤 */
  var GF = /^(me|(field|paper|patent|sw|pf|project|article):[a-z0-9][a-z0-9-]*|[a-z0-9]+(-[a-z0-9]+)+)$/, GID = null;
  function glist() { return { d: T.gl, run: hashed(CFG.graph, "view=list") }; }
  function gid(n) {
    if (GID === null) {
      GID = 1;
      fetch(ROOT + "assets/data/graph-" + (EN ? "en" : "ko") + ".json", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) {
        var s = {}; j.nodes.forEach(function (x) { s[x.id] = s[x.id.replace(/^[a-z]+:/, "")] = 1; }); GID = s;
        if (log) [].forEach.call(log.querySelectorAll('[data-k="act"]'), function (b) {
          var a = b._a, g; if (!a || !a.node || s[a.node]) return;
          g = glist(); a.d = g.d; a.run = g.run; a.node = 0; a.label = T.a.open_graph + " · " + g.d; b.title = a.label;
          if (!/aia-inl/.test(b.className)) b.textContent = "▶ " + a.label;
        });
      }).catch(function () { GID = 0; });
    }
    return GID && GID !== 1 ? GID[n] : 1;
  }
  function hashed(page, hash) {
    var u = pu(ROOT + LP + page);
    return function () { if (u.pathname === location.pathname) location.hash = hash; else location.href = u.href + "#" + hash; };
  }
  function vet(n, a) {
    var u, v, p = [], t;
    switch (n) {
      case "navigate":
        /* 공개 페이지(PAGE)만. landing 도 사이트맵에 있는 공개 페이지라 허용 */
        v = String(a.path || a.url || a.href || a.page || "").trim().replace(/^["']+|["']+$/g, "");
        if (EN && v && !/^(\/|[a-z][a-z0-9+.\-]*:|en\/)/i.test(v)) v = "en/" + v;   /* 영문 쪽에서 상대 경로는 영문 페이지로 */
        return (u = site(v)) && { d: decodeURI(u.pathname.slice(ROOT_PATH.length)) || "/", run: chk(u) };
      case "open_graph":   /* _GRAPH_NOTES.md 6절: #node=<id>&view=graph|list, #q=<검색어> */
        if (a.node != null && !ID.test(a.node)) return null;
        if (a.node != null && (!GF.test(a.node) || !gid(a.node))) return glist();
        v = String(a.q || "").trim().slice(0, 60);
        if (a.node != null) p.push("node=" + encodeURIComponent(a.node)); else if (v) p.push("q=" + encodeURIComponent(v)); else return null;
        if (/^(graph|list)$/.test(a.view)) p.push("view=" + a.view);
        return { d: a.node || v, node: a.node, run: hashed(CFG.graph, p.join("&")) };
      case "open_timeline":   /* _TIMELINE_NOTES.md 3절: #y= #type= #lane= #item= */
        if (a.item != null) { if (!ID.test(String(a.item))) return null; p.push("item=" + encodeURIComponent(a.item)); }
        else {
          if (a.year != null) { v = +a.year; if (!(v >= 1990 && v <= 2100 && v % 1 === 0)) return null; p.push("y=" + v); }
          if (a.type != null) { if (!/^(all|(paper|patent|sw|project|article|portfolio|activity)(,(paper|patent|sw|project|article|portfolio|activity))*)$/.test(a.type)) return null; p.push("type=" + a.type); }
          if (a.lane != null) { if (!/^(llm|ts|conv|radar|kg|sys)$/.test(a.lane)) return null; p.push("lane=" + a.lane); }
          if (!p.length) return null;
        }
        return { d: p.join(" ").replace(/=/g, " "), run: hashed(CFG.timeline, p.join("&")) };
      case "filter_articles": case "filter_portfolio":
        var ar = n === "filter_articles", f = cat(ar ? ART : PF, a.category), b;
        if (!f) return null;
        b = chip(ar ? "#boardFilter" : "#pfFilter", f);
        if (b) return { d: b.textContent, auto: 1, run: function () { b.click(); } };   /* 같은 페이지면 칩 클릭 */
        return { d: a.category, run: go(pu(ROOT + LP + (ar ? "articles" : "portfolio") + ".html" + (f === "__all" ? "" : "?cat=" + encodeURIComponent(f.replace(/^__/, ""))))) };
      case "search_site":
        v = String(a.query || "").trim().slice(0, 80);
        return v && { d: v, run: function () { search(v); } };
      case "set_theme":
        return /^(light|dark|toggle)$/.test(a.theme) && { d: a.theme, run: function () { theme(a.theme); } };
      case "switch_lang":
        if (!/^(ko|en)$/.test(a.lang) || a.lang === (EN ? "en" : "ko")) return null;
        t = D.querySelector('link[rel="alternate"][hreflang="' + a.lang + '"]') || D.querySelector(".tb-lang-link");
        return (u = t && site(t.getAttribute("href"))) && { d: a.lang.toUpperCase(), run: go(u) };
      case "scroll_to":
        t = ID.test(a.anchor || "") && D.getElementById(a.anchor);
        return t && !t.closest(".aia") && { d: "#" + a.anchor, run: function () {
          t.scrollIntoView({ behavior: mq("(prefers-reduced-motion: reduce)") ? "auto" : "smooth", block: "start" });
          if (!t.hasAttribute("tabindex")) t.setAttribute("tabindex", "-1");
          if (mq("(max-width: 640px)")) open(false, true);
          setTimeout(function () { try { t.focus({ preventScroll: true }); } catch (e) {} }, 400);
        } };
      case "copy_citation":
        u = a.path ? site(a.path) : pu(location.href.split("#")[0]);
        if (!u) return null;
        var url = a.path ? prod(u) : ((D.querySelector('link[rel="canonical"]') || {}).href || prod(u));
        var ti = String(a.title || (a.path ? "" : D.title)).replace(/\s+/g, " ").slice(0, 200);
        var tx = !ti ? url : a.format === "markdown" ? "[" + ti + "](" + url + ")" : ti + ". " + url;
        return { d: (ti || url).slice(0, 40), run: function () { copy(tx); } };
    }
    return null;
  }
  function theme(t) {
    var cur = H.getAttribute("data-theme") === "dark" ? "dark" : "light", want = t === "toggle" ? (cur === "dark" ? "light" : "dark") : t, b;
    if (want === cur) return;
    if ((b = D.getElementById("themeToggle"))) b.click();
    else { H.setAttribute("data-theme", want); try { localStorage.setItem("dpark-theme", want); } catch (e) {} }
  }
  function copy(t) {
    function ok() { say(T.copied + t); toast(T.copied + t); }
    function fb() { var a = el("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; D.body.appendChild(a); a.select(); try { if (D.execCommand("copy")) ok(); } catch (e) {} a.remove(); }
    if (navigator.clipboard && W.isSecureContext) navigator.clipboard.writeText(t).then(ok, fb); else fb();
  }
  function run(a) { try { a.run(); if (a.n !== "copy_citation") say(T.done + a.label); } catch (e) {} }
  function acts(b, calls, restoring) {
    var row = null, bad = 0, seen = {}, out = [];
    calls.forEach(function (c) {
      var args = c.args;
      if (typeof args === "string") try { args = args ? JSON.parse(args) : {}; } catch (e) { args = null; }
      var key = c.name + JSON.stringify(args);
      if (out.length >= 5 || seen[key]) return; seen[key] = 1;
      var a = args && typeof args === "object" && T.a.hasOwnProperty(c.name) ? vet(c.name, args) : null;
      if (!a) { bad++; return; }
      a.n = c.name; a.label = T.a[c.name] + (a.d ? " · " + a.d : "");
      out.push({ name: c.name, args: args });
      if (!restoring && (AUTO[c.name] || a.auto)) { run(a); note(b, T.done + a.label); return; }
      if (!row) { row = el("div", "aia-acts"); b.appendChild(row); }
      var btn = el("button", "aia-act"); btn.type = "button"; btn.setAttribute("data-k", "act"); btn._a = a; btn.textContent = "▶ " + a.label;
      row.appendChild(btn);
    });
    if (bad && !restoring) note(b, T.bad);
    return out;
  }

  /* ---------- search_site: 목록 페이지 제목 검색(로컬, 지연 로드) ---------- */
  var idx = null;
  function search(q) {
    var b = bot(); b._b.textContent = T.wait;
    var pages = ["articles.html", "works.html", "portfolio.html"].map(function (p) { return ROOT + LP + p; });
    (idx ? Promise.resolve(idx) : Promise.all(pages.map(function (p) {
      return fetch(p, { credentials: "same-origin" }).then(function (r) { return r.ok ? r.text() : ""; }, function () { return ""; }).then(function (h) {
        var r = [], d = new DOMParser().parseFromString(h.slice(0, 1500000), "text/html");
        d.querySelectorAll('main a[href*="articles/"],main a[href*="works/"],section a[href*="articles/"],section a[href*="works/"]').forEach(function (a) {
          if (a.closest(".ticker,.site-footer,.topbar,nav")) return;
          var tt = ((a.querySelector("h3,h4") || a).textContent || "").replace(/\s+/g, " ").trim(), h0 = pu(a.getAttribute("href"), p), u = h0 && site(h0.href);
          if (u && tt.length > 3 && tt.length < 200 && !/^(상세|Details?|원문)/.test(tt)) r.push({ t: tt, u: u.href });
        });
        return r;
      });
    })).then(function (all) {
      var s = {}; [].concat.apply([], all).forEach(function (x) { if (!s[x.u] || s[x.u].t.length < x.t.length) s[x.u] = x; });
      return (idx = Object.keys(s).map(function (k) { return s[k]; }));
    })).then(function (list) {
      var k = q.toLowerCase().split(/\s+/).filter(Boolean);
      var hit = list.map(function (x) { var l = x.t.toLowerCase(), n = 0; k.forEach(function (w) { if (l.indexOf(w) >= 0) n++; }); return { x: x, n: n }; })
        .filter(function (h) { return h.n; }).sort(function (a, c) { return c.n - a.n; }).slice(0, 8);
      if (!hit.length) { b._b.textContent = T.none; return; }
      b._b.innerHTML = "<p>" + esc(fmt(T.res, q)) + "</p><ul>" + hit.map(function (h) { return '<li><a href="' + esc(h.x.u) + '">' + esc(h.x.t) + "</a></li>"; }).join("") + "</ul>";
      say(fmt(T.res, q) + " " + hit.length); end();
    });
  }

  /* ---------- 출처 칩: 답변 속 사이트 내부 링크 + 선택 확장 citations ---------- */
  function cites(text, extra) {
    var out = [], seen = {}, re = /\[([^\]\n]{1,200})\]\(([^)\s]{1,400})\)|https?:\/\/(?:www\.)?daeseungpark\.com[^\s<>()"']*/g, m;
    function add(t, h) {
      var u = site(h), k; if (!u || out.length >= 6 || seen[k = u.pathname + u.search]) return;
      seen[k] = 1; out.push({ t: String(t || decodeURI(u.pathname.slice(ROOT_PATH.length)) || "/").slice(0, 80), u: u.href });
    }
    while ((m = re.exec(text))) add(m[1], m[2] || m[0]);
    (extra || []).forEach(function (c) { if (typeof c === "string") add(null, c); else if (c) add(c.title, c.url || c.path); });
    return out;
  }
  function fin(b, text, cs, calls, restoring) {
    b._b.innerHTML = md(text); bind(b._b);
    var bad = MKbad;
    if (cs.length) {
      var r = el("div", "aia-cites", '<span class="aia-cl">' + esc(T.src) + "</span>");
      cs.forEach(function (c) { var a = el("a", "aia-cite"); a.href = c.u; a.textContent = c.t; r.appendChild(a); });
      b.appendChild(r);
    }
    if (bad && !restoring) note(b, T.bad);
    return acts(b, calls, restoring);
  }

  /* ---------- 전송 ---------- */
  function reset() { if (ctl) ctl.abort(); chat.m = []; chat.sid = sid(); save(); paintAll(); input.focus(); }
  function send(text) {
    text = String(text || "").trim();
    if (!text || busy || !panel) return;
    if (text.length > CFG.maxChars) return toast(fmt(T.long, CFG.maxChars));
    var now = Date.now();
    sent = sent.filter(function (t) { return now - t < 600000; });
    if (sent.length && now - sent[sent.length - 1] < CFG.cooldown) return toast(T.slow);
    if (sent.length >= 20) return toast(T.many);
    sent.push(now);
    var sg0 = log.querySelector(".aia-sug"); if (sg0) sg0.remove();
    input.value = ""; grow();
    var hist = chat.m.slice(-(CFG.maxTurns * 2 - 1)).map(function (m) { return { role: m.r === "u" ? "user" : "assistant", content: String(m.t || "").slice(0, CFG.maxChars) || "…" }; });
    if (hist.length && hist[0].role !== "user") hist.shift();
    chat.m.push({ r: "u", t: text }); save(); me(text);
    var b = bot(); b._b.innerHTML = '<p class="aia-wait">' + esc(T.wait) + "</p>"; end();
    busy = true; sendB.hidden = true; stopB.hidden = false; panel.setAttribute("aria-busy", "true");
    var c = ctx();
    hist.push({ role: "user", content: text });
    stream(body({
        model: CFG.model, stream: true, lang: c.lang, messages: hist, max_tokens: CFG.maxTokens, user: chat.sid,
        metadata: { site: "daeseungpark.com", client: "ai-assist/" + VERSION, page_path: c.path, page_type: c.type, page_title: c.title, page_lang: c.lang, page_slug: c.slug, page_anchors: c.anchors.join(",").slice(0, 500) }
    }), b);
  }
  function body(o) { if (CFG.tools) { o.tools = TOOLS; o.tool_choice = "auto"; } return o; }

  /* ---------- OpenAI 호환 SSE 수신 (상한·방어 파싱) ---------- */
  function stream(body, b) {
    var c = ctl = new AbortController(), text = "", calls = [], extra = [], done = false, why = "", bytes = 0, raf = 0, timer;
    function arm(ms) { clearTimeout(timer); timer = setTimeout(function () { why = "timeout"; c.abort(); }, ms); }
    function paint() { raf = 0; if (b._b) { b._b.innerHTML = md(text.replace(/\[[^\]\n]{0,120}(\]\(action:[^)\n]*)?$/, "")) + '<span class="aia-cur" aria-hidden="true"></span>'; bind(b._b); end(); } }
    function on(data) {
      if (data === "[DONE]") { done = true; return; }
      var j; try { j = JSON.parse(data); } catch (e) { return; }
      if (!j || typeof j !== "object") return;
      if (j.error) throw { api: j.error, keep: 1 };
      if (Array.isArray(j.citations)) extra = extra.concat(j.citations.slice(0, 10));
      var ch = j.choices && j.choices[0]; if (!ch) return;
      var d = ch.delta || ch.message || {};
      if (typeof d.content === "string" && d.content) {
        text += d.content;
        if (text.length > 24000) { text = text.slice(0, 24000) + "\n\n" + T.cut; why = "cut"; c.abort(); }
        if (!raf) raf = setTimeout(paint, 50);
      }
      (Array.isArray(d.tool_calls) ? d.tool_calls : []).forEach(function (t) {
        var i = t.index != null ? +t.index : calls.length; if (!(i >= 0 && i < 8)) return;
        var o = calls[i] || (calls[i] = { name: "", args: "" }), f = t["function"] || {};
        if (f.name) o.name = String(f.name).slice(0, 40);
        if (typeof f.arguments === "string") o.args = (o.args + f.arguments).slice(0, 4000);
        else if (f.arguments && typeof f.arguments === "object") o.args = f.arguments;
      });
      if (ch.finish_reason) done = true;
    }
    arm(30000);
    fetch(BASE + "/v1/chat/completions", {
      method: "POST", mode: "cors", credentials: "omit", cache: "no-store", signal: c.signal,
      headers: { "Content-Type": "application/json", "Accept": "text/event-stream, application/json" }, body: JSON.stringify(body)
    }).then(function (r) {
      var ct = r.headers.get("content-type") || "";
      if (!r.ok) return r.text().then(function (x) {
        var j = null; try { j = JSON.parse(x.slice(0, 8192)); } catch (e) {}
        var ra = +(r.headers.get("retry-after") || j && j.error && j.error.retry_after || 0);
        if (r.status === 429) throw { api: { message: fmt(T.rate, Math.ceil(ra) || 30) }, keep: 1 };
        if (j && j.error) throw { api: j.error, keep: 1 };
        throw { down: 1 };
      });
      if (ct.indexOf("text/event-stream") < 0 || !r.body || !r.body.getReader)
        return r.text().then(function (x) { if (x.length > 262144) throw { down: 1 }; on(x); done = true; });
      var rd = r.body.getReader(), dec = new TextDecoder(), buf = "", ev = [];
      function pump() {
        return rd.read().then(function (s) {
          if (s.done) return;
          arm(45000);
          if ((bytes += s.value.length) > 1048576) { why = "cut"; c.abort(); return; }
          buf += dec.decode(s.value, { stream: true });
          var lines = buf.split(/\r?\n/); buf = lines.pop();
          if (buf.length > 262144) throw { down: 1 };
          lines.forEach(function (ln) {
            if (ln === "") { if (ev.length) { var x = ev.join("\n"); ev = []; on(x); } }
            else if (ln.slice(0, 5) === "data:") ev.push(ln.slice(5).replace(/^ /, ""));
          });
          return pump();
        });
      }
      return pump().then(function () { if (ev.length) on(ev.join("\n")); });
    }).then(function () {
      if (!done) throw { down: 1 };   /* [DONE]·finish_reason 없이 끊김 = 백엔드 사망 */
      fin2();
    }, function (e) {
      if (why === "cut") return fin2();
      if (e && e.name === "AbortError" && why !== "timeout") { text += (text ? "\n\n" : "") + T.stopped; return fin2(); }
      fin2(why === "timeout" ? { api: { message: "timeout" }, keep: 1 } : e && e.api ? e : { down: 1 });
    });
    function fin2(err) {
      clearTimeout(timer); clearTimeout(raf);
      if (ctl === c) ctl = null;
      busy = false;
      if (!panel) return;
      sendB.hidden = false; stopB.hidden = true; panel.removeAttribute("aria-busy");
      var list = calls.filter(function (x) { return x && x.name; }), cs = cites(text, extra), x = "";
      if (!text && !list.length && !err) text = "…";
      var a = fin(b, text, cs, list);
      if (err) { x = err.api ? T.err + String(err.api.message || err.api.code || "error").slice(0, 200) : T.down; note(b, x); }
      if (text || a.length) { chat.m.push({ r: "a", t: text, c: cs, a: a, x: x }); save(); }
      say(err ? x : T.ok + b._b.textContent.slice(0, 300));
      if (err && !err.keep) probe().then(function (ok) { if (!ok) setTimeout(off, 2500); });
    }
  }

  W.__aiAssist = {
    version: VERSION, tools: TOOLS, dev: DEV, rejectedDev: rejectedDev,
    base: function () { return BASE; },
    state: function () { return { active: active, checks: checks, backoff: st, open: !!(panel && !panel.hidden) }; }
  };
})();
