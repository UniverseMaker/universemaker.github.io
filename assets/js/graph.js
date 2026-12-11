/* D. PARK Journal — Knowledge Graph (graph.html · en/graph.html)  v108
   - 데이터: 페이지에 인라인된 <script type="application/json" id="graphData">
     (tools/build-graph.mjs 가 assets/data/graph-ko|en.json 과 같은 내용을 넣는다)
   - 목록 보기는 HTML 에 baked 되어 있고(비JS·크롤러), 이 스크립트는 그 위에
     보기 전환·검색·필터·카드·그래프(d3@7.9.0, 처음 그래프 보기로 갈 때만 로드)를 얹는다.
   - 딥링크: #node=<id|slug>&view=graph|list&q=<검색어>&types=paper,patent&rels=explain,output
   classic script, 외부 의존은 d3 하나. 테마는 CSS 변수로 자동 추종. */
(function () {
  "use strict";
  var dataEl = document.getElementById("graphData");
  var app = document.getElementById("gApp");
  if (!dataEl || !app) return;
  var G;
  try { G = JSON.parse(dataEl.textContent); } catch (e) { return; }

  var EN = G.lang === "en";
  var T = EN ? {
    detail: "Open detail page →", research: "See it in the project list →", profile: "Open profile →",
    ext: { doi: "DOI ↗", ieee: "IEEE Xplore ↗", patent: "Google Patents ↗", github: "GitHub ↗" },
    fieldNodes: function (n) { return n + " items in this field"; }, fields: "Fields", interests: "Fields & topics",
    pathsH: "Projects reached through evidence links", noPath: "No project is reached through evidence links, and none is invented.",
    close: "Close card", why: "Basis: ", more: function (n) { return "Show " + n + " more"; }, toList: "Show in list view →",
    noMatch: "No matching node", stat: function (n, l, e) { return n + " nodes · " + l + " links · " + e + " evidence"; },
    loading: "Loading the graph…", d3fail: "The graph library could not be loaded. The list view is shown instead.",
    liBtn: "Links", liBtnAria: function (t) { return "Show connections of " + t; },
    nodeAria: function (ty, t, n) { return ty + ": " + t + ", " + n + " links"; },
    solid: "Evidence link", dashed: "Field classification"
  } : {
    detail: "상세 페이지 →", research: "연구 과제 목록에서 보기 →", profile: "프로필 보기 →",
    ext: { doi: "DOI ↗", ieee: "IEEE Xplore ↗", patent: "Google Patents ↗", github: "GitHub ↗" },
    fieldNodes: function (n) { return "이 분야의 항목 " + n + "개"; }, fields: "분야", interests: "관심분야·주제",
    pathsH: "근거 연결로 이어지는 연구 과제", noPath: "근거 문구로 확인되는 연구 과제 연결이 없습니다. 연결을 지어내지 않습니다.",
    close: "카드 닫기", why: "근거: ", more: function (n) { return n + "개 더 보기"; }, toList: "목록 보기에서 보기 →",
    noMatch: "일치하는 노드가 없습니다", stat: function (n, l, e) { return "노드 " + n + " · 연결 " + l + " · 근거 " + e; },
    loading: "그래프를 불러오는 중…", d3fail: "그래프 라이브러리를 불러오지 못해 목록 보기로 표시합니다.",
    liBtn: "연결", liBtnAria: function (t) { return t + " 연결 보기"; },
    nodeAria: function (ty, t, n) { return ty + ": " + t + ", 연결 " + n + "개"; },
    solid: "근거 연결", dashed: "분야 분류"
  };

  var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var scriptEl = document.currentScript;
  var D3_SRC = (scriptEl && scriptEl.getAttribute("data-d3")) || "https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js";

  var $ = function (id) { return document.getElementById(id); };
  var toolbar = $("gToolbar"), stage = $("gStage"), svgEl = $("gSvg"), panel = $("gPanel"), intro = $("gIntro"),
    list = $("gList"), q = $("gQ"), res = $("gResults"), statEl = $("gStat"), vGraph = $("gViewGraph"), vList = $("gViewList");

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function dot(t) { return '<span class="g-dot" data-type="' + esc(t) + '" aria-hidden="true"></span>'; }

  /* ---------------- 모델 ---------------- */
  var nodes = G.nodes.map(function (n) { var o = {}; for (var k in n) o[k] = n[k]; return o; });
  var byId = {}, bySlug = {};
  nodes.forEach(function (n) {
    byId[n.id] = n; n.deg = 0;
    var s = n.id.indexOf(":") > -1 ? n.id.slice(n.id.indexOf(":") + 1) : n.id;
    if (!bySlug[s]) bySlug[s] = n.id;
  });
  var links = G.edges.map(function (e) { return { source: e.s, target: e.t, r: e.r, why: e.why }; });
  var adj = {};
  nodes.forEach(function (n) { adj[n.id] = []; });
  links.forEach(function (l) {
    adj[l.source].push({ n: l.target, l: l }); adj[l.target].push({ n: l.source, l: l });
    byId[l.source].deg++; byId[l.target].deg++;
  });
  var REL_EVID = {}; Object.keys(G.rels).forEach(function (r) { REL_EVID[r] = !!G.rels[r].evidence; });
  function resolve(id) { if (!id) return null; if (byId[id]) return id; if (bySlug[id]) return bySlug[id]; return null; }
  function sid(e) { return typeof e === "object" ? e.id : e; }

  /* ---------------- 상태 ---------------- */
  var hiddenT = {}, hiddenR = {}, selected = null, mode = "list", built = false, d3Failed = false, lastFocus = null;
  var stack = [];  // 카드 순서(최근이 앞)
  var lastHash = "";

  /* ---------------- 보기 전환 ---------------- */
  function wideDock() { return window.innerWidth >= 1024; }
  function updateFloat() {
    var float = mode === "list" || !wideDock();
    app.classList.toggle("is-float", float);
    panel.hidden = float ? stack.length === 0 : false;
    if (intro) intro.hidden = stack.length > 0;   // 카드가 열리면 소개 카드는 접는다(카드를 닫으면 다시 보임)
  }
  function setMode(m, opt) {
    opt = opt || {};
    if (m === "graph" && d3Failed) m = "list";
    mode = m;
    app.setAttribute("data-mode", m);
    vGraph.setAttribute("aria-pressed", m === "graph" ? "true" : "false");
    vList.setAttribute("aria-pressed", m === "list" ? "true" : "false");
    stage.hidden = m !== "graph";
    list.hidden = m === "graph";
    updateFloat();
    if (opt.user) { try { sessionStorage.setItem("dpark-graph-view", m); } catch (e) {} }
    if (m === "graph") ensureGraph();
    if (opt.write !== false) writeHash();
  }
  vGraph.addEventListener("click", function () { setMode("graph", { user: true }); });
  vList.addEventListener("click", function () { setMode("list", { user: true }); });
  window.addEventListener("resize", function () { updateFloat(); });

  /* ---------------- 해시(딥링크) ---------------- */
  function parseHash() {
    var o = {}, h = location.hash.replace(/^#/, "");
    if (!h || h.indexOf(":~:") === 0) return o;
    h.split("&").forEach(function (p) {
      var i = p.indexOf("="); if (i < 1) return;
      var v = p.slice(i + 1);
      try { v = decodeURIComponent(v.replace(/\+/g, " ")); } catch (e) {}
      o[p.slice(0, i)] = v;
    });
    return o;
  }
  function writeHash() {
    var parts = [];
    if (selected) parts.push("node=" + encodeURIComponent(selected.id).replace(/%3A/gi, ":"));
    parts.push("view=" + mode);
    var h = "#" + parts.join("&");
    if (h === location.hash) { lastHash = h; return; }
    try { history.replaceState(null, "", location.pathname + location.search + h); } catch (e) {}
    lastHash = location.hash;
  }
  function applyHash(first) {
    var p = parseHash();
    if (p.types) {
      var keep = {}; p.types.split(",").forEach(function (t) { keep[t.trim()] = 1; });
      Object.keys(G.types).forEach(function (t) { if (t !== "person" && t !== "field") hiddenT[t] = !keep[t]; });
      syncChips();
    }
    if (p.rels) {
      var keepR = {}; p.rels.split(",").forEach(function (t) { keepR[t.trim()] = 1; });
      Object.keys(G.rels).forEach(function (r) { hiddenR[r] = !keepR[r]; });
      syncChips();
    }
    if (p.view === "graph" || p.view === "list") setMode(p.view, { write: false });
    else if (first) setMode(initialMode(), { write: false });
    if (p.q != null && p.q !== "") { q.value = p.q; doSearch(false); }
    var id = resolve(p.node);
    if (id) select(id, { scroll: true });
    else applyVis();
    lastHash = location.hash;
  }
  window.addEventListener("hashchange", function () {
    if (location.hash === lastHash) return;
    var p = parseHash();
    if (!p.node && !p.view && !p.q && !p.types && !p.rels) return; // 스킵 링크(#content) 등은 무시
    applyHash(false);
  });
  function initialMode() {
    var pref = null; try { pref = sessionStorage.getItem("dpark-graph-view"); } catch (e) {}
    if (pref === "graph" || pref === "list") return pref;
    return (window.innerWidth >= 768 && !reduce) ? "graph" : "list";
  }

  /* ---------------- 필터 칩 ---------------- */
  var typeChips = $("gTypeChips"), relChips = $("gRelChips");
  ["paper", "patent", "sw", "project", "portfolio", "article"].forEach(function (t) {
    var c = nodes.filter(function (n) { return n.type === t; }).length;
    if (!c) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "pf-chip"; b.setAttribute("aria-pressed", "true"); b.setAttribute("data-t", t);
    b.innerHTML = dot(t) + esc(G.types[t]) + ' <span class="n">' + c + "</span>";
    b.addEventListener("click", function () { hiddenT[t] = !hiddenT[t]; syncChips(); applyVis(); });
    typeChips.appendChild(b);
  });
  ["explain", "output", "related", "field"].forEach(function (r) {
    var c = links.filter(function (l) { return l.r === r; }).length;
    var b = document.createElement("button");
    b.type = "button"; b.className = "pf-chip"; b.setAttribute("aria-pressed", "true"); b.setAttribute("data-r", r);
    b.innerHTML = '<span class="ln ' + r + '" aria-hidden="true"></span>' + esc(G.rels[r].label) + ' <span class="n">' + c + "</span>";
    b.addEventListener("click", function () { hiddenR[r] = !hiddenR[r]; syncChips(); applyVis(); });
    relChips.appendChild(b);
  });
  function syncChips() {
    typeChips.querySelectorAll("[data-t]").forEach(function (b) { b.setAttribute("aria-pressed", hiddenT[b.getAttribute("data-t")] ? "false" : "true"); });
    relChips.querySelectorAll("[data-r]").forEach(function (b) { b.setAttribute("aria-pressed", hiddenR[b.getAttribute("data-r")] ? "false" : "true"); });
  }
  function nodeVisible(n) { return !hiddenT[n.type]; }
  function linkVisible(l) {
    var s = byId[sid(l.source)], t = byId[sid(l.target)];
    return !hiddenR[l.r] && nodeVisible(s) && nodeVisible(t);
  }
  function applyVis() {
    list.querySelectorAll("li[data-node]").forEach(function (li) {
      li.style.display = hiddenT[li.getAttribute("data-type")] ? "none" : "";
    });
    if (built) {
      nodeSel.style("display", function (d) { return nodeVisible(d) ? null : "none"; });
      if (nodeSel.filter(function (d) { return !nodeVisible(d) && this.getAttribute("tabindex") === "0"; }).size()) rove(byId.me);
      linkSel.style("display", function (d) { return linkVisible(d) ? null : "none"; });
      placeLabels();
    }
    updStat();
  }
  function updStat() {
    var nv = nodes.filter(nodeVisible).length;
    var lv = links.filter(linkVisible);
    statEl.textContent = T.stat(nv, lv.length, lv.filter(function (l) { return REL_EVID[l.r]; }).length);
  }

  /* ---------------- 범례(소개 카드) ---------------- */
  (function legend() {
    var lg = $("gLegend"); if (!lg) return;
    var h = "";
    ["person", "field", "paper", "patent", "sw", "project", "portfolio", "article"].forEach(function (t) {
      if (nodes.some(function (n) { return n.type === t; })) h += "<span>" + dot(t) + esc(G.types[t]) + "</span>";
    });
    h += '<span><svg width="22" height="6" aria-hidden="true"><line x1="0" y1="3" x2="22" y2="3" stroke="currentColor" stroke-width="2"/></svg>' + esc(T.solid) + "</span>";
    h += '<span><svg width="22" height="6" aria-hidden="true"><line x1="0" y1="3" x2="22" y2="3" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/></svg>' + esc(T.dashed) + "</span>";
    lg.innerHTML = h;
  })();

  /* ---------------- 목록 보강(연결 보기 버튼) ---------------- */
  list.querySelectorAll("li[data-node]").forEach(function (li) {
    var id = li.getAttribute("data-node"), n = byId[id]; if (!n) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "g-li-btn"; b.textContent = T.liBtn;
    b.setAttribute("aria-label", T.liBtnAria(n.title));
    b.addEventListener("click", function () { lastFocus = b; select(id, { focus: true }); });
    li.appendChild(b);
  });
  function markList(id) {
    list.querySelectorAll("li.is-hit").forEach(function (li) { li.classList.remove("is-hit"); });
    if (!id) return null;
    var first = null;
    list.querySelectorAll('li[data-node="' + cssEsc(id) + '"]').forEach(function (li) { li.classList.add("is-hit"); if (!first) first = li; });
    return first;
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, "\\$&"); }
  function openInList(id, scroll) {
    var n = byId[id]; if (!n) return;
    var target = null;
    if (n.type === "field") target = list.querySelector('details[data-node="' + cssEsc(id) + '"]');
    else { var li = markList(id); target = li ? li.closest("details") : null; if (li && scroll) target = li; }
    var det = target && (target.tagName === "DETAILS" ? target : target.closest("details"));
    if (det) det.open = true;
    if (scroll && target) target.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }

  /* ---------------- 카드 ---------------- */
  function linkBlock(d) {
    var lk = [];
    if (d.url) {
      var label = d.type === "project" ? T.research : d.type === "person" ? T.profile : T.detail;
      lk.push('<a href="' + esc(d.url) + '">' + esc(label) + "</a>");
    }
    (d.ext || []).forEach(function (x) { lk.push('<a href="' + esc(x.href) + '" target="_blank" rel="noopener">' + esc(T.ext[x.kind] || "↗") + "</a>"); });
    return lk.length ? '<div class="g-links">' + lk.join("") + "</div>" : "";
  }
  function itemBtn(n, why) {
    return '<li><button type="button" data-go="' + esc(n.id) + '">' + dot(n.type) + "<span>" + esc(n.title) +
      ' <small class="g-li-type">· ' + esc(G.types[n.type]) + "</small>" + (why ? '<span class="g-why">' + esc(T.why + why) + "</span>" : "") + "</span></button></li>";
  }
  var ORDER = ["paper", "patent", "sw", "project", "portfolio", "article"];
  function cardHtml(d) {
    var groups = {};
    adj[d.id].forEach(function (a) { (groups[a.l.r] = groups[a.l.r] || []).push(a); });
    var h = '<button class="g-x" type="button" aria-label="' + esc(T.close) + '">×</button>';
    h += '<div class="g-ty">' + dot(d.type) + esc(G.types[d.type]) + (d.sub ? " · " + esc(d.sub) : "") + "</div>";
    h += '<h3 tabindex="-1">' + esc(d.title) + "</h3>";
    if (d.titleEn) h += '<p class="g-alt" lang="en">' + esc(d.titleEn) + "</p>";
    if (d.meta && d.type !== "field") h += '<p class="g-meta">' + esc(d.meta) + "</p>";
    if (d.type === "field" && d.meta) h += '<p class="g-meta">' + esc(d.meta) + "</p>";
    if (d.summary) h += '<p class="g-sum">' + esc(d.summary) + "</p>";
    h += linkBlock(d);
    if (groups.field) {
      var fs = groups.field.map(function (a) { return byId[a.n]; });
      if (d.type === "field") {
        var mem = fs.filter(function (n) { return n.type !== "person"; }).sort(function (a, b) {
          return ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || String(b.date || "").localeCompare(String(a.date || ""));
        });
        var cnt = {}; mem.forEach(function (n) { cnt[n.type] = (cnt[n.type] || 0) + 1; });
        h += "<h4>" + esc(T.fieldNodes(mem.length)) + "</h4>";
        h += '<p class="g-meta">' + Object.keys(cnt).map(function (t) { return esc(G.types[t]) + " " + cnt[t]; }).join(" · ") + "</p>";
        h += '<ul class="g-mem">' + mem.slice(0, 10).map(function (n) { return itemBtn(n); }).join("") + "</ul>";
        if (mem.length > 10) h += '<button type="button" class="g-more" data-more="' + esc(d.id) + '">' + esc(T.more(mem.length - 10)) + "</button>";
        h += '<p><button type="button" class="g-more" data-list="' + esc(d.id) + '">' + esc(T.toList) + "</button></p>";
      } else {
        h += "<h4>" + esc(d.type === "person" ? T.interests : T.fields) + "</h4>";
        h += '<div class="g-fieldrow">' + fs.map(function (n) {
          var why = groups.field.filter(function (a) { return a.n === n.id; })[0];
          return '<button type="button" data-go="' + esc(n.id) + '" title="' + esc(why ? T.why + why.l.why : "") + '">' + esc(n.label) + "</button>";
        }).join("") + "</div>";
      }
    }
    ["explain", "output", "related"].forEach(function (r) {
      if (!groups[r]) return;
      h += "<h4>" + esc(G.rels[r].label) + "</h4><ul>" + groups[r].map(function (a) { return itemBtn(byId[a.n], a.l.why); }).join("") + "</ul>";
    });
    if (d.type !== "field" && d.type !== "person" && d.type !== "project") {
      var ps = projectPaths(d.id);
      if (ps.length) {
        h += "<h4>" + esc(T.pathsH) + '</h4><ul class="g-paths">' + ps.slice(0, 4).map(function (p) {
          return '<li><button type="button" data-path="' + esc(p.join("|")) + '">' + p.map(function (id, i) {
            var n = byId[id];
            return (i ? '<span class="g-arrow" aria-hidden="true">→</span>' : "") + dot(n.type) + esc(String(n.label).slice(0, 22));
          }).join(" ") + "</button></li>";
        }).join("") + "</ul>";
      } else if (d.type !== "article") {
        h += '<p class="g-none">' + esc(T.noPath) + "</p>";
      }
    }
    return h;
  }
  function pushCard(d, opt) {
    var ex = panel.querySelector('.g-card[data-id="' + cssEsc(d.id) + '"]');
    if (ex) ex.remove();
    stack = stack.filter(function (x) { return x !== d.id; });
    var c = document.createElement("article");
    c.className = "g-card"; c.setAttribute("data-id", d.id);
    c.setAttribute("aria-label", G.types[d.type] + ": " + d.title);
    c.innerHTML = cardHtml(d);
    var after = intro && intro.parentNode === panel ? intro.nextSibling : panel.firstChild;
    panel.insertBefore(c, after);
    stack.unshift(d.id);
    var max = app.classList.contains("is-float") ? 2 : 4;
    while (stack.length > max) {
      var old = stack.pop();
      var oe = panel.querySelector('.g-card[data-id="' + cssEsc(old) + '"]'); if (oe) oe.remove();
    }
    updateFloat();
    panel.scrollTop = 0;
    if (opt && opt.focus) { var hd = c.querySelector("h3"); if (hd) hd.focus({ preventScroll: true }); }
  }
  function closeCard(id) {
    var c = panel.querySelector('.g-card[data-id="' + cssEsc(id) + '"]');
    if (c) c.remove();
    stack = stack.filter(function (x) { return x !== id; });
    if (stack.length) { selected = byId[stack[0]]; focusOn(selected, true); markList(selected.id); }
    else { selected = null; clearFocus(); markList(null); }
    updateFloat();
    writeHash();
  }
  panel.addEventListener("click", function (e) {
    var x = e.target.closest(".g-x");
    if (x) {
      var card = x.closest(".g-card"); var id = card.getAttribute("data-id");
      closeCard(id);
      if (lastFocus && document.body.contains(lastFocus)) { try { lastFocus.focus(); } catch (er) {} }
      else if (panel.querySelector(".g-card h3")) panel.querySelector(".g-card h3").focus();
      return;
    }
    var g = e.target.closest("[data-go]"); if (g) { select(g.getAttribute("data-go"), { focus: true }); return; }
    var mo = e.target.closest("[data-more]");
    if (mo) {
      var f = byId[mo.getAttribute("data-more")];
      var mem = adj[f.id].filter(function (a) { return a.l.r === "field"; }).map(function (a) { return byId[a.n]; }).filter(function (n) { return n.type !== "person"; })
        .sort(function (a, b) { return ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || String(b.date || "").localeCompare(String(a.date || "")); });
      mo.previousElementSibling.innerHTML = mem.map(function (n) { return itemBtn(n); }).join("");
      mo.remove(); return;
    }
    var li = e.target.closest("[data-list]");
    if (li) { var fid = li.getAttribute("data-list"); setMode("list", { user: true }); openInList(fid, true); return; }
    var p = e.target.closest("[data-path]");
    if (p) { var path = p.getAttribute("data-path").split("|"); focusOn(byId[path[0]], true, path); }
  });
  panel.addEventListener("mouseover", function (e) {
    var p = e.target.closest("[data-path]");
    if (p && selected) focusOn(selected, true, p.getAttribute("data-path").split("|"));
  });

  function evidenceNbrs(id) { return adj[id].filter(function (a) { return REL_EVID[a.l.r]; }); }
  function projectPaths(id) {  // 근거 연결만 따라 3단계 안에 닿는 연구 과제
    var out = [], seen = {}; seen[id] = 1; var queue = [[id]];
    while (queue.length) {
      var p = queue.shift(), last = p[p.length - 1];
      if (p.length > 4) continue;
      evidenceNbrs(last).forEach(function (a) {
        if (seen[a.n]) return; seen[a.n] = 1;
        var np = p.concat(a.n);
        if (byId[a.n].type === "project") out.push(np); else queue.push(np);
      });
    }
    return out;
  }

  /* ---------------- 선택 ---------------- */
  function select(id, opt) {
    opt = opt || {};
    id = resolve(id); if (!id) return;
    var d = byId[id];
    if (hiddenT[d.type]) { hiddenT[d.type] = false; syncChips(); applyVis(); }
    if (!opt.focus && !lastFocus) lastFocus = document.activeElement;
    selected = d;
    pushCard(d, opt);
    markList(id);
    if (built) { focusOn(d, true); if (!opt.noZoom) centerOn(d); }
    else if (mode === "graph") pendingCenter = id;
    if (mode === "list" && opt.scroll) openInList(id, true);
    writeHash();
  }

  /* ---------------- 검색 ---------------- */
  var act = -1, cur = [];
  function score(n, v) {
    var t = (n.title || "").toLowerCase(), l = (n.label || "").toLowerCase();
    if (l.indexOf(v) === 0 || t.indexOf(v) === 0) return 4;
    if (t.indexOf(v) > -1 || l.indexOf(v) > -1) return 3;
    if (((n.titleEn || "") + " " + (n.meta || "") + " " + (n.sub || "")).toLowerCase().indexOf(v) > -1) return 2;
    if ((n.summary || "").toLowerCase().indexOf(v) > -1) return 1;
    return 0;
  }
  function closeResults() { res.hidden = true; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); }
  function doSearch(open) {
    var v = q.value.trim().toLowerCase();
    if (!v) { closeResults(); cur = []; highlightSearch(); return; }
    cur = nodes.map(function (n) { return { n: n, s: score(n, v) }; }).filter(function (x) { return x.s > 0; })
      .sort(function (a, b) { return b.s - a.s || b.n.deg - a.n.deg; }).slice(0, 10).map(function (x) { return x.n; });
    act = cur.length ? 0 : -1;
    res.innerHTML = cur.length ? cur.map(function (n, i) {
      return '<li role="option" id="gOpt' + i + '" aria-selected="' + (i === act) + '"><button type="button" tabindex="-1" class="' + (i === act ? "on" : "") +
        '" data-go="' + esc(n.id) + '">' + dot(n.type) + "<span>" + esc(n.title) + " <small>· " + esc(G.types[n.type]) + "</small></span></button></li>";
    }).join("") : '<li class="g-empty" role="option" aria-disabled="true">' + esc(T.noMatch) + "</li>";
    if (open !== false) { res.hidden = false; q.setAttribute("aria-expanded", "true"); }
    if (act > -1) q.setAttribute("aria-activedescendant", "gOpt" + act); else q.removeAttribute("aria-activedescendant");
    highlightSearch();
  }
  function moveAct(dir) {
    if (!cur.length) return;
    act = (act + dir + cur.length) % cur.length;
    res.querySelectorAll("li[role=option]").forEach(function (li, i) {
      li.setAttribute("aria-selected", i === act ? "true" : "false");
      var b = li.querySelector("button"); if (b) b.classList.toggle("on", i === act);
      if (i === act) li.scrollIntoView({ block: "nearest" });
    });
    q.setAttribute("aria-activedescendant", "gOpt" + act);
  }
  q.addEventListener("input", function () { doSearch(true); });
  q.addEventListener("focus", function () { if (q.value.trim()) doSearch(true); });
  q.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") { e.preventDefault(); if (res.hidden) doSearch(true); else moveAct(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); moveAct(-1); }
    else if (e.key === "Enter") { if (act > -1 && cur[act]) { e.preventDefault(); lastFocus = q; select(cur[act].id, { focus: true, scroll: true }); closeResults(); } }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!res.hidden) closeResults(); else { q.value = ""; doSearch(false); } }
    else if (e.key === "Tab") closeResults();
  });
  res.addEventListener("mousedown", function (e) { e.preventDefault(); });
  res.addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]");
    if (b) { lastFocus = q; select(b.getAttribute("data-go"), { focus: true, scroll: true }); closeResults(); }
  });
  document.addEventListener("click", function (e) { if (!e.target.closest(".g-search")) closeResults(); });
  document.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(tag) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); q.focus(); return; }
    if (e.key === "Escape") {
      var nav = document.getElementById("mobileNav");
      if (nav && nav.classList.contains("open")) return;          // 메뉴 드로어는 main.js 가 닫는다
      if (e.defaultPrevented) return;
      if (stack.length) {
        e.preventDefault();
        closeCard(stack[0]);
        if (lastFocus && document.body.contains(lastFocus)) { try { lastFocus.focus(); } catch (er) {} lastFocus = null; }
      }
    }
  });

  /* ============================================================
     그래프(d3)
     ============================================================ */
  var svg, gZoom, gL, gN, gT, zoom, sim, nodeSel, linkSel, labelSel, userZoomed = false, pendingCenter = null, emph = {};
  function hasField(n) { return n.type === "person" || n.type === "field" || adj[n.id].some(function (a) { return a.l.r === "field"; }); }
  function radius(n) { return n.type === "person" ? 20 : n.type === "field" ? 13 : Math.min(10.5, 5 + Math.sqrt(n.deg) * 1.4); }
  function labelText(n) {
    var t = n.label || n.title;
    if (n.type === "field" || n.type === "person") return t;
    return t.length > 24 ? t.slice(0, 23) + "…" : t;
  }
  function ensureGraph() {
    if (built) { afterShow(); return; }
    if (window.d3 && window.d3.forceSimulation) { build(); return; }
    if (ensureGraph.loading) return;
    ensureGraph.loading = true;
    var ld = document.createElement("div"); ld.className = "g-loading"; ld.id = "gLoading"; ld.textContent = T.loading;
    stage.appendChild(ld);
    var s = document.createElement("script");
    s.src = D3_SRC; s.async = true; s.crossOrigin = "anonymous";
    s.onload = function () { var l = $("gLoading"); if (l) l.remove(); if (window.d3) build(); else fail(); };
    s.onerror = fail;
    document.head.appendChild(s);
    function fail() {
      var l = $("gLoading"); if (l) l.remove();
      d3Failed = true; vGraph.disabled = true;
      var n = document.createElement("p"); n.className = "g-note"; n.setAttribute("role", "status"); n.textContent = T.d3fail;
      app.insertBefore(n, app.querySelector(".g-body"));
      setMode("list");
    }
  }
  function afterShow() {
    // 숨겨졌다 다시 보일 때 크기 갱신
    requestAnimationFrame(function () { measureLabels(); if (!userZoomed) fit(false); placeLabels(); });
  }
  // 재현 가능한 초기 배치를 위한 고정 시드 난수
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

  function build() {
    built = true;
    var d3 = window.d3;
    var r0 = stage.getBoundingClientRect(), W = r0.width || 800, H = r0.height || 600;
    svg = d3.select(svgEl);
    gZoom = svg.append("g");
    gL = gZoom.append("g").attr("class", "g-links");
    gN = gZoom.append("g").attr("class", "g-nodes");
    gT = svg.append("g").attr("class", "g-labels").attr("aria-hidden", "true");

    var fields = nodes.filter(function (n) { return n.type === "field"; });
    var R0 = 260;
    fields.forEach(function (f, i) { var a = i / fields.length * Math.PI * 2 - Math.PI / 2; f.x = Math.cos(a) * R0 * 1.25; f.y = Math.sin(a) * R0; });
    var me = byId.me; if (me) { me.x = 0; me.y = 0; me.fx = 0; me.fy = 0; }
    nodes.forEach(function (n) {
      if (n.x != null) return;
      var f = adj[n.id].map(function (a) { return byId[a.n]; }).filter(function (m) { return m.type === "field"; })[0];
      var base = f || me || { x: 0, y: 0 };
      n.x = base.x * (f ? 1.25 : 1) + (rnd() - .5) * 90; n.y = base.y * (f ? 1.2 : 1) + (rnd() - .5) * 90;
    });

    linkSel = gL.selectAll("line").data(links).join("line").attr("class", function (d) { return d.r; });
    nodeSel = gN.selectAll("g").data(nodes, function (d) { return d.id; }).join("g")
      .attr("class", function (d) { return "nd t-" + d.type; })
      .attr("data-id", function (d) { return d.id; })
      .attr("tabindex", function (d) { return d.id === "me" ? 0 : -1; })   /* 로빙 tabindex: 그래프 전체가 탭 정지점 1개, 노드 사이는 화살표 */
      .attr("role", "button")
      .attr("aria-label", function (d) { return T.nodeAria(G.types[d.type], d.title, d.deg); });
    nodeSel.append("circle").attr("class", "ring").attr("r", function (d) { return radius(d) + 4; });
    nodeSel.append("circle").attr("class", "c").attr("r", radius);
    nodeSel.append("title").text(function (d) { return d.title; });
    labelSel = gT.selectAll("text").data(nodes, function (d) { return d.id; }).join("text")
      .attr("class", function (d) { return "t-" + d.type; }).text(labelText);
    measureLabels();

    nodeSel
      .on("mouseenter", function (ev, d) { if (!selected) focusOn(d, false); })
      .on("mouseleave", function () { if (!selected) { clearFocus(); } else focusOn(selected, true); })
      .on("click", function (ev, d) { ev.stopPropagation(); lastFocus = this; select(d.id, { noZoom: true }); })
      .on("keydown", function (ev, d) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); lastFocus = this; select(d.id, { focus: true }); return; }
        var k = ev.key, st = /^Arrow(Right|Down)$/.test(k) ? 1 : /^Arrow(Left|Up)$/.test(k) ? -1 : 0;
        if (!st && k !== "Home" && k !== "End") return;
        ev.preventDefault();
        var vis = nodes.filter(nodeVisible), i = vis.indexOf(d);
        rove(k === "Home" ? vis[0] : k === "End" ? vis[vis.length - 1] : vis[(i + st + vis.length) % vis.length], true);
      })
      .on("focus", function (ev, d) { rove(d); if (!selected) focusOn(d, false); })
      .on("blur", function () { if (!selected) clearFocus(); });
    svg.on("click", function () { if (selected) { selected = null; clearFocus(); markList(null); writeHash(); } });

    nodeSel.call(d3.drag()
      .on("start", function (ev, d) { if (!ev.active && !reduce) sim.alphaTarget(.15).restart(); d.fx = d.x; d.fy = d.y; })
      .on("drag", function (ev, d) { d.fx = ev.x; d.fy = ev.y; if (reduce) { d.x = ev.x; d.y = ev.y; tick(); } })
      .on("end", function (ev, d) { if (!ev.active) sim.alphaTarget(0); if (d.id !== "me") { d.fx = null; d.fy = null; } }));

    zoom = d3.zoom().scaleExtent([.25, 4]).on("zoom", function (ev) {
      gZoom.attr("transform", ev.transform);
      if (ev.sourceEvent) userZoomed = true;
      placeLabels();
    });
    svg.call(zoom).on("dblclick.zoom", null);

    sim = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id(function (d) { return d.id; })
        .distance(function (l) { return l.r === "field" ? (l.source.type === "person" ? R0 : 70) : 60; })
        .strength(function (l) { return l.r === "field" ? (l.source.type === "person" ? .7 : .28) : .5; }))
      .force("charge", d3.forceManyBody().strength(function (d) { return d.type === "field" ? -520 : d.type === "person" ? -700 : -110; }))
      .force("collide", d3.forceCollide().radius(function (d) {
        return d.type === "field" ? Math.max(radius(d) + 24, (d._tw || 80) / 2 / .75 + 6) : radius(d) + 5;
      }).iterations(2))
      .force("x", d3.forceX(0).strength(function (d) { return hasField(d) ? .03 : .1; })).force("y", d3.forceY(0).strength(function (d) { return hasField(d) ? .045 : .12; }))
      .on("tick", tick)
      .on("end", function () { if (!userZoomed) fit(!reduce); placeLabels(); });

    if (reduce) { sim.stop(); for (var i = 0; i < 400; i++) sim.tick(); tick(); fit(false); }
    else { sim.alpha(1).restart(); fit(false); setTimeout(function () { if (!userZoomed) fit(true); }, 1600); }

    $("gZIn").addEventListener("click", function () { userZoomed = true; (reduce ? svg : svg.transition().duration(250)).call(zoom.scaleBy, 1.35); });
    $("gZOut").addEventListener("click", function () { userZoomed = true; (reduce ? svg : svg.transition().duration(250)).call(zoom.scaleBy, 1 / 1.35); });
    $("gZFit").addEventListener("click", function () { userZoomed = false; fit(!reduce); });

    if (window.ResizeObserver) {
      var lastW = W, lastH = H;
      new ResizeObserver(function () {
        var r = stage.getBoundingClientRect(); if (!r.width || !r.height) return;
        if (Math.abs(r.width - lastW) < 2 && Math.abs(r.height - lastH) < 2) return;
        lastW = r.width; lastH = r.height;
        if (!userZoomed) fit(false); placeLabels();
      }).observe(stage);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureLabels(); placeLabels(); });
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", function () { placeLabels(); });

    applyVis();
    if (selected) { focusOn(selected, true); centerOn(selected); }
    else if (pendingCenter && byId[pendingCenter]) { centerOn(byId[pendingCenter]); }
    pendingCenter = null;
  }
  function measureLabels() {
    if (!labelSel) return;
    labelSel.each(function (d) {
      var w = 0; try { w = this.getComputedTextLength(); } catch (e) {}
      d._tw = w || labelText(d).length * 7;
      d._th = d.type === "field" ? 15 : d.type === "person" ? 16 : 13;
    });
  }
  function tick() {
    linkSel.attr("x1", function (d) { return d.source.x; }).attr("y1", function (d) { return d.source.y; })
      .attr("x2", function (d) { return d.target.x; }).attr("y2", function (d) { return d.target.y; });
    nodeSel.attr("transform", function (d) { return "translate(" + d.x + "," + d.y + ")"; });
    placeLabels();
    if (centerTarget && sim.alpha() < .05) { var ct = byId[centerTarget]; centerTarget = null; if (selected && selected.id === ct.id) centerOn(ct); }
  }
  /* 라벨 배치: 화면 좌표에서 우선순위 순으로 아래·위·오른쪽·왼쪽 후보 중 겹치지 않는 자리를 고른다.
     분야·인물 라벨은 늘 보이되 겹치지 않는 자리를 끝까지 찾고, 나머지 라벨은 확대했거나
     강조(선택·이웃·검색) 중일 때만 보이며 자리가 없으면 숨긴다. (데모 13의 1024px 라벨 겹침 개선) */
  function overlap(a, b) {
    // 글자 외곽선(halo)·글리프 상하 여백을 감안해 3px 간격을 더 둔다
    var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + 4, h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + 4;
    return (w > 0 && h > 0) ? w * h : 0;
  }
  function placeLabels() {
    if (!built || !labelSel) return;
    var t = window.d3.zoomTransform(svgEl);
    var placed = [];
    var order = nodes.slice().sort(function (a, b) { return prio(b) - prio(a); });
    function prio(n) {
      if (selected && n.id === selected.id) return 1000;
      if (n.type === "person") return 900;
      var fm = svgEl.classList.contains("is-focus");
      if (n.type === "field" && (!fm || emph[n.id])) return 800 + n.deg;
      if (emph[n.id]) return 500 + n.deg;
      if (n.type === "field") return 400 + n.deg;
      return n.deg;
    }
    order.forEach(function (n) {
      var el = labelEl(n);
      if (!el) return;
      var focusMode = svgEl.classList.contains("is-focus");
      var must = n.type === "person" || (selected && n.id === selected.id) || (n.type === "field" && (!focusMode || emph[n.id]));
      var want = nodeVisible(n) && (must || emph[n.id] || t.k >= 1.7);
      if (!want) { el.classList.add("is-off"); return; }
      // 웹폰트 하위 글꼴이 나중에 내려오면 폭이 바뀌므로 보일 라벨은 매번 실제 폭을 잰다
      el.classList.remove("is-off");
      var mw = 0; try { mw = el.getComputedTextLength(); } catch (e) {}
      if (mw) n._tw = mw;
      var w = n._tw || 60, h = n._th || 13, r = radius(n) * t.k, x = t.applyX(n.x), y = t.applyY(n.y);
      var c = [[x - w / 2, y + r + 3], [x - w / 2, y - r - 3 - h], [x + r + 5, y - h / 2], [x - r - 5 - w, y - h / 2]];
      if (must) c = c.concat([[x - w / 2, y + r + 5 + h], [x - w / 2, y - r - 5 - 2 * h], [x + r + 5, y + 2], [x - r - 5 - w, y + 2], [x + r + 5, y - h - 2], [x - r - 5 - w, y - h - 2]]);
      var chosen = null, best = null, bestOv = Infinity;
      for (var i = 0; i < c.length; i++) {
        var b = { x: c[i][0], y: c[i][1], w: w, h: h }, ov = 0;
        for (var j = 0; j < placed.length; j++) ov += overlap(b, placed[j]);
        if (ov === 0) { chosen = b; break; }
        if (ov < bestOv) { bestOv = ov; best = b; }
      }
      if (!chosen) {
        // 끝까지 자리가 없으면 선택·인물만 겹침을 감수하고, 나머지(강조 중 분야 포함)는 숨긴다
        var hard = n.type === "person" || (selected && n.id === selected.id) || (n.type === "field" && !focusMode);
        if (hard) chosen = best; else { el.classList.add("is-off"); return; }
      }
      placed.push(chosen);
      el.classList.remove("is-off");
      el.setAttribute("x", chosen.x.toFixed(1));
      el.setAttribute("y", (chosen.y + h - 3).toFixed(1));
    });
  }
  var labelMap = null;
  function labelEl(n) {
    if (!labelMap) { labelMap = {}; labelSel.each(function (d) { labelMap[d.id] = this; }); }
    return labelMap[n.id];
  }
  function fit(anim) {
    if (!built) return;
    var vis = nodes.filter(nodeVisible); if (!vis.length) return;
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    vis.forEach(function (n) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); });
    var r = stage.getBoundingClientRect(), W = r.width, H = r.height; if (!W || !H) return;
    var padX = 70, padT = 44, padB = 44;
    var k = Math.min((W - padX * 2) / Math.max(1, x1 - x0), (H - padT - padB) / Math.max(1, y1 - y0), 1.6);
    k = Math.max(k, .25);
    var tr = window.d3.zoomIdentity.translate(W / 2 - k * (x0 + x1) / 2, padT + (H - padT - padB) / 2 - k * (y0 + y1) / 2).scale(k);
    (anim ? svg.transition().duration(650) : svg).call(zoom.transform, tr);
  }
  var centerTarget = null;
  function centerOn(d) {
    if (!built || d.x == null) return;
    // 배치가 아직 움직이는 중이면 식은 뒤 한 번 더 맞춘다(딥링크로 막 열린 경우)
    centerTarget = (!reduce && sim && sim.alpha() > .05) ? d.id : null;
    var t = window.d3.zoomTransform(svgEl), r = stage.getBoundingClientRect();
    var k = Math.min(Math.max(t.k, 1.1), 2.2);
    var tr = window.d3.zoomIdentity.translate(r.width / 2 - k * d.x, r.height / 2 - k * d.y).scale(k);
    userZoomed = true;
    (reduce ? svg : svg.transition().duration(600)).call(zoom.transform, tr);
  }
  function rove(d, move) {   /* 탭 정지점을 d 로 옮김(move 면 포커스도) */
    if (!d || !nodeSel) return;
    nodeSel.attr("tabindex", function (n) { return n === d ? 0 : -1; });
    if (move) nodeSel.filter(function (n) { return n === d; }).node().focus();
  }
  function focusOn(d, sel, path) {
    if (!built || !d) return;
    var nb = {}; nb[d.id] = 1; adj[d.id].forEach(function (a) { nb[a.n] = 1; });
    var ps = {}, pl = [];
    (path || []).forEach(function (id, i) { ps[id] = 1; nb[id] = 1; if (i) pl.push([path[i - 1], id]); });
    emph = nb;
    svg.classed("is-focus", true);
    nodeSel.classed("nb", function (n) { return !!nb[n.id]; }).classed("sel", function (n) { return sel && n.id === d.id; })
      .classed("path", function (n) { return !!ps[n.id]; });
    linkSel.classed("nb", function (l) { return l.source.id === d.id || l.target.id === d.id; })
      .classed("path", function (l) { return pl.some(function (p) { return (p[0] === l.source.id && p[1] === l.target.id) || (p[1] === l.source.id && p[0] === l.target.id); }); });
    labelSel.classed("nb", function (n) { return !!nb[n.id]; });
    placeLabels();
  }
  function clearFocus() {
    emph = {};
    if (!built) return;
    svg.classed("is-focus", false);
    nodeSel.classed("nb", false).classed("sel", false).classed("path", false);
    linkSel.classed("nb", false).classed("path", false);
    labelSel.classed("nb", false);
    highlightSearch();
  }
  function highlightSearch() {
    if (!built) return;
    var set = {}; cur.forEach(function (n) { set[n.id] = 1; });
    nodeSel.classed("hit", function (n) { return !!set[n.id]; });
    if (!selected) {
      if (cur.length) { emph = set; svg.classed("is-focus", true); nodeSel.classed("nb", function (n) { return !!set[n.id]; }); linkSel.classed("nb", false); labelSel.classed("nb", function (n) { return !!set[n.id]; }); }
      else { emph = {}; svg.classed("is-focus", false); nodeSel.classed("nb", false); labelSel.classed("nb", false); }
    }
    placeLabels();
  }

  /* ---------------- 시작 ---------------- */
  toolbar.hidden = false;
  updStat();
  applyHash(true);
  // 진단용(자동 검증·외부 도구): 읽기 전용 요약
  window.__graph = {
    lang: G.lang, nodes: nodes.length, edges: links.length,
    mode: function () { return mode; }, selected: function () { return selected ? selected.id : null; },
    built: function () { return built; }, select: function (id) { select(id, { focus: false }); }
  };
})();

