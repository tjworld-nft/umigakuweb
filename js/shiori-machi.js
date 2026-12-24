/* ==========================================================================
   三浦 海の学校 — しおりの「えらぶ」部分その2（2026-12）
   js/shiori.js より先に読む。使うページ（しおりの箱の data-mc の値）：
   ・tokyo / yokohama / kanagawa / yokosuka：乗る駅に丸 → その駅からの1日の道すじになる
   ・yokosuka / kajinohama：どのコースにするか → 時間割・おかね・フォームの種別が替わる
   ・miyagawa：ボートの本数 → おかねが替わる（/fun-diving/ へ引きつぐ）
   ・snorkel：午前か午後か・大人と子どもの人数 → 時間割と合計が替わる
   --------------------------------------------------------------------------
   ・料金・時間・駅の名前は、ここに書かない。HTML の札（input の data-）が正。
   ・えらんだことは、このタブの中だけに残す（sessionStorage・umi-mc）。名前・持病・ひとことは残さない。
   ・使う所：data-mc-eki（駅）data-mc-course（コース）data-mc-gear（器材）data-mc-time（午前・午後）
     data-mc-step（人数の＋−）data-mc-fish（会いたい生き物）／書きかえる所：data-mc-f・data-mc-c・data-mc-when
   ========================================================================== */
