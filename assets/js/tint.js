/* 색 테마 선택(2026-12-15): 고른 테마는 localStorage 에 저장해 계속 쓰고, 고른 적이 없으면 방문마다 무작위 */
(function () {
  var K = 'dpark-tint', R = 'dpark-tint-rand', H = document.documentElement;
  var EN = (H.getAttribute('lang') || '').toLowerCase().indexOf('en') === 0;
  var N = EN ? ['Original', 'Section colours', 'Gradient', 'Warm paper', 'Colour bands', 'Navy header']
             : ['원래', '구역 색', '그라데이션', '따뜻한 종이', '색 띠', '남색 머리'];
  var T = EN ? { btn: 'Theme', aria: 'Choose a colour theme', tip: 'Colour themes apply in light mode. Your choice is saved.' }
             : { btn: '테마', aria: '색 테마 고르기', tip: '색 테마는 밝은 화면에 적용됩니다. 고른 테마는 저장됩니다.' };
  function get(s, k) { try { var v = s.getItem(k); return v === null || v === '' || isNaN(+v) ? null : Math.max(0, Math.min(5, +v)); } catch (e) { return null; } }
  function apply(v) { if (v > 0) H.setAttribute('data-tint', v); else H.removeAttribute('data-tint'); }
  var cur = get(localStorage, K);
  if (cur === null) {
    cur = get(sessionStorage, R);
    if (cur === null) { cur = Math.floor(Math.random() * 6); try { sessionStorage.setItem(R, cur); } catch (e) {} }
  }
  apply(cur);
  function build() {
    var tg = document.getElementById('themeToggle');
    if (!tg || document.querySelector('.tint-wrap')) return;
    var w = document.createElement('div'); w.className = 'tint-wrap';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'tint-btn';
    b.setAttribute('aria-label', T.aria); b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<i class="tint-dot" data-t="' + cur + '"></i><span class="tint-lb">' + T.btn + '</span>';
    var m = document.createElement('div'); m.className = 'tint-menu'; m.setAttribute('role', 'menu');
    N.forEach(function (n, i) {
      var x = document.createElement('button'); x.type = 'button'; x.setAttribute('role', 'menuitemradio'); x.setAttribute('aria-checked', String(i === cur));
      x.innerHTML = '<i class="tint-dot" data-t="' + i + '"></i><span>' + n + '</span>';
      x.onclick = function () {
        cur = i; apply(i); try { localStorage.setItem(K, i); } catch (e) {}
        b.firstChild.setAttribute('data-t', i);
        [].forEach.call(m.querySelectorAll('button'), function (y, k) { y.setAttribute('aria-checked', String(k === i)); });
        shut();
      };
      m.appendChild(x);
    });
    var tip = document.createElement('p'); tip.className = 'tint-tip'; tip.textContent = T.tip; m.appendChild(tip);
    function shut() { w.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
    b.onclick = function (e) { e.stopPropagation(); var o = w.classList.toggle('open'); b.setAttribute('aria-expanded', String(o)); };
    document.addEventListener('click', function (e) { if (!w.contains(e.target)) shut(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });
    w.appendChild(b); w.appendChild(m);
    tg.parentNode.insertBefore(w, tg);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