/* ===== R8: 관계망 최근성 깊이 + 분야 이름 알약 (R7 hub.js 효과를 v108 graph.js 위에 덧붙임) =====
   · 노드 날짜(date·meta의 연도)로 0~1 점수, 분야는 이어진 항목 연도의 중앙값, 인물은 1
   · 최근 = 크게·진하게, 이전 = 작게·옅게·채도 낮게, 가장 오래된 층 점만 아주 약간 흐림, 선도 오래된 끝점 쪽 옅게
   · 선택·이웃·검색·호버는 나이와 관계없이 원래 크기·선명도(CSS: graph.css 끝 R8 블록)
   · 분야 이름 뒤에 옅은 알약 바탕 → 점·선이 글자를 가리지 않게 */
(function () {
  "use strict";
  var svg = document.getElementById("gSvg");
  if (!svg) return;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function yearOf(d) {
    var s = String((d && (d.date || d.meta)) || "");
    var ys = s.match(/(19|20)\d{2}(?:[.\-](\d{1,2}))?/g);
    if (!ys) return null;
    var best = 0;
    ys.forEach(function (y) { var p = y.split(/[.\-]/); var v = +p[0] + (p[1] ? (Math.min(12, +p[1]) - 1) / 12 : .5); if (v > best) best = v; });
    return best || null;
  }
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; }
  var applied = false;
  function apply() {
    var nodes = svg.querySelectorAll(".g-nodes .nd"), lines = svg.querySelectorAll(".g-links line");
    if (!nodes.length || !nodes[0].__data__) return false;
    var by = {}, yrs = [];
    nodes.forEach(function (el) { var d = el.__data__; by[d.id] = d; d._yr = d.type === "person" || d.type === "field" ? null : yearOf(d); if (d._yr) yrs.push(d._yr); });
    var adj = {};
    lines.forEach(function (l) { var d = l.__data__; if (!d || !d.source) return; var a = d.source.id || d.source, b = d.target.id || d.target; (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); });
    nodes.forEach(function (el) { var d = el.__data__; if (d.type !== "field") return; var m = median((adj[d.id] || []).map(function (k) { return by[k] && by[k]._yr; }).filter(Boolean)); d._yr = m; if (m) yrs.push(m); });
    var lo = Math.min.apply(null, yrs), hi = Math.max.apply(null, yrs), span = Math.max(.5, hi - lo);
    nodes.forEach(function (el) {
      var d = el.__data__, s = d.type === "person" ? 1 : d._yr ? (d._yr - lo) / span : .5;
      s = Math.max(0, Math.min(1, s)); d._depth = s;
      var scale = d.type === "person" ? 1 : (.62 + s * .62), op = .48 + s * .52, sat = .35 + s * .65;
      if (d.type === "field") { scale = .82 + s * .3; op = .62 + s * .38; }
      el.style.setProperty("--ds", scale.toFixed(3));
      el.style.setProperty("--dop", op.toFixed(3));
      el.style.setProperty("--dsat", sat.toFixed(3));
      el.classList.toggle("far", s < .2 && d.type !== "field" && d.type !== "person");
      el.setAttribute("data-depth", s.toFixed(2));
    });
    lines.forEach(function (l) { var d = l.__data__; if (!d || !d.source) return; var a = d.source._depth, b = d.target._depth; var s = Math.min(a == null ? 1 : a, b == null ? 1 : b); l.style.setProperty("--lop", (.35 + s * .65).toFixed(3)); });
    // 라벨: 분야 이름 알약 + 항목 라벨 옅기
    var gT = svg.querySelector(".g-labels");
    if (gT) {
      gT.querySelectorAll("text").forEach(function (t) { var d = t.__data__; if (d && d._depth != null && d.type !== "field" && d.type !== "person") t.style.setProperty("--dop", (.6 + d._depth * .4).toFixed(3)); });
      var pills = gT.querySelector(".g-pills");
      if (!pills) { pills = document.createElementNS("http://www.w3.org/2000/svg", "g"); pills.setAttribute("class", "g-pills"); gT.insertBefore(pills, gT.firstChild); }
      var fieldTexts = Array.prototype.slice.call(gT.querySelectorAll("text.t-field"));
      var rects = fieldTexts.map(function (t) { var r = document.createElementNS("http://www.w3.org/2000/svg", "rect"); r.setAttribute("rx", 9); pills.appendChild(r); var d = t.__data__; if (d) r.style.setProperty("--dop", (.82 + d._depth * .18).toFixed(3)); return r; });
      var last = "";
      (function loop() {
        var key = "";
        fieldTexts.forEach(function (t, i) {
          var r = rects[i], off = t.classList.contains("is-off") || t.style.display === "none";
          if (off) { r.setAttribute("width", 0); return; }
          var b; try { b = t.getBBox(); } catch (e) { return; }
          key += b.x.toFixed(0) + b.y.toFixed(0);
          r.setAttribute("x", (b.x - 7).toFixed(1)); r.setAttribute("y", (b.y - 3).toFixed(1));
          r.setAttribute("width", (b.width + 14).toFixed(1)); r.setAttribute("height", (b.height + 6).toFixed(1));
          r.classList.toggle("nb", t.classList.contains("nb"));
        });
        last = key;
        requestAnimationFrame(loop);
      })();
    }
    svg.classList.add("has-depth");
    // 범례 칩
    var tb = document.getElementById("gToolbar");
    if (tb && !tb.querySelector(".g-depth-chip")) {
      var c = document.createElement("span"); c.className = "g-depth-chip"; var en = (document.documentElement.getAttribute("lang") || "").slice(0, 2) === "en";
      c.setAttribute("aria-label", en ? "Dot size and strength: newer items larger and darker, older items smaller and fainter" : "점의 크기와 진하기: 최근일수록 크고 진하게, 이전일수록 작고 옅게");
      c.innerHTML = en ? "Recent <i aria-hidden=\"true\"></i> Earlier" : "최근 <i aria-hidden=\"true\"></i> 이전"; tb.appendChild(c);
    }
    return true;
  }
  var tries = 0;
  (function wait() {
    if (apply()) { applied = true; return; }
    if (++tries < 400) setTimeout(wait, 150);
  })();
})();
