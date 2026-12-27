/* 12-28: 서버 기반 판의 계정 단추와 글 저장 단추.
   쪽 HTML 은 모든 방문자에게 같고(검색 엔진 포함), 로그인 상태는 여기서 /api/me 로 받아 붙인다. */
(function () {
  "use strict";
  var D = document, EN = /^en/i.test(D.documentElement.lang || ""), P = EN ? "/en" : "";
  var T = EN ? { login: "Sign in", account: "My account", save: "Save", saved: "Saved" } : { login: "로그인", account: "내 계정", save: "저장", saved: "저장됨" };
  var USER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c.9-3.6 3.8-5.4 7.2-5.4s6.3 1.8 7.2 5.4"/></svg>';
  var MARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3.8h11v16.4L12 16.4l-5.5 3.8z"/></svg>';
  function css() {
    if (D.querySelector('link[href*="account.css"]')) return;
    var s = D.currentScript || D.querySelector('script[src*="account.js"]'), v = s ? (s.src.split("?v=")[1] || "") : "";
    var l = D.createElement("link"); l.rel = "stylesheet"; l.href = "/assets/css/account.css" + (v ? "?v=" + v : ""); D.head.appendChild(l);
  }
  function headerBtn(me) {
    var box = D.querySelector(".nav-actions"); if (!box || box.querySelector(".acct-btn")) return;
    var a = D.createElement("a"); a.className = "icon-btn acct-btn";
    var here = location.pathname + location.search;
    if (me.user) { a.href = P + "/members"; a.title = T.account; a.setAttribute("aria-label", T.account + ": " + me.user.name); a.innerHTML = USER + "<span>" + esc(me.user.name) + "</span>"; }
    else { a.href = P + "/login?next=" + encodeURIComponent(here); a.title = T.login; a.setAttribute("aria-label", T.login); a.rel = "nofollow"; a.innerHTML = USER + "<span>" + T.login + "</span>"; }
    var t = box.querySelector("#navToggle"); box.insertBefore(a, t || null);
    var m = D.getElementById("mobileNav");
    if (m && !m.querySelector(".m-acct")) { var b = D.createElement("a"); b.className = "m-acct"; b.href = a.href; b.rel = "nofollow"; b.textContent = me.user ? T.account : T.login; m.appendChild(b); }
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function saveBtn(me) {
    if (!me.user || !D.querySelector("main.rd, .rd-doc, article")) return;
    if (/^\/(en\/)?(login|signup|account|members|admin)/.test(location.pathname)) return;
    var b = D.createElement("button"); b.type = "button"; b.className = "save-fab no-print" + (me.saved ? " on" : "");
    function paint(on) { b.classList.toggle("on", on); b.innerHTML = MARK + "<span>" + (on ? T.saved : T.save) + "</span>"; b.setAttribute("aria-pressed", on ? "true" : "false"); }
    paint(!!me.saved);
    b.addEventListener("click", function () {
      fetch("/api/bookmark", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CSRF": me.csrf }, body: JSON.stringify({ url: location.pathname }) })
        .then(function (r) { return r.json(); }).then(function (j) { if (j.ok) paint(j.saved); }).catch(function () {});
    });
    D.body.appendChild(b);
  }
  function outLinks(me) {
    if (!me.user || !me.user.settings || !me.user.settings.open_new) return;
    D.querySelectorAll('a[href^="http"]').forEach(function (a) { if (a.host !== location.host) { a.target = "_blank"; a.rel = (a.rel ? a.rel + " " : "") + "noopener"; } });
  }
  function run() {
    fetch("/api/me?url=" + encodeURIComponent(location.pathname), { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (me) { if (!me || !me.ok) return; css(); headerBtn(me); saveBtn(me); outLinks(me); })
      .catch(function () {});   /* 정적 호스팅(서버 없음)에서는 조용히 넘어간다 */
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", run); else run();
})();
