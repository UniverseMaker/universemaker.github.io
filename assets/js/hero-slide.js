/* 홈 히어로 슬라이드. 초 단위 간격은 각 카드의 data-sec 에서 읽는다. */
(function () {
  var box = document.querySelector('.feat-shots'), sw = document.querySelector('.feat-swap');
  if (!box || !sw) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var en = document.documentElement.lang === 'en';
  var paused = still;

  /* 키보드 초점이 있거나, 화면 밖이거나, 멈춤을 누른 동안만 넘기지 않는다. 마우스를 올려도 계속 돈다 */
  function auto(el, next) {
    var seen = true, t;
    function busy() { return paused || !seen || document.hidden || !!el.querySelector(':focus-visible'); }
    function arm() { clearTimeout(t); t = setTimeout(function () { if (!busy()) next(); arm(); }, (parseFloat(el.dataset.sec) || 4) * 1000); }
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; }).observe(el);
    arm();
    return arm;
  }

  /* 사진 슬라이드 */
  var track = box.querySelector('.hs-track'), slides = [].slice.call(track.children), n = slides.length, cur = 0, snap;
  var copy = slides[0].cloneNode(true);
  copy.setAttribute('aria-hidden', 'true'); copy.tabIndex = -1; track.appendChild(copy);
  var ctl = document.createElement('div'); ctl.className = 'hs-ctl';
  var dots = slides.map(function (s, i) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'hs-dot';
    b.setAttribute('aria-label', en ? 'Photo ' + (i + 1) : '사진 ' + (i + 1));
    b.onclick = function () { go(i); arm(); };
    ctl.appendChild(b); return b;
  });
  var play = document.createElement('button'); play.type = 'button'; play.className = 'hs-play';
  play.onclick = function () { paused = !paused; label(); };
  ctl.appendChild(play); box.appendChild(ctl);
  function label() {
    play.setAttribute('aria-label', paused ? (en ? 'Play slides' : '자동 넘김 시작') : (en ? 'Pause slides' : '자동 넘김 멈춤'));
    play.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">' + (paused ? '<path d="M2.5 1l8 5-8 5z"/>' : '<path d="M2 1h3v10H2zM7 1h3v10H7z"/>') + '</svg>';
  }
  function mark() {
    slides.forEach(function (s, i) {
      var on = i === cur % n;
      if (on) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
      s.tabIndex = on ? 0 : -1; dots[i].setAttribute('aria-current', on);
    });
  }
  function put(i, quick) {
    if (quick) track.style.transition = 'none';
    track.style.transform = 'translateX(' + (-100 * i) + '%)';
    if (quick) { track.offsetWidth; track.style.transition = ''; }
  }
  function settle() { clearTimeout(snap); if (cur === n) { cur = 0; put(0, true); } }
  function go(i) {
    settle(); cur = i; put(i); mark();
    if (i === n) snap = setTimeout(settle, 720);
  }
  label(); mark();
  var arm = auto(box, function () { go(cur % n + 1); });
  var x0 = null, moved = false;
  box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; moved = false; }, { passive: true });
  box.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var d = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(d) < 40) return;
    moved = true; setTimeout(function () { moved = false; }, 400);
    go(d < 0 ? cur % n + 1 : (cur % n + n - 1) % n); arm();
  });
  box.addEventListener('click', function (e) { if (moved) { e.preventDefault(); moved = false; } }, true);

  /* 하이라이트 ↔ 연구 분야 */
  var faces = [].slice.call(sw.querySelectorAll('.sw-face')), marks = [].slice.call(sw.querySelectorAll('.sw-mark i')), f = 0;
  auto(sw, function () {
    f = (f + 1) % faces.length;
    faces.forEach(function (a, i) { a.classList.toggle('on', i === f); marks[i].classList.toggle('on', i === f); });
  });
})();
