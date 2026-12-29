/* ==========================================================================
   三浦 海の学校 — しおり（2026-12・ライセンス／体験／初心者ガイド／フォーム）
   --------------------------------------------------------------------------
   行ける日をえらぶと、その日の時間割・水温・着るもの・合計が入り、
   下の「きりとり線」から LINE かフォームで、そのまま空きを聞ける。
   ・JSが無くても、中身は HTML に書いてあって読める。フォームへの道もある。
   ・ここに料金は書かない。料金は HTML の data 属性（data-fee・data-rent・data-days）が正。
   ・えらんだ日と人数は、このタブの中だけに覚える（sessionStorage）。名前・持病などの「伝えたいこと」・ひとことは残さない。
     （フォームへ渡すときだけ、控えに入れる。フォームか、しおりを開いた時に消す）
   ・空きがあるかのように見せない。日にちは「希望」で、空きはお返事で伝える。
   ・LINE の行き先は友だち追加（lin.ee）。文が入ったトークを開く方は、もう友だちの人だけに出す。
   ========================================================================== */
(function () {
  'use strict';
  var LINE_ADD = 'https://lin.ee/kK3d5p2';
  var LINE_TALK = 'https://line.me/R/oaMessage/%40438towqp/?';
  var KEY = 'umi-shiori-1';
  var WD = ['日', '月', '火', '水', '木', '金', '土'];
  var HELLO = 'こんにちは。';                          /* LINEに貼る文の頭（フォームには付けない） */
  var PEOPLE = ['1名', '2名', '3名', '4名', '5名以上'];
  var FULL = 'えらべるのは3つまでです。どれかをもう一度押すと、外せます。';
  var PC = window.matchMedia && window.matchMedia('(min-width: 960px) and (hover: hover)').matches;
  var MAX = 3;                                        /* 希望は第3まで */

  /* お休み。js/ask.js の CLOSED・contact/send_mail.php の $closed_periods と同じ期間。
     過ぎた行は残っていても害はない（片づけのときに、3つ一緒に消す） */
  var CLOSED = [
    { from: '2026-12-28', to: '2027-01-03', text: '12/28(月)〜1/3(日)はお休みです。年内は12/27(日)まで、新年は1/4(月)からえらべます。' }
  ];
  /* 国民の祝日・休日（内閣府「国民の祝日について」）。土日につながる日だけが、札の「3連休」に効く */
  var HOLIDAY = {
    '2027-01-01': 1, '2027-01-11': 1, '2027-02-11': 1, '2027-02-23': 1, '2027-03-21': 1, '2027-03-22': 1, '2027-04-29': 1,
    '2027-05-03': 1, '2027-05-04': 1, '2027-05-05': 1, '2027-07-19': 1, '2027-08-11': 1, '2027-09-20': 1, '2027-09-23': 1,
    '2027-10-11': 1, '2027-11-03': 1, '2027-11-23': 1
  };
  /* 月ごとの [海の低いほう, 高いほう, 陸, 出どころ]。陸＝三浦の平均気温（気象庁の平年値）。
     海は、当店が潜った日の水温（2026年・/sea-conditions/ の「潜った日の記録」と同じ）が正。相模湾の平年値は、岸の海より1〜2℃高めに出る。
     r＝潜った日の記録／m＝当店の目安（1月 14〜15℃は 2026-12-24 吉田さん、2月は「冬は12℃くらいまで」から）／h＝記録が少ない月だけ、相模湾の平年値 */
  var SEA = [0, [14, 15, 6.6, 'm'], [12, 15, 7.0, 'm'], [13, 15, 9.9, 'r'], [14, 15, 14.3, 'r'], [19, 19, 18.4, 'h'], [22, 22, 21.3, 'h'], [24, 25, 24.8, 'h'], [20, 27, 26.5, 'r'], [22, 24, 23.6, 'r'], [22, 23, 18.5, 'r'], [16, 22, 13.7, 'r'], [15, 17, 9.1, 'r']];
  var SEA_SRC = { r: '海は、2026年に当店が潜った日の水温。', m: '海は、当店の目安。', h: '海は、相模湾の平均（気象庁の平年値）。岸の海は、これより低い日もあります。' };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  /* 予約が入っている日。build.py が busy-days.txt から HTML に書く（HTML はためこまれないので、直すとすぐ効く）。
     札には出さない。カレンダーからはえらべて、「お返事で」と添える */
  var BUSY = (($('[data-sh-busy]') || document.body).getAttribute('data-sh-busy') || '').split(' ');
  var busy = function (d) { return BUSY.indexOf(iso(d)) >= 0; };
  var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var parse = function (s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var add = function (d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); };
  var md = function (d) { return (d.getMonth() + 1) + '/' + d.getDate(); };
  var mdw = function (d) { return md(d) + '(' + WD[d.getDay()] + ')'; };
  var yen = function (n) { return '¥' + n.toLocaleString('ja-JP'); };
  var isDay = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(parse(s)) === s; };
  var closed = function (s) { for (var i = 0; i < CLOSED.length; i++) if (s >= CLOSED[i].from && s <= CLOSED[i].to) return CLOSED[i]; return null; };
  function jstToday() { var n = new Date(), j = new Date(n.getTime() + n.getTimezoneOffset() * 60000 + 9 * 3600000); return new Date(j.getFullYear(), j.getMonth(), j.getDate()); }
  var TODAY = jstToday();

  /* ドライスーツの季節：10月中旬〜6月中旬（年によって変わる）。体験は、この間は日ごとに確かめる */
  function dryDay(s) { var d = parse(s), m = d.getMonth() + 1, x = d.getDate(); return m <= 5 || m >= 11 || (m === 6 && x <= 15) || (m === 10 && x >= 11); }

  /* 季節。生き物の写真（海の生き物図鑑の季節の印）を替える */
  var SEASON = ['冬', '冬', '春', '春', '春', '夏', '夏', '夏', '秋', '秋', '秋', '冬'];

  /* ---------- えらんだこと（このタブの中だけ） ---------- */
  function blank() { return { asks: [], fish: [], days: [], other: '', none: false, people: '', split: false, own: false, buddy: false }; }
  function load() {
    var s = blank(), raw = null;
    try { raw = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {}
    if (raw && typeof raw === 'object') {
      s.days = (Array.isArray(raw.days) ? raw.days : []).filter(okDay).slice(0, MAX);
      s.other = s.days.length < MAX && okDay(raw.other) ? raw.other : '';
      s.none = !!raw.none && !s.days.length && !s.other;
      s.people = PEOPLE.indexOf(raw.people) >= 0 ? raw.people : '';
      s.fish = (Array.isArray(raw.fish) ? raw.fish : []).filter(function (f) { return /^[ァ-ヶー]{2,14}$/.test(f); }).slice(0, 4);
      s.split = !!raw.split; s.own = !!raw.own; s.buddy = !!raw.buddy;
    }
    return s;
  }
  /* 「伝えたいこと」（持病・薬をふくむ）は、覚えておかない */
  function save(s) { try { sessionStorage.setItem(KEY, JSON.stringify(Object.assign({}, s, { asks: [] }))); } catch (e) {} }

  /* ---------- 札にする日 ---------- */
  function off(d) { return d.getDay() === 0 || d.getDay() === 6 || HOLIDAY[iso(d)]; }
  /* 年末年始（12/28〜1/3）は、CLOSED に足し忘れた年でも、札には出さない */
  function newYear(d) { var m = d.getMonth(), x = d.getDate(); return (m === 11 && x >= 28) || (m === 0 && x <= 3); }
  /* 2日の講習：土日（つづく祝日があれば3連休）を1枚に */
  function weekends(n, lead) {
    var out = [], d = add(TODAY, lead);
    d = add(d, (6 - d.getDay() + 7) % 7);
    for (var g = 0; out.length < n && g < 60; g++, d = add(d, 7)) {
      var sun = add(d, 1), mon = add(d, 2), fri = add(d, -1);
      if (closed(iso(d)) || closed(iso(sun)) || newYear(d) || newYear(sun) || busy(d) || busy(sun)) continue;
      out.push({ v: iso(d), top: md(d) + '・' + (sun.getMonth() === d.getMonth() ? sun.getDate() : md(sun)), sub: '土・日', tag: (HOLIDAY[iso(mon)] || HOLIDAY[iso(fri)]) ? '3連休' : '' });
    }
    return out;
  }
  /* 1日のコース：土・日・祝を1日ずつ */
  function singles(n, lead) {
    var out = [], d = add(TODAY, lead);
    for (var g = 0; out.length < n && g < 200; g++, d = add(d, 1)) {
      if (!off(d) || closed(iso(d)) || newYear(d) || busy(d)) continue;
      out.push({ v: iso(d), top: md(d), sub: WD[d.getDay()] + (HOLIDAY[iso(d)] ? '・祝' : ''), tag: '' });
    }
    return out;
  }
  function tiles(root) {
    var two = root.getAttribute('data-sh-kind') === 'weekend';
    var lead = parseInt(root.getAttribute('data-sh-lead') || '1', 10);
    return two ? weekends(4, lead) : singles(4, lead);
  }
  /* 札に無い日（ほかのページやカレンダーでえらんだ日）も、1枚の札にする */
  function tileOf(s, two) {
    var d = parse(s), sun = add(d, 1), pair = two && d.getDay() === 6 && !closed(iso(sun)) && !busy(sun);
    return { v: s, top: md(d) + (pair ? '・' + (sun.getMonth() === d.getMonth() ? sun.getDate() : md(sun)) : ''), sub: pair ? '土・日' : WD[d.getDay()] + (HOLIDAY[s] ? '・祝' : ''), tag: '' };
  }
  /* 選んだ日の言い方：2日の講習で土曜なら「1/9(土)・10(日)」 */
  function dayText(s, two) {
    var d = parse(s);
    var e = add(d, 1);
    if (!two || d.getDay() !== 6 || closed(iso(e)) || busy(e)) return mdw(d);      /* 日曜に予約が入っている時は、土曜だけ */
    return mdw(d) + '・' + (e.getMonth() === d.getMonth() ? e.getDate() + '(日)' : mdw(e));
  }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(function () { return oldCopy(text); });
    return oldCopy(text);
  }
  function oldCopy(text) {
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
        var ok = document.execCommand('copy'); document.body.removeChild(ta); ok ? res() : rej();
      } catch (e) { rej(e); }
    });
  }

  /* ---------- 日にちの札を作る（しおりとフォームで共通） ---------- */
  function buildDays(host, st, changed) {
    var two = host.getAttribute('data-sh-kind') === 'weekend';
    var list = tiles(host), known = list.map(function (t) { return t.v; });
    st.days.forEach(function (d) { if (known.indexOf(d) < 0 && d !== st.other) list.push(tileOf(d, two)); });
    list.sort(function (a, b) { return a.v < b.v ? -1 : 1; });
    var uid = 'sh' + Math.random().toString(36).slice(2, 7);
    var tile = function (t) {
      return '<label class="sh-day"><input type="checkbox" name="' + uid + '" value="' + t.v + '" aria-label="' + dayText(t.v, two) + (t.tag ? '（' + t.tag + '）' : '') + '"><span aria-hidden="true"><b>' + t.top + '</b><small>' + t.sub + '</small>' + (t.tag ? '<em>' + t.tag + '</em>' : '') + '</span></label>';
    };
    var html = list.map(tile).join('');
    html += '<label class="sh-day"><input type="date" class="sh-other" aria-label="ほかの日をえらぶ" min="' + iso(add(TODAY, 1)) + '"><span aria-hidden="true"><b data-other-top>ほかの日</b><small data-other-sub>カレンダー</small></span></label>';
    html += '<label class="sh-day"><input type="checkbox" name="' + uid + '" value="none" aria-label="日にちは、まだ決まっていない"><span aria-hidden="true"><b>まだ</b><small>決まっていない</small></span></label>';
    host.innerHTML = html;
    var note = document.createElement('p');
    note.className = 'sh-closed'; note.hidden = true; note.setAttribute('role', 'status');
    host.parentNode.insertBefore(note, host.nextSibling);
    var other = $('.sh-other', host);
    var again = false;                                                   /* カレンダーを開き直したか */
    other.addEventListener('focus', function () { again = true; });
    other.addEventListener('click', function () { again = true; try { if (other.showPicker) other.showPicker(); } catch (e) {} });
    var say = function (t) { note.textContent = t || ''; note.hidden = !t; if (t) try { note.scrollIntoView({ block: 'nearest' }); } catch (e) {} };
    host.addEventListener('change', function (e) {
      var t = e.target; say('');
      if (t === other) {
        var v = t.value, c = v ? closed(v) : null;
        if (c) { t.value = ''; v = ''; say(c.text); }
        /* iPhone は、カレンダーを開いただけで「きょう」を入れてくる。えらんだことにしない */
        if (v === iso(TODAY)) { t.value = st.other; return; }
        else if (v && !okDay(v)) { v = ''; say('あしたからの日を、えらんでください。'); }
        if (v && st.days.indexOf(v) >= 0) v = '';
        /* 開き直して別の日をえらんだら、前の日は丸の付いた札にして残す */
        var old = v && again && st.other && st.other !== v ? st.other : '';
        if (v && st.days.length + (old ? 1 : 0) >= MAX) { t.value = st.other; say(FULL); return; }
        if (old) { st.days.push(old); other.parentNode.insertAdjacentHTML('beforebegin', tile(tileOf(old, two))); }
        if (v) again = false;
        if (v) {
          var bd = [parse(v)]; if (two && bd[0].getDay() === 6) bd.push(add(bd[0], 1));
          bd = bd.filter(busy);
          if (bd.length) say(bd.map(mdw).join('・') + 'は、もう予約が入っています。いっしょに潜れるかは、お返事でお伝えします。');
        }
        st.other = v; if (v) st.none = false;
      } else if (t.value === 'none') {
        st.none = t.checked; if (t.checked) { st.days = []; st.other = ''; }
      } else {
        if (t.checked) {
          if (st.days.length + (st.other ? 1 : 0) >= MAX) { t.checked = false; say(FULL); return; }
          st.days.push(t.value); st.none = false;
        } else st.days = st.days.filter(function (d) { return d !== t.value; });
      }
      changed(t);
    });
    host._sync = function () {
      $$('input[type=checkbox]', host).forEach(function (i) { i.checked = i.value === 'none' ? st.none : st.days.indexOf(i.value) >= 0; });
      other.value = st.other;
      var lab = other.parentNode;
      lab.classList.toggle('is-set', !!st.other);
      $('[data-other-top]', lab).textContent = st.other ? md(parse(st.other)) : 'ほかの日';
      $('[data-other-sub]', lab).textContent = st.other ? WD[parse(st.other).getDay()] : 'カレンダー';
    };
    host._sync();
  }

  /* 希望の日を、早い順に */
  function wanted(st) {
    var a = st.days.slice(); if (st.other && a.indexOf(st.other) < 0) a.push(st.other);
    return a.sort();
  }
  /* 日にちとして使ってよいか：本当にある日・きょうより後・休みでない */
  function okDay(s) { return isDay(s) && s > iso(TODAY) && !closed(s); }
  function whenText(st, two) {
    return wanted(st).map(function (d) { var t = dayText(d, two), e = add(parse(d), 1); return two && !st.split && t.indexOf('・') < 0 && !closed(iso(e)) && !busy(e) ? t + 'からの2日' : t; }).join('か、');
  }

  function message(base, st, two, note) {
    var w = whenText(st, two), p = st.people, t = '';
    if (w && p) t = '希望日は' + w + '、人数は' + p + 'です。';
    else if (w) t = '希望日は' + w + 'です。';
    else if (st.none && p) t = '日にちはまだ決めていなくて、人数は' + p + 'です。';
    else if (st.none) t = '日にちはまだ決めていません。';
    else if (p) t = '人数は' + p + 'です。';
    if (two && st.split) t += wanted(st).length > 1 ? '2日は、この中で分けて受けたいです。' : '2日は、日を分けて受けたいです。';
    if (two && st.own) t += '自分の器材を使います。';
    if (two && st.buddy && !st.own && st.people === '2名') t += 'バディ割を使いたいです。';
    note = (note || '').replace(/\s+/g, ' ').trim();
    return base + t + (note ? '\n' + note : '');
  }

  /* ---------- 日本語を、句の切れ目で折る ----------
     Chrome は css/page.css の word-break: auto-phrase で折れる。Safari（iPhone）と Firefox は未対応で、
     「送れ／ます」のように言葉の途中で折れるので、句の頭に <wbr> を入れて、そこだけで折る（文字は変わらない）。 */
  var PHRASE = !(window.CSS && CSS.supports && CSS.supports('word-break', 'auto-phrase')) && window.Intl && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
  function phrase(box) {
    if (!PHRASE || !box) return;
    var HEAD = /^(?:[一-龠々ァ-ヶA-Za-z0-9¥「『（]|[おご](?:$|[一-龠]))/, KANA = /[ぁ-ん]$/, list = [], n;
    var w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    while ((n = w.nextNode())) if (/[ぁ-んァ-ヶ一-龠]/.test(n.data)) list.push(n);
    /* 先に全部しらべてから、まとめて入れる（しらべる・入れる、を交互にすると、そのたびに画面を計算し直して重い） */
    list = list.map(function (t) {
      var p = t.parentElement;
      return !p || p.closest('script, style, noscript, textarea, option, svg, .nw') ? null : { t: t, p: p, d: getComputedStyle(p).display };
    }).filter(Boolean);
    list.forEach(function (x) {
      var t = x.t, p = x.p;
      if (/flex|grid/.test(x.d)) {
        /* じかに字が入った flex に <wbr> を入れると、字がばらばらの箱になる。字だけなら1つの箱に包む。
           span にしない：「.sh-chip span」のような見た目が中の箱にも付いて、札の枠が二重になった（2026-12-24・iPhone だけ） */
        if (p.childNodes.length > 1) { p.style.wordBreak = 'normal'; return; }
        var sp = document.createElement('sh-t'); p.appendChild(sp); sp.appendChild(t);
      }
      var before = t.previousSibling, last = before && before.nodeType === 1 && before.tagName !== 'BR' ? before.textContent.trim() : !before && x.d === 'inline' && p.previousSibling ? p.previousSibling.textContent : '';
      var f = document.createDocumentFragment(), run = '', cut = 0;
      Array.from(PHRASE.segment(t.data), function (s) { return s.segment; }).forEach(function (s) {
        var ok = /^＋/.test(s) || run.length > 9 && /^（/.test(s) || !/^(?:方|付け|合わせ|込み)/.test(s) && !(last === 'か' && /^[月所]/.test(s)) && (/[、。・！？」』）]$/.test(last) ? !/^[\s、。・！？」』）]/.test(s) : KANA.test(last) && !/^[おご]$|[一-龠][いえきけしちみめり]$/.test(last) && (HEAD.test(s) || (/^[はがをにもへ]$/.test(last) && /^[ぁ-ん]{2}/.test(s))));
        if (ok) { if (run) f.appendChild(document.createTextNode(run)); run = ''; f.appendChild(document.createElement('wbr')); cut++; }
        run += s; last = s;
      });
      if (!cut) return;
      if (run) f.appendChild(document.createTextNode(run));
      t.parentNode.replaceChild(f, t);
    });
  }

  /* 送る文を出す。日付（1/9(土)・10(日)）とかっこの途中で行が変わらないようにする（コピーする文は、そのまま） */
  function paper(el, text) {
    el.textContent = '';
    text.split(/(\d+\/\d+\([日月火水木金土]\)(?:・\d+(?:\/\d+)?\([日月火水木金土]\))?(?:か?、)?|（[^（）]{1,14}）)/).forEach(function (t, i) {
      if (!t) return;
      if (i % 2) { var s = document.createElement('span'); s.className = 'nw'; s.textContent = t; el.appendChild(s); } else el.appendChild(document.createTextNode(t));
    });
    phrase(el);
  }

  window.UmiShiori = { okDay: okDay, paper: paper, load: load, save: save, blank: blank, buildDays: buildDays, wanted: wanted, whenText: whenText, message: message, dayText: dayText, closed: closed, dryDay: dryDay, PEOPLE: PEOPLE };

  /* ==========================================================================
     しおりの本体（<div data-shiori>）
     ========================================================================== */
  $$('[data-shiori]').forEach(function (root) {
    var two = root.getAttribute('data-two') === '1';
    var fee = +root.getAttribute('data-fee'), rent = +(root.getAttribute('data-rent') || 0), days = +(root.getAttribute('data-days') || 1), buddy = +(root.getAttribute('data-buddy') || 0);
    var base = root.getAttribute('data-msg'), cat = root.getAttribute('data-cat'), from = root.getAttribute('data-from');
    var st = load(), touched = false, sent = false;
    try { sessionStorage.removeItem('umi-shiori-note'); } catch (e) {}

    /* 友だちから届いたしおり（?d=2027-01-09&n=2）を開く */
    var q = new URLSearchParams(location.search), gift = q.get('d');
    var giftN = /^[1-5]$/.test(q.get('n') || '') ? PEOPLE[+q.get('n') - 1] : '';
    if (okDay(gift) || giftN) {
      st = blank(); if (okDay(gift)) st.days = [gift];
      st.people = giftN; save(st);
    }

    var hosts = $$('[data-sh-days]', root), noteField = $('[data-sh-note]', root);
    var peopleInputs = $$('input[data-sh-people]', root), splitInputs = $$('input[data-sh-split]', root), own = $('input[data-sh-own]', root);
    var splitChip = $('input[data-sh-splitchip]', root), buddyIn = $('input[data-sh-buddy]', root), askIn = $$('input[data-sh-ask]', root), write = $('[data-sh-write]', root), noteBox = $('[data-sh-notebox]', root);
    var titleEl = $('[data-sh-title]', root), bar = $('.mobile-cta-bar'), slip = $('.sh__slip', root);
    var seen = { slip: false, cover: false, go: false, nobar: false }, coverGo = $('.sh-go', root);
    var askLine = $('.ask [data-line-msg]'), askHint = $('.ask .hint q'), askForm = $('.ask .ask-form-btn');
    var askMsg = askLine ? askLine.getAttribute('data-line-msg') : '', askHref = askForm ? askForm.getAttribute('href') : '';
    /* 下の固定バー：表紙と申し込みの紙では引っこめる。ただし、日にちをえらんだのに緑のボタンが画面の外なら出す */
    function barShow() {
      if (!bar || !slip || !('IntersectionObserver' in window)) return;
      var some = wanted(st).length > 0 || st.none || !!(ext && ext.some && ext.some());
      bar.hidden = seen.slip || (seen.nobar && !some) || (seen.cover && !(some && coverGo && !seen.go));
    }
    var exampleDay = (function () { var h = hosts[0], t = h ? tiles(h) : []; return t.length ? t[0].v : ''; })();

    /* 赤ペンで書く動きは、その字が画面に入った時に（えらんだ所からは見えないので） */
    var pen = !REDUCE && 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        pen.unobserve(e.target);
        $$('.is-wait', e.target).forEach(function (x, i) { setTimeout(function () { x.classList.remove('is-wait'); x.classList.add('is-new'); }, i * 160); });
      });
    }, { rootMargin: '0px 0px -18% 0px' }) : null;
    function write2(el, text, pop) {
      if (!el || el.textContent === text) return;
      el.textContent = text;
      if (!pop || !pen) return;
      var host = el.closest('table, p'); if (!host) return;
      el.classList.remove('is-new'); el.classList.add('is-wait'); pen.unobserve(host); pen.observe(host);
    }

    function set(sel, text) { $$('[data-sh-' + sel + ']', root).forEach(function (e) { e.textContent = text; }); }
    function show(sel, on) { $$('[data-sh-' + sel + ']', root).forEach(function (e) { e.hidden = !on; }); }

    /* 生き物：季節で写真を替える。丸を付けたものは、送る文に入る */
    var fishBox = $('[data-sh-fishes]', root), fishSet = {}, fishNow = '';
    if (fishBox) fishBox.getAttribute('data-sh-fishes').split('|').forEach(function (p) {
      var a = p.split('=');
      fishSet[a[0]] = a[1].split(',').map(function (x) { return x.split(':'); });
    });
    function season(k) {
      if (!fishBox || !fishSet[k]) return;
      var names = fishSet[k].map(function (f) { return f[1]; });
      st.fish = st.fish.filter(function (f) { return names.indexOf(f) >= 0; });
      set('season', k);
      $$('.sh-fish', fishBox).forEach(function (l, n) {
        var f = fishSet[k][n], i = $('input', l);
        if (fishNow !== k) { $('img', l).src = '/image/shiori/ikimono-' + f[0] + '.webp'; $('b', l).textContent = f[1]; i.value = f[1]; }
        i.checked = st.fish.indexOf(f[1]) >= 0;
      });
      fishNow = k;
    }
    /* 「えらぶ」部分があるページ（/advanced/・/specialty/）は、js/shiori-log.js が文とおかねを足す */
    var ext = window.UmiLog ? window.UmiLog(root, { changed: function (t) { changed(t); }, yen: yen }) : null;
    /* もらったしおりは、開いた時に1回だけ。住所に残すと、日を変えて読み直した時に元へ戻ってしまう */
    if ((gift || giftN || q.get('p')) && history.replaceState) history.replaceState(null, '', location.pathname + location.hash);
    /* パソコン：左の紙が画面より長い時は、下までとどく高さで止める */
    var cover0 = $('.sh__cover', root);
    var fit = function () { cover0.style.setProperty('--cv', innerHeight - cover0.offsetHeight - 8 + 'px'); };
    if (cover0) { fit(); window.addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(cover0); }
    function noteAll() {
      var n = noteField ? noteField.value.trim() : '';
      return (ext ? ext.text() : '') + st.asks.join('') + (fishBox && st.fish.length ? st.fish.join('、') + 'に会えたら、うれしいです。' : '') + n;
    }

    /* 日にちの札が無いページ（初心者ガイド）では、ほかのページでえらんだ日を文に入れない */
    function letter() { return message(base, ext ? Object.assign({}, st, { own: false, buddy: false }) : hosts.length ? st : Object.assign(blank(), { people: st.people, asks: st.asks }), two, noteAll()); }

    function render(pop) {
      hosts.forEach(function (h) { h._sync(); });
      peopleInputs.forEach(function (i) { i.checked = i.value === st.people; });
      splitInputs.forEach(function (i) { i.checked = (i.value === '1') === st.split; });
      if (own) own.checked = st.own;
      if (splitChip) splitChip.checked = st.split;
      askIn.forEach(function (i) { i.checked = st.asks.indexOf(i.value) >= 0; });

      var w = wanted(st), first = w[0] || exampleDay, d = first ? parse(first) : null, picked = w.length > 0;
      /* 題 */
      if (titleEl) {
        var t = picked ? dayText(first, two) : st.none ? 'いつかの週末' : d ? dayText(first, two) : '';
        write2(titleEl, t, pop);
        show('eg', !picked && !st.none);
        show('more', w.length > 1); set('more', w.length > 1 ? 'ほかに ' + w.slice(1).map(function (x) { return dayText(x, two); }).join('、') + ' も' : '');
      }
      if (d) {
        /* 同じ欄が2組あるページ（/advanced/ の線の絵と時間割）があるので、全部に書く。「まだ決まっていない」の時は、日付を消す */
        var blankDay = !picked && st.none;
        $$('[data-sh-d1]', root).forEach(function (e) { write2(e, blankDay ? '' : mdw(d), pop); });
        /* 2日目：つづけて休みの日だけ、日付を出す（平日や、お店の休みに当たる日は書かない） */
        var nx = add(d, 1);
        $$('[data-sh-d2]', root).forEach(function (e) { write2(e, blankDay ? '' : st.split || closed(iso(nx)) || busy(nx) ? '別の日' : off(d) && off(nx) ? mdw(nx) : '翌日など', pop); });
        var m = d.getMonth() + 1, s = SEA[m], mid = (s[0] + s[1]) / 2, dry = dryDay(first);
        set('month', m + '月'); set('sea', s[0] === s[1] ? String(s[0]) : s[0] + '〜' + s[1]); set('land', String(Math.round(s[2]))); set('seasrc', SEA_SRC[s[3]]);
        $$('[data-sh-tsea]', root).forEach(function (e) { e.style.setProperty('--t', mid); }); $$('[data-sh-tland]', root).forEach(function (e) { e.style.setProperty('--t', s[2]); });
        show('dry', dry); show('wet', !dry);
        show('warm', mid - s[2] >= 3);
        season(SEASON[m - 1]);
        show('winter', (picked ? w : [first]).some(dryDay));
      }
      show('go', picked || st.none);
      var set2 = w.length + 'つの' + (!two ? '日' : w.every(function (x) { return parse(x).getDay() === 6; }) ? '週末' : '日程');
      var which = w.length > 1 ? 'えらんだ' + set2 : picked ? dayText(first, two) : '';
      set('go', !picked ? '日にちを決めずに、聞いてみる' : w.length > 1 ? which + 'の空きを聞く' : 'この日の空きを聞く');
      /* その場の手ごたえ：緑のボタンの上に「1/16(土)・17(日)の、しおりができました」 */
      show('made', picked);
      var dayEl = $('[data-sh-day]', root), made = picked ? (w.length > 1 ? w.length + 'つの日' : which) : '';
      if (dayEl && dayEl.textContent !== made) {
        dayEl.textContent = made;
        if (pop) { var pp = dayEl.parentNode; pp.classList.remove('is-new'); void pp.offsetWidth; pp.classList.add('is-new'); }
      }
      /* おかね */
      var n = st.people ? PEOPLE.indexOf(st.people) + 1 : 1;
      var many = n > 1, pal = n === 2 && buddy && !st.own;   /* バディ割は、2人の時だけ計算する（3人からは、お返事で） */
      if (!pal && !st.own) st.buddy = false;
      if (buddyIn) buddyIn.checked = !!(pal && st.buddy);
      var less = pal && st.buddy ? buddy : 0, x = ext ? ext.money() : null, one = x ? x.one : fee + (st.own ? 0 : rent * days) - less;
      show('many', many); show('buddybox', !!pal); show('buddyrow', !!less);
      set('sumnote', x ? x.note : st.own ? '講習費だけ（レンタルなし）' : 'レンタルも入った総額'); if (!x) set('rent', st.own ? '¥0' : yen(rent * days)); set('one', yen(one)); set('total', yen(one * n));
      show('sum', many && n < 5); set('n', n + '人分'); show('five', n === 5);
      /* 申し込みの紙 */
      var text = letter();
      $$('[data-sh-letter]', root).forEach(function (e) { if (e.textContent !== HELLO + text) paper(e, HELLO + text); });
      set('slip', picked ? (w.length > 1 ? set2 : which) + 'の空きを、聞く。' : '空きを、聞く。');
      var go = '/contact/?from=' + encodeURIComponent(from) + '-shiori&category=' + encodeURIComponent(cat) + '#form';
      $$('[data-sh-form]', root).forEach(function (a) { a.setAttribute('href', go); });
      /* 「伝えたいこと」やひとことがある時は、文を URL に入れない（コピーずみなので、貼れば送れる） */
      var secret = st.asks.length > 0 || !!(noteField && noteField.value.trim());
      $$('[data-sh-talk]', root).forEach(function (a) { a.setAttribute('href', secret ? LINE_TALK.replace(/\?$/, '') : LINE_TALK + encodeURIComponent(HELLO + text)); });
      /* いちばん下の相談の帯にも、えらんだことを入れる（何もえらんでいなければ、元の文のまま）。
         data-line-msg には入れない：ほかのボタンがそれを読んで URL に入れるので、持病などの文がアクセス記録に残ってしまう */
      if (askLine) {
        var some2 = text !== base;
        if (askHint) askHint.textContent = some2 ? HELLO + text.replace('\n', '') : askMsg;
        if (askForm) askForm.setAttribute('href', some2 ? go : askHref);
      }
      /* 下の固定バー */
      if (bar && slip) {
        if (!$('.bar-plan', bar)) {
          bar.classList.add('is-shiori');
          bar.innerHTML = '<span class="bar-plan"><b data-bar-when></b><span data-bar-sum></span></span><a class="bar-go"></a>';
        }
        var some = picked || st.none, goA = $('.bar-go', bar), fixed = root.getAttribute('data-bar');
        if (fixed) {
          $('[data-bar-when]', bar).textContent = fixed; $('[data-bar-sum]', bar).textContent = root.getAttribute('data-bar-sub') || '';
          goA.textContent = root.getAttribute('data-bar-go'); goA.setAttribute('href', '#' + slip.id);
        } else {
        $('[data-bar-when]', bar).textContent = picked ? which : st.none ? '日にちは未定' : (x && x.from || yen(one)) + '（税込）';
        $('[data-bar-sum]', bar).textContent = !some ? x ? x.bar : (st.own ? '講習費だけ（レンタルなし）' : '器材レンタルも入った総額') : (st.people || 'ひとり') + '　' + (n < 5 ? yen(one * n) : '1名 ' + yen(one));
        goA.textContent = some ? '空きを聞く' : '日にちをえらぶ';
        goA.setAttribute('href', some ? '#' + slip.id : '#hi');
        var eb = ext && ext.bar ? ext.bar(some, n, st.people) : null;
        if (eb) { $('[data-bar-when]', bar).textContent = eb.when; $('[data-bar-sum]', bar).textContent = picked ? which + '　' + eb.sum : eb.sum; goA.textContent = eb.go; }
        }
      }
      if (ext) ext.render(pop);
      save(st);
      barShow();
    }

    /* きりとり：LINEかフォームを押すと、紙が切れる */
    function cut(on) {
      if (slip) slip.classList.toggle('is-cut', !!on);
      try { if (on) sessionStorage.setItem('umi-shiori-cut', from + ':' + Date.now()); else sessionStorage.removeItem('umi-shiori-cut'); } catch (e) {}
    }

    /* 押した札を、画面の同じ場所に残す：上の紙がのび縮みしても、画面が飛ばないように（iPhone の Safari は、自分では直さない）。
       札は、紙の外（/specialty/ の「これに丸」）にもあるので、ページ全体で聞く。日にちの札は、知らせを見せる動きがあるので外す */
    var heldEl = null, heldY = 0;
    function hold(el) { heldEl = el && el.getClientRects().length ? el : null; if (heldEl) heldY = heldEl.getBoundingClientRect().top; }
    function release() {
      var el = heldEl, a = document.activeElement; heldEl = null;
      if (el && !document.contains(el)) el = a && a.closest('label');      /* 作り直された札は、いまキーの場所がある方を見る */
      var d = el && el.getClientRects().length ? el.getBoundingClientRect().top - heldY : 0;
      if (Math.abs(d) >= 1) window.scrollBy(0, d);
    }
    document.addEventListener('change', function (e) { hold(e.target.closest('[data-sh-days]') ? null : e.target.closest('label') || e.target); }, true);
    window.addEventListener('change', release);

    function changed(t) {
      if (!touched) { touched = true; if (window.umiTap) window.umiTap('shiori'); }
      if (sent) { sent = false; show('done', false); cut(false); }
      render(true);
    }

    hosts.forEach(function (h) { buildDays(h, st, changed); });
    peopleInputs.forEach(function (i) { i.addEventListener('change', function () { st.people = i.value; changed(i); }); });
    splitInputs.forEach(function (i) { i.addEventListener('change', function () { st.split = i.value === '1'; changed(i); }); });
    if (splitChip) splitChip.addEventListener('change', function () { st.split = splitChip.checked; changed(splitChip); });
    if (buddyIn) buddyIn.addEventListener('change', function () { st.buddy = buddyIn.checked; changed(buddyIn); });
    /* 「子どもと」「旅行までに」は、聞かないと答えられないことがある。ひとこと欄を開いて、書くことの例を見せる */
    var noteLab = $('[data-sh-notelabel]', root), ph0 = noteField ? noteField.placeholder : '';
    askIn.forEach(function (i) {
      if (i.hasAttribute('data-ph')) i.addEventListener('change', function () {
        if (!noteBox || !noteField) return;
        if (i.checked) { noteBox.hidden = false; if (write) write.setAttribute('aria-expanded', 'true'); }
        noteLab.textContent = i.checked ? i.getAttribute('data-lab') : 'ひとこと'; noteField.placeholder = i.checked ? i.getAttribute('data-ph') : ph0;
      });
    });
    askIn.forEach(function (i) { i.addEventListener('change', function () { st.asks = askIn.filter(function (x) { return x.checked; }).map(function (x) { return x.value; }); changed(i); }); });
    if (write && noteBox) write.addEventListener('click', function () { noteBox.hidden = !noteBox.hidden; write.setAttribute('aria-expanded', String(!noteBox.hidden)); if (!noteBox.hidden && noteField) noteField.focus(); });
    if (own) own.addEventListener('change', function () { st.own = own.checked; changed(own); });
    if (fishBox) fishBox.addEventListener('change', function (e) {
      var v = e.target.value;
      st.fish = st.fish.filter(function (f) { return f !== v; });
      if (e.target.checked) st.fish.push(v);
      changed(e.target);
    });
    if (noteField) noteField.addEventListener('input', function () { render(false); });

    /* LINE：文をコピーして、そのまま友だち追加のページを開く（リンクは止めない） */
    $$('[data-sh-line]', root).forEach(function (a) {
      a.addEventListener('click', function () {
        var text = HELLO + letter();
        cut(true);
        var after = function (ok) {
          sent = true; show('done', true); show('stamp', ok); show('copytext', !ok);
          set('done-head', ok ? (PC ? 'パソコンのLINEなら、貼るだけ。' : 'あとは、LINEに貼るだけ。') : '下の文を長押しして、コピーしてください。');
          if (!ok) set('copytext', text);
          /* LINEから戻ったときに、次にすることが見えるように、画面の中へ */
          var box = $('[data-sh-done]', root); if (box) { try { box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'center' }); } catch (e) {} }
        };
        copy(text).then(function () { after(true); }, function () { after(false); });
      });
    });
    /* アプリの中のブラウザは、LINEから戻ると、ページを読み直すことがある。10分の間は、次の手順を出し直す（文は覚えない） */
    try {
      var was = (sessionStorage.getItem('umi-shiori-cut') || '').split(':');
      if (was[0] === from && Date.now() - was[1] < 600000) { sent = true; slip.classList.add('is-cut'); show('done', true); }
    } catch (e) {}
    /* 相談の帯のLINE：押した瞬間だけ、えらんだ文に入れかえる（コピーは js/page.js） */
    if (askLine) askLine.addEventListener('click', function () {
      var t = letter(); if (t === base) return;
      askLine.setAttribute('data-line-msg', HELLO + t);
      setTimeout(function () { askLine.setAttribute('data-line-msg', askMsg); }, 0);
    });
    /* 上の「予約・相談」とメニューのLINEは、このページの「きりとり」へ（えらんだ日や人数が、そのまま残る） */
    if (slip) $$('.site-header .nav-cta, .mobile-nav-cta .btn-line').forEach(function (a) {
      a.setAttribute('data-ask', 'off'); a.setAttribute('href', '#' + slip.id); a.removeAttribute('target');
    });
    /* ページの中へ飛ぶリンクは js/page.js が先に受けとるので、メニューが閉じない。ここで閉じる（Esc と同じ） */
    if (slip) document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('.mobile-nav a[href^="#"]');
      if (a) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    }, true);
    /* フォーム：ひとことは URL に残さず、タブの中で一度だけ渡す（js/contact.js が受け取る） */
    $$('[data-sh-form]', root).concat(askForm ? [askForm] : []).forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (a === askForm && letter() === base) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;            /* 別のタブでは控えを読めない */
        if (window.umiTap) window.umiTap('ask_form');
        if (slip && a !== askForm) slip.classList.add('is-cut');
        var n = noteAll();
        var plain = ext ? ext.text() : '';
        try {
          sessionStorage.setItem('umi-shiori-note', JSON.stringify({ t: Date.now() + 600000, n: n.slice(0, 480), b: base }));
          /* フォームを読み直した時のための控え。えらんだ講習だけで、「伝えたいこと」とひとことは入れない（more＝ほかにも書いてあった） */
          sessionStorage.setItem('umi-shiori-pick', JSON.stringify({ t: Date.now() + 3600000, n: plain.slice(0, 480), b: base, more: n !== plain }));
        } catch (e) {}
      });
    });
    /* いっしょに行く人へ、しおりを送る */
    $$('[data-sh-share]', root).forEach(function (b) {
      b.hidden = false;
      b.addEventListener('click', function () {
        var w = wanted(st)[0], u = new URL(location.pathname, 'https://miura-diving.com');
        if (w) u.searchParams.set('d', w);
        if (st.people) u.searchParams.set('n', String(PEOPLE.indexOf(st.people) + 1));
        if (ext && ext.share()) u.searchParams.set('p', ext.share());      /* えらんだ講習の名前だけ。器材やカード、ひとことは入れない */
        var text = (w ? dayText(w, two) + 'に、' : '') + root.getAttribute('data-share');
        if (window.umiTap) window.umiTap('shiori_share');
        var fb = function () { copy(text + '\n' + u.href).then(function () { b.textContent = 'コピーしました。貼って送れます'; setTimeout(function () { b.textContent = b.getAttribute('data-label'); }, 3600); }, function () {
          /* 共有もコピーもできないアプリの中：住所を出す */
          var u2 = $('[data-sh-url]', root) || b.parentNode.appendChild(document.createElement('span'));
          u2.setAttribute('data-sh-url', ''); u2.className = 'sh-url'; u2.textContent = u.href;
        }); };
        if (navigator.share && window.innerWidth < 960) navigator.share({ text: text, url: u.href }).catch(function (e) { if (!e || e.name !== 'AbortError') fb(); });
        else fb();
      });
    });
    /* 表紙（日にちの札）と申し込みの紙が見えている間は、下の固定バーを引っこめる（同じボタンを重ねない） */
    if (bar && slip && 'IntersectionObserver' in window) {
      var cover = $('.sh__cover', root);
      seen.cover = !!cover; bar.hidden = true;
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { seen[e.target === slip ? 'slip' : 'cover'] = e.isIntersecting; }); barShow();
      }, { rootMargin: '-12% 0px -22% 0px' });
      io.observe(slip); if (cover) io.observe(cover);
      /* 帯の値段と日にちが、その節の講習の物ではない所（レスキュー・プロコース・「アドバンスへ、つづけたい方へ。」）では、まだ何もえらんでいなければ引っこめる */
      var nb = $$('[data-sh-nobar]'), nbIn = [];
      var nbIo = new IntersectionObserver(function (es) {
        es.forEach(function (e) { nbIn = nbIn.filter(function (x) { return x !== e.target; }); if (e.isIntersecting) nbIn.push(e.target); });
        seen.nobar = nbIn.length > 0; barShow();
      }, { rootMargin: '-40% 0px -40% 0px' });
      nb.forEach(function (x) { nbIo.observe(x); });
      if (coverGo) new IntersectionObserver(function (es) { seen.go = es[es.length - 1].isIntersecting; barShow(); }, { threshold: .8 }).observe(coverGo);
    }
    window.addEventListener('pageshow', function (e) { if (e.persisted) { st = Object.assign(st, load()); if (!sent && slip) slip.classList.remove('is-cut'); render(false); } });
    root.classList.add('is-ready');
    render(false);
  });

  /* しおりのふちの札（講習の種類・.sh-tabs）が押された数。種類の名前はブログの札と同じ shiori_card で、ページの住所で見分ける（サーバーの決まりは増やさない） */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.sh-tabs a');
    if (a && !a.hasAttribute('aria-current') && window.umiTap) window.umiTap('shiori_card');
  }, true);

  if (PHRASE) { document.documentElement.classList.add('is-phrase'); phrase(document.getElementById('main')); }
})();