window.UmiLog = function (root, api) {
  'use strict';
  var kind = root.getAttribute('data-mc');
  if (!kind) return null;
  var KEY = 'umi-mc', yen = api.yen;
  var $ = function (s) { return root.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
  var num = function (e, k) { return +(e && e.getAttribute('data-' + k) || 0); };
  /* Safari は、読点や「・」の後ろに切れ目を入れないと、言葉の途中で折る（画面に出す文だけ。送る文には入れない） */
  var soft = function (t) { return String(t).replace(/([、。・＆])(?=[^、。・」）])/g, '$1\u200B'); };
  var ONE = ['eki', 'course', 'gear', 'time'];
  var s = { eki: '', course: '', gear: '', time: '', fish: [], adult: 0, kid: 0 };
  var pick = function (k) { return s[k] ? $('input[data-mc-' + k + '][value="' + s[k] + '"]') : null; };

  /* ---------- えらんだこと（前のページでえらんだ物は、同じ札がある時だけ引きつぐ） ---------- */
  var kept = {};
  try { kept = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) {}
  ONE.forEach(function (k) { if ($$('input[data-mc-' + k + ']').some(function (i) { return i.value === kept[k]; })) s[k] = kept[k]; });
  if (Array.isArray(kept.fish)) s.fish = kept.fish.filter(function (f) { return $$('input[data-mc-fish]').some(function (i) { return i.value === f; }); }).slice(0, 4);
  if (kind === 'snorkel') { s.adult = Math.min(8, Math.max(0, kept.adult | 0)); s.kid = Math.min(8, Math.max(0, kept.kid | 0)); }
  /* 友だちから届いたしおり（?p=license・?p=pm）：知っている札の名前だけ */
  var gift = new URLSearchParams(location.search).get('p');
  if (gift) ['course', 'time'].forEach(function (k) { if ($$('input[data-mc-' + k + ']').some(function (i) { return i.value === gift; })) s[k] = gift; });
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(Object.assign({}, kept, s))); } catch (e) {} }

  ONE.forEach(function (k) {
    $$('input[data-mc-' + k + ']').forEach(function (i) { i.addEventListener('change', function () { s[k] = i.value; api.changed(i); }); });
  });
  $$('input[data-mc-fish]').forEach(function (i) {
    i.addEventListener('change', function () {
      s.fish = s.fish.filter(function (f) { return f !== i.value; });
      if (i.checked) { s.fish.push(i.value); if (s.fish.length > 4) s.fish.shift(); }
      api.changed(i);
    });
  });

  /* ---------- スノーケリングの人数：＋−で大人と子ども。人数の札（1名〜5名以上）は、かくれた所で動かす ---------- */
  var PEOPLE = $$('input[data-sh-people]').filter(function (i) { return i.value; }), NONE = $('input[data-sh-people][value=""]');
  var ppl = function () { for (var i = 0; i < PEOPLE.length; i++) if (PEOPLE[i].checked) return i + 1; return 0; };
  var F = { adult: num(root, 'adult'), kid: num(root, 'kid'), pair: num(root, 'pair') };
  $$('[data-mc-step]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-mc-step'), n = Math.max(0, s[k] + num(b, 'd'));
      if (s.adult + s.kid + num(b, 'd') > 8) return;
      s[k] = n;
      var all = s.adult + s.kid, i = all ? PEOPLE[Math.min(5, all) - 1] : NONE;
      if (i && !i.checked) { i.checked = true; i.dispatchEvent(new Event('change')); }   /* shiori.js が人数を覚えて（0人なら忘れて）、全部を書きかえる */
      else api.changed(b);
    });
  });
  /* ほかのページで人数だけえらんで来た時は、まず全員を大人として数える */
  function heads() {
    var n = ppl(), all = s.adult + s.kid;
    if (n && Math.min(5, all) !== n) { s.adult = n; s.kid = 0; }
  }
  function snorkel() {
    var a = s.adult, k = s.kid, some = a + k > 0;
    if (!some) a = 1, k = 1;                               /* たとえば：大人1・子ども1 */
    var pair = a === 1 && k === 1;
    return { a: a, k: k, some: some, pair: pair, total: pair ? F.pair : a * F.adult + k * F.kid };
  }

  /* 今えらんでいるコース（まだなら、はじめの札＝たとえば） */
  function course() { return pick('course') || $('input[data-mc-course]'); }
  /* 器材の札は、出ているコースの時だけ効く（かくれている時は、文にも合計にも入れない） */
  function gear() { var g = pick('gear'), w = g && g.closest('[data-mc-when]'); return g && (!w || w.getAttribute('data-mc-when').split(' ').indexOf(course().value) >= 0) ? g : null; }
  function own() { var g = gear(); return g ? g.value : ''; }
  function shared() { return window.UmiShiori ? window.UmiShiori.load() : {}; }

  /* ライセンスは2日つづくので（/yokosuka-diving/・梶の浜）、日にちの札を「7日先からの、土日とも空いている週末」に入れかえる。ほかのコースは1日ずつのまま */
  var host = $('[data-sh-days]'), pairs = null;
  function weekends(S) {
    var out = [], busy = (host.getAttribute('data-sh-busy') || '').split(' '), n = new Date(), p2 = function (x) { return (x < 10 ? '0' : '') + x; };
    var iso = function (d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
    var bad = function (d) { var m = d.getMonth(), x = d.getDate(); return !!S.closed(iso(d)) || busy.indexOf(iso(d)) >= 0 || (m === 11 && x >= 28) || (m === 0 && x <= 3); };
    n = new Date(n.getTime() + (n.getTimezoneOffset() + 540) * 60000);
    var d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 7);
    d.setDate(d.getDate() + (6 - d.getDay()));
    for (var g = 0; out.length < 4 && g < 60; g++, d.setDate(d.getDate() + 7)) {
      var e = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      if (!bad(d) && !bad(e)) out.push({ v: iso(d), top: (d.getMonth() + 1) + '/' + d.getDate() + '・' + (e.getMonth() === d.getMonth() ? '' : (e.getMonth() + 1) + '/') + e.getDate() });
    }
    return out;
  }
  function dayTiles(lic) {
    var S = window.UmiShiori, other = host && $('.sh-other');
    if (!S || !other || !$('input[data-mc-course][value="license"]')) return;
    if (!pairs) {
      pairs = weekends(S);
      other.parentNode.insertAdjacentHTML('beforebegin', pairs.map(function (t) {
        return '<label class="sh-day" data-mc-pair hidden><input type="checkbox" value="' + t.v + '" aria-label="' + S.dayText(t.v, true) + '"><span aria-hidden="true"><b>' + t.top + '</b><small>土・日</small></span></label>';
      }).join(''));
      host._sync();
    }
    var box = $$('[data-sh-days] input[type=checkbox]').filter(function (i) { return i.value !== 'none'; });
    var isPair = function (i) { return i.parentNode.hasAttribute('data-mc-pair'); };
    box.forEach(function (i) {
      var twin = box.some(function (o) { return o !== i && o.value === i.value && isPair(o) !== isPair(i); });
      i.parentNode.hidden = isPair(i) === lic ? false : twin || !i.checked;      /* もう丸を付けた日は、コースをかえても残す */
    });
    /* まだえらんでいない時の「たとえば」の日も、札と同じ日に */
    var title = $('[data-sh-title]');
    if (lic && title && pairs.length && !other.value && !$$('[data-sh-days] input:checked').length) title.textContent = S.dayText(pairs[0].v, false);
  }

  return {
    share: function () { return kind === 'snorkel' ? s.time : s.course; },
    text: function () {
      var t = '', c = pick('course'), e = pick('eki'), g = gear(), h = pick('time');
      if (c) t += c.getAttribute('data-say');
      if (kind === 'snorkel') {
        heads();
        var n = s.adult + s.kid;
        if (n && (s.kid || n > 4)) t += [s.adult ? '大人' + s.adult + '名' : '', s.kid ? '子ども' + s.kid + '名' : ''].filter(Boolean).join('、') + 'です。';   /* 5名からは、札が「5名以上」しか書かないので、人数をここで書く */
        if (h) t += h.getAttribute('data-say');
      } else if (!c && !$('input[data-mc-course]')) {
        var st = shared();                                 /* 町のページ：前のページでえらんだ「自分の器材」「バディ割」も、文に入れる */
        if (st.own) t += '自分の器材を使います。';
        else if (st.buddy && ppl() === 2) t += 'バディ割を使いたいです。';
      }
      if (g) t += g.getAttribute('data-say');
      if (e) t += e.getAttribute('data-say');
      if (s.fish.length) t += s.fish.join('、') + 'に会えたら、うれしいです。';
      return t;
    },
    money: function () {
      if (kind === 'snorkel') { var m = snorkel(); return { one: F.adult, from: '大人 ' + yen(F.adult), note: '器材・ライフジャケットも入った料金', bar: '子ども ' + yen(F.kid) + '・器材こみ' }; }
      var c = course();
      if (c) {
        var fee = num(c, 'fee'), rent = num(c, 'rent'), inc = c.hasAttribute('data-inc'), g = own();
        var add = inc ? (g === 'own' ? 0 : rent) : (g === 'rent' ? rent : 0);
        return { one: fee + add, from: root.getAttribute('data-from-yen') || '', bar: root.getAttribute('data-from-text') || '', note: !rent || (inc && add) ? '器材レンタルも入った料金' : add ? '器材レンタルも入った合計' : g === 'some' ? '借りる分は、お返事で' : 'レンタル器材は別' };
      }
      var st = shared(), f = num(root, 'fee'), r = num(root, 'rent') * (num(root, 'days') || 1);
      var less = !st.own && st.buddy && ppl() === 2 ? num(root, 'buddy') : 0;
      return { one: f + (st.own ? 0 : r) - less, from: yen(f + r), note: st.own ? '講習費だけ（レンタルなし）' : 'レンタルも入った総額', bar: '器材レンタルも入った総額' };
    },
    some: function () { return !!s.course || !!s.time || (kind === 'snorkel' && s.adult + s.kid > 0); },
    bar: function (hasDay, n, who) {
      if (kind === 'snorkel') {
        var m = snorkel(); if (!m.some) return hasDay || s.time ? { when: '大人 ' + yen(F.adult) + '・子ども ' + yen(F.kid), sum: '税込・器材こみ', go: hasDay ? '空きを聞く' : '日にちをえらぶ' } : null;
        return { when: '大人' + m.a + (m.k ? '・子ども' + m.k : ''), sum: yen(m.total) + '（税込）', go: hasDay ? '空きを聞く' : '日にちをえらぶ' };
      }
      var c = pick('course'); if (!c) return null;
      var one = this.money().one;
      return { when: c.getAttribute('data-short'), sum: (who || 'ひとり') + '　' + (n < 5 ? yen(one * n) : '1名 ' + yen(one)), go: hasDay ? '空きを聞く' : '日にちをえらぶ' };
    },
    render: function () {
      ONE.forEach(function (k) { $$('input[data-mc-' + k + ']').forEach(function (i) { i.checked = i.value === s[k]; }); });
      $$('input[data-mc-fish]').forEach(function (i) { i.checked = s.fish.indexOf(i.value) >= 0; });

      /* 駅：札の data- を、道すじの絵に書く。まだえらんでいない時は、はじめの札（たとえば） */
      var e = pick('eki') || $('input[data-mc-eki]');
      if (e) {
        $$('[data-mc-f]').forEach(function (x) {
          var t = soft(e.getAttribute('data-' + x.getAttribute('data-mc-f')) || '');
          if (x.textContent !== t) x.textContent = t;
          x.hidden = !t;
        });
        var car = e.value === 'car';
        $$('[data-mc-way]').forEach(function (x) { x.hidden = (x.getAttribute('data-mc-way') === 'car') !== car; });
      }
      $$('[data-mc-eg="eki"]').forEach(function (x) { x.hidden = !!s.eki; });

      /* 週のます：つづけて／週末を分けて（えらぶのは js/shiori.js の札） */
      var sp = $('input[data-sh-split][value="1"]');
      if (sp) $$('[data-mc-split]').forEach(function (x) { x.hidden = (x.getAttribute('data-mc-split') === '1') !== sp.checked; });

      /* コース */
      var c = course();
      if (c) {
        $$('[data-mc-when]').forEach(function (x) { x.hidden = x.getAttribute('data-mc-when').split(' ').indexOf(c.value) < 0; });
        $$('[data-mc-c]').forEach(function (x) {
          var k = x.getAttribute('data-mc-c'), t = k === 'fee' || k === 'rent' ? yen(num(c, k)) : soft(c.getAttribute('data-' + k) || '');
          if (x.textContent !== t) x.textContent = t;
        });
        dayTiles(c.value === 'license');
        $$('[data-mc-with]').forEach(function (x) { x.textContent = yen(num(c, 'fee') + num(c, 'rent')); });
        $$('[data-mc-eg="course"]').forEach(function (x) { x.hidden = !!s.course; });
        var g = own(), inc = c.hasAttribute('data-inc'), rent = num(c, 'rent');
        $$('[data-mc-rentrow]').forEach(function (x) { x.hidden = !rent || !(inc ? g !== 'own' : g === 'rent'); });
        $$('[data-mc-somerow]').forEach(function (x) { x.hidden = g !== 'some'; });
        /* フォームの種別は、えらんだコースに合わせる（shiori.js は、ページごとに1つだけ） */
        var cat = pick('course') ? c.getAttribute('data-cat') : root.getAttribute('data-cat');
        $$('[data-sh-form]').concat(Array.prototype.slice.call(document.querySelectorAll('.ask .ask-form-btn'))).forEach(function (a) {
          var h = a.getAttribute('href') || '';
          if (h.indexOf('-shiori&') > 0) a.setAttribute('href', h.replace(/category=[^#]*/, 'category=' + encodeURIComponent(cat)));
        });
        /* ファンダイビングのページに行った時に、同じ海と本数に丸が付いているように */
        var log = pick('course') && c.getAttribute('data-log');
        if (log) try {
          var f = JSON.parse(sessionStorage.getItem('umi-log-fun')) || { picks: [], last: '', card: '', sea: false, more: false };
          f.place = log.split('-')[0]; f.plan = log; f.gear = g || f.gear || '';
          sessionStorage.setItem('umi-log-fun', JSON.stringify(f));
        } catch (x) {}
      }

      /* 町のページのおかね：/license/ で「自分の器材」をえらんで来た時も、足し算が合うように（バディ割の行は js/shiori.js） */
      if (!c && kind !== 'snorkel') {
        var mine = !!shared().own;
        $$('[data-sh-rent]').forEach(function (x) { x.textContent = yen(mine ? 0 : num(root, 'rent') * (num(root, 'days') || 1)); });
        $$('[data-mc-own]').forEach(function (x) { x.hidden = (x.getAttribute('data-mc-own') === '1') !== mine; });
      }

      /* スノーケリング */
      if (kind === 'snorkel') {
        heads();
        var m = snorkel(), put = function (k, t) { $$('[data-mc-n="' + k + '"]').forEach(function (x) { if (x.textContent !== String(t)) x.textContent = t; }); };
        put('adult', s.adult); put('kid', s.kid); put('a', m.a); put('k', m.k); put('ay', yen(m.a * F.adult)); put('ky', yen(m.k * F.kid)); put('total', yen(m.total));
        put('who', (m.a ? '大人' + m.a : '') + (m.a && m.k ? '・' : '') + (m.k ? '子ども' + m.k : ''));
        var on = function (k, v) { $$('[data-mc-if="' + k + '"]').forEach(function (x) { x.hidden = !v; }); };
        on('eg', !m.some); on('some', m.some); on('pair', m.pair); on('each', !m.pair); on('adults', m.a > 0 && !m.pair); on('kids', m.k > 0 && !m.pair);
        on('mix', m.some && !m.pair && m.a > 0 && m.k > 0); on('one', m.some && m.a + m.k === 1); on('alone', m.some && !m.a && m.k > 0); on('five', m.a + m.k >= 5);
        $$('[data-mc-step]').forEach(function (b) { b.disabled = num(b, 'd') < 0 ? !s[b.getAttribute('data-mc-step')] : s.adult + s.kid >= 8; });
        /* 午前と午後で、時間割の時刻を入れかえる（どちらの時刻も HTML にある） */
        var pm = s.time === 'pm';
        $$('[data-mc-am]').forEach(function (x) { var t = x.getAttribute(pm ? 'data-mc-pm' : 'data-mc-am'); if (x.textContent !== t) x.textContent = t; });
      }
      save();
    }
  };
};

/* 「5つの質問」をコピーする（/kanagawa-diving-license/）。ほかのお店にも、そのまま聞ける */
document.addEventListener('click', function (ev) {
  'use strict';
  var b = ev.target.closest && ev.target.closest('[data-mc-copy]');
  if (!b) return;
  var t = b.getAttribute('data-mc-copy').replace(/\|/g, '\n');
  var ok = function (yes) { var l = b.querySelector('span') || b, o = l.textContent; if (b._t) return; l.textContent = yes ? 'コピーしました' : '下の文を長押しで、コピーできます'; b._t = setTimeout(function () { l.textContent = o; b._t = 0; }, 3200); };
  var old = function () {
    var a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px';
    document.body.appendChild(a); a.select(); var y = false; try { y = document.execCommand('copy'); } catch (e) {} document.body.removeChild(a); ok(y);
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(function () { ok(true); }, old); else old();
});
