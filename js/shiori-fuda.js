/* ==========================================================================
   三浦 海の学校 — 読みもの・図鑑の途中の「行けそうな日に、丸を。」の札（2026-12-25）
   --------------------------------------------------------------------------
   ・札が画面に近づいたら /js/shiori-days.json（休み・祝日・予約の入った日）を1回だけ読み、
     行けそうな日を3つと「ほかの日」をならべる。押すと、その日に丸が付いたしおりが開く。
   ・えらんだ日は、js/shiori.js と同じ控え（sessionStorage の umi-shiori-1）で渡す。URL には入れない。
   ・読めない時・JSが無い時は、はじめからある「行けそうな日をえらぶ」のボタンのまま。
   ・日にちの決まり（年末年始・休み・予約の入った日をのぞく。2日の講習は土日）は、js/shiori.js の weekends()・singles() と同じ。
   ========================================================================== */
(function () {
  'use strict';
  var F = Array.prototype.slice.call(document.querySelectorAll('[data-fuda]')), KEY = 'umi-shiori-1', WD = '日月火水木金土';
  if (!F.length || !window.fetch) return;
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var add = function (d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); };
  var md = function (d) { return (d.getMonth() + 1) + '/' + d.getDate(); };
  var now = new Date(), jst = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + 9 * 3600000), TODAY = new Date(jst.getFullYear(), jst.getMonth(), jst.getDate());

  function pick(D, two, lead) {
    var holi = function (d) { return D.holiday.indexOf(iso(d)) >= 0; };
    var ng = function (d) {
      var s = iso(d), m = d.getMonth(), x = d.getDate();
      return (m === 11 && x >= 28) || (m === 0 && x <= 3) || D.busy.indexOf(s) >= 0 || D.closed.some(function (c) { return s >= c[0] && s <= c[1]; });
    };
    var out = [], d = add(TODAY, lead), g = 0;
    if (two) {
      for (d = add(d, (6 - d.getDay() + 7) % 7); out.length < 3 && g < 60; g++, d = add(d, 7)) {
        var sun = add(d, 1);
        if (ng(d) || ng(sun)) continue;
        out.push({ d: d, top: md(d), sub: '土・日', say: md(d).replace('/', '月') + '日と' + md(sun).replace('/', '月') + '日、土曜と日曜' });
      }
    } else {
      for (; out.length < 3 && g < 200; g++, d = add(d, 1)) {
        if (!(d.getDay() === 0 || d.getDay() === 6 || holi(d)) || ng(d)) continue;
        out.push({ d: d, top: md(d), sub: WD.charAt(d.getDay()) + (holi(d) ? '・祝' : ''), say: md(d).replace('/', '月') + '日、' + WD.charAt(d.getDay()) + '曜' });
      }
    }
    return out;
  }
  /* バディ割は「2名」の時だけ計算するので（js/shiori.js）、人数も2名にしておく */
  function pal(s) { s.buddy = true; if (!s.people) s.people = '2名'; return s; }
  function keep(day, buddy) {
    try {
      var s = JSON.parse(sessionStorage.getItem(KEY)); if (!s || typeof s !== 'object') s = {};
      s.days = [day]; s.other = ''; s.none = false; if (buddy) pal(s);
      sessionStorage.setItem(KEY, JSON.stringify(s));
    } catch (e) {}
  }
  function draw(f, D) {
    var box = f.querySelector('[data-fuda-days]'), go = box && box.querySelector('a'), href = go && go.getAttribute('href');
    if (!href) return;
    var L = pick(D, f.getAttribute('data-fuda') === 'weekend', +f.getAttribute('data-fuda-lead') || 3);
    if (L.length < 3) return;
    var buddy = f.hasAttribute('data-fuda-buddy'), p = document.createDocumentFragment();
    L.forEach(function (t) {
      var a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('small');
      a.className = 'fuda__day'; a.href = href; a.setAttribute('aria-label', t.say + 'のしおりを開く');
      b.textContent = t.top; s.textContent = t.sub; a.appendChild(b); a.appendChild(s);
      a.addEventListener('click', function () { keep(iso(t.d), buddy); });
      p.appendChild(a);
    });
    go.className = 'fuda__day'; go.innerHTML = '<b>ほかの日</b><small>えらぶ</small>';
    if (buddy) go.addEventListener('click', function () { try { sessionStorage.setItem(KEY, JSON.stringify(pal(JSON.parse(sessionStorage.getItem(KEY)) || {}))); } catch (e) {} });
    box.insertBefore(p, go); f.classList.add('is-on');
    var m = f.getAttribute('data-fuda-months'), off = f.querySelector('[data-fuda-off]');
    if (m && off) off.hidden = m.split(',').indexOf(String(L[0].d.getMonth() + 1)) >= 0;
  }

  F.forEach(function (f) {
    f.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-fuda-days] a') && window.umiTap) window.umiTap('shiori_card'); });
  });
  var asked = false;
  function start() {
    if (asked) return; asked = true;
    fetch('/js/shiori-days.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (D) { F.forEach(function (f) { draw(f, D); }); }).catch(function () {});
  }
  if (!('IntersectionObserver' in window)) { start(); return; }
  var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); start(); } }, { rootMargin: '1200px 0px' });
  F.forEach(function (f) { io.observe(f); });
})();
