/* ==========================================================================
   三浦 海の学校 — しおりの「えらぶ」部分（/advanced/・/specialty/・/refresh/・/fun-diving/）
   --------------------------------------------------------------------------
   js/shiori.js より先に読む。shiori.js が window.UmiLog(root, api) を呼び、返ってきた物を
   送る文・おかね・下のバーに入れる。日にち・人数・LINE・フォームは shiori.js の仕事。
   ・data-log="aow"：5本の組み方。ナビとディープは決まり、あと3本に丸。深さの線の絵と時間割が、赤ペンで決まる。
   ・data-log="sp" ：12コースから、受けたい物に丸（3つまで）。条件・本数・講習料の合計が出る。
   ・data-log="ref"：何年ぶりか・忘れたところに丸。時間割に、赤ペンの書きこみが入る。
   ・data-log="fun"：地図の海に丸 → 本数。時間割・写真・合計が、その海の物に替わる。
   ・料金と条件は、ここに書かない。HTML の data 属性が正（data-fee・data-need ほか）。
   ・えらんだ物は、このタブの中だけに覚える（sessionStorage）。
   ========================================================================== */
window.UmiLog = function (root, api) {
  'use strict';
  var kind = root.getAttribute('data-log');
  if (!kind) return null;
  var KEY = 'umi-log-' + kind, MAX = +(root.getAttribute('data-max') || 3);
  var ONE = ['gear', 'last', 'card', 'place', 'plan'];   /* 1つだけえらぶ札 */
  var linked = null;                                     /* 海と本数のように、つながっている札 */
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  /* 画面に出す文には、読点や「・」の後ろに見えない切れ目を入れる。Safari では、入れないと言葉の途中で折れたり、金額が画面の外へ押し出されたりする。
     送る文（text）には入れない */
  var soft = function (t) { return String(t).replace(/([、。・＆])(?=[^、。・」）])/g, '$1\u200B'); };
  var set = function (k, t) { t = soft(t); $$('[data-log-' + k + ']').forEach(function (e) { if (e.textContent !== t) e.textContent = t; }); };
  var show = function (k, on) { $$('[data-log-' + k + ']').forEach(function (e) { e.hidden = !on; }); };
  var page = document.getElementById('main') || document;

  /* 札（しおりの中）と、下の説明の「これに丸」は、同じ物。どちらを押しても、両方に丸が付く */
  var inputs = $$('input[data-log-pick]', page), info = Object.create(null), order = [];
  inputs.forEach(function (i) {
    if (!info[i.value] && i.hasAttribute('data-name')) { info[i.value] = i.dataset; order.push(i.value); }
  });
  var note = $('[data-log-full]');

  /* ---------- えらんだこと ---------- */
  var s = { picks: [], gear: '', last: '', card: '', place: '', plan: '', sea: false, more: false };
  try {
    var raw = JSON.parse(sessionStorage.getItem(KEY));
    if (raw && typeof raw === 'object') {
      s.picks = (Array.isArray(raw.picks) ? raw.picks : []).filter(function (p, n, a) { return info[p] && a.indexOf(p) === n; }).slice(0, MAX);
      ONE.forEach(function (k) {
        var hit = $$('input[data-log-' + k + ']').some(function (i) { return i.value === raw[k]; });
        if (hit) s[k] = raw[k];
      });
      s.sea = !!raw.sea; s.more = !!raw.more;
    }
    /* ファン ⇔ リフレッシュ：となりのページでえらんだ器材と「最後に潜ったのは」を引きつぐ（同じ札がある物だけ） */
    var near = { fun: 'ref', ref: 'fun' }[kind], other = !raw && near && JSON.parse(sessionStorage.getItem('umi-log-' + near));
    if (other) ['gear', 'last'].forEach(function (k) { if ($$('input[data-log-' + k + ']').some(function (i) { return i.value === other[k]; })) s[k] = other[k]; });
  } catch (e) {}
  if (s.picks.indexOf('any') >= 0) s.picks = ['any'];
  /* 友だちから届いたしおり（?p=night,deep）：知っている名前だけ */
  var gift = (new URLSearchParams(location.search).get('p') || '').split(',').filter(function (p, n, a) { return info[p] && a.indexOf(p) === n; }).slice(0, MAX);
  if (gift.length) { s = { picks: gift.indexOf('any') >= 0 ? ['any'] : gift, gear: '', last: '', card: '', place: '', plan: '', sea: false, more: false }; save(); }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

  var yen = api.yen;
  var ANY = 'any';                                       /* AOW の「おまかせ」 */
  inputs.forEach(function (i) {
    i.addEventListener('change', function () {
      var v = i.value; if (note) note.hidden = true;
      if (!i.checked) s.picks = s.picks.filter(function (p) { return p !== v; });
      else if (v === ANY) s.picks = [ANY];
      else {
        s.picks = s.picks.filter(function (p) { return p !== ANY; });
        if (s.picks.length >= MAX) {
          i.checked = false;
          var full = 'えらべるのは3つまでです。どれかをもう一度押すと、外せます。';
          if (note) { note.hidden = false; note.textContent = full; }
          toast(full);
          here(i, full);
          return;
        }
        s.picks.push(v);
      }
      here(i, s.picks.indexOf(v) >= 0 ? '' : null);
      api.changed(i);
    });
  });
  /* 知らせは、どこを見ていても目に入る所（下のバーのすぐ上）にも出す。読み上げは、札の下の role=status のほうで */
  var tip = null, tipT = 0;
  function toast(t) {
    if (!tip) { tip = document.createElement('p'); tip.className = 'sp-toast'; tip.setAttribute('aria-hidden', 'true'); root.appendChild(tip); }
    tip.textContent = t; tip.hidden = false; clearTimeout(tipT); tipT = setTimeout(function () { tip.hidden = true; }, 4200);
  }
  /* 下の説明の「これに丸」を押した人へ、その場で返事をする（しおりは、上にあって見えないので） */
  var said = null;
  function here(i, t) {
    if (root.contains(i)) return;
    if (said) said.parentNode.removeChild(said);
    said = null;
    if (t === null) return;
    said = document.createElement('p'); said.className = 'sp-here'; said.setAttribute('role', 'status');
    i.closest('li').appendChild(said);
    var box = said;                                       /* 空の箱を先に置いてから、文を入れる（読み上げに伝わるように） */
    setTimeout(function () {
      if (t) { box.textContent = t; return; }
      var a = document.createElement('a'); a.href = '#hi'; a.textContent = '日にちをえらぶ';
      box.appendChild(document.createTextNode('しおりに入れました。')); box.appendChild(a);
    }, 30);
  }
  ONE.forEach(function (k) {
    $$('input[data-log-' + k + ']').forEach(function (i) {
      i.addEventListener('change', function () { s[k] = i.value; if (linked) linked(k); api.changed(i); });
    });
  });
  function sync() {
    inputs.forEach(function (i) { i.checked = s.picks.indexOf(i.value) >= 0; });
    ONE.forEach(function (k) { $$('input[data-log-' + k + ']').forEach(function (i) { i.checked = i.value === s[k]; }); });
  }
  /* data-log-when="beach miya" のように書いた物は、当てはまる時だけ出す */
  var when = function (v) { $$('[data-log-when]').forEach(function (e) { e.hidden = e.getAttribute('data-log-when').split(' ').indexOf(v) < 0; }); };
  var more = $('input[data-log-more]');
  if (more) more.addEventListener('change', function () { s.more = more.checked; api.changed(more); });
  var names = function (list) { return list.map(function (p) { return info[p].name; }).join('・'); };
  var share = function () { return s.picks.join(','); }, some = function () { return s.picks.length > 0; };
  var GEAR = { own: '器材は、自分の物を使います。', rent: '器材は、全部借ります。', some: '器材は、一部だけ借ります。' };

  /* ==========================================================================
     アドバンス：5本の組み方
     ========================================================================== */
  if (kind === 'aow') {
    var rentDays = +(root.getAttribute('data-rent') || 0) * +(root.getAttribute('data-days') || 1), fee = +root.getAttribute('data-fee');
    var slots = $$('[data-log-dive]'), was = [];

    /* 1日目＝ビーチ3本（ナビ＋2つ）、2日目＝ボート2本（ディープ＋1つ）。
       ボートをえらんだら2日目に。ドライと中性浮力は、体を慣らす1本目に */
    var plan = function () {
      if (s.picks[0] === ANY) return [ANY, 'navi', ANY, 'deep', ANY];
      var p = s.picks.slice(), boat = p.indexOf('boat'), last = '';
      if (boat >= 0) last = p.splice(boat, 1)[0];
      else if (p.length === 3) { var i = 2; while (i > 0 && (p[i] === 'dry' || p[i] === 'ppb')) i--; last = p.splice(i, 1)[0]; }
      var warm = ['dry', 'ppb'].filter(function (k) { return p.indexOf(k) >= 0; })[0] || '';
      if (warm) p.splice(p.indexOf(warm), 1);
      var first = warm || p.shift() || '';
      return [first, 'navi', p.shift() || '', 'deep', last];
    };
    var FIX = { navi: 'ナビ', deep: 'ディープ', any: 'おまかせ' };
    var short = function (k) { return !k ? 'えらぶ' : FIX[k] || info[k].short; };
    var icon = function (k) { return k === 'navi' ? 'sp-compass' : k === 'deep' ? 'sp-deep' : k && k !== ANY ? info[k].icon : ''; };

    return {
      share: share,
      text: function () {
        var t = '';
        if (s.picks[0] === ANY) t += 'あと3本は、おまかせしたいです。';
        else if (s.picks.length) t += 'えらぶ3本は、' + names(s.picks) + (s.picks.length < 3 ? 'と、あとは相談したいです。' : 'が希望です。');
        return t + (GEAR[s.gear] || '') + (s.last ? '最後に潜ったのは、' + s.last + 'です。' : '');
      },
      money: function () {
        var rent = s.gear === 'rent' ? rentDays : 0;
        return { one: fee + rent, note: rent ? 'レンタルも入った総額' : s.gear === 'some' ? '講習費。借りる分は、お返事で' : 'ボートの船代も入った講習費', bar: rent ? 'レンタルも入った総額' : '船の料金も入った講習費' };
      },
      render: function (pop) {
        sync(); save();
        var p = plan();
        slots.forEach(function (li, n) {
          var k = p[n], b = $('b', li), img = $('img', li), on = !!k;
          var path = $$('[data-log-line]')[n];
          if (was[n] !== k) {
            b.textContent = short(k);
            var src = icon(k); img.hidden = !src; if (src) img.src = '/image/shiori/' + src + '.webp';
            li.classList.toggle('is-on', on); li.classList.toggle('is-any', k === ANY);
            if (path) {
              path.classList.remove('is-new'); path.classList.toggle('is-on', on);
              if (pop && on) { void path.getBoundingClientRect(); path.classList.add('is-new'); }
            }
            was[n] = k;
          }
        });
        var one = [p[0], p[2]].filter(function (k) { return k && k !== ANY; }), two = p[4] && p[4] !== ANY ? p[4] : '';
        set('day1', one.length ? '水中ナビと、' + names(one) + (one.length < 2 ? '。あと1本えらべます。' : '。') : '水中ナビと、えらんだ2本。');
        set('day2', two ? 'ディープと、' + names([two]) + '。' : 'ディープと、えらんだ1本。');
        var left = s.picks[0] === ANY ? 0 : MAX - s.picks.length;
        set('left', s.picks[0] === ANY ? '3本は、相談して決めましょう。' : left === MAX ? 'あと3本、えらべます。' : left ? 'あと' + left + '本、えらべます。' : '5本、そろいました。');
        show('left', s.picks.length > 0);
        show('rentrow', s.gear === 'rent'); show('somerow', s.gear === 'some'); show('plus', s.gear === 'some');
      }
    };
  }

  /* ==========================================================================
     リフレッシュ：何年ぶり・忘れたところ
     ========================================================================== */
  if (kind === 'ref') {
    var base = +root.getAttribute('data-fee'), day = +root.getAttribute('data-rent'), plus = +root.getAttribute('data-more');
    var order = $$('#shiori input[data-log-pick]').map(function (i) { return i.value; });
    var inOrder = function (l) { return l.slice().sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); }); };   /* 押した順でなく、ならんでいる順に書く */
    var lasts = $$('input[data-log-last]'), key = function () { var h = lasts.filter(function (i) { return i.value === s.last; })[0]; return h ? h.getAttribute('data-k') : 'none'; };
    /* 時間割の赤ペン：書きかわった時だけ、もう一度書く動き */
    var red = function (k, t, pop) {
      var e = $('[data-log-red="' + k + '"]'); t = soft(t); if (!e || e.textContent === t) return;
      e.textContent = t; e.hidden = !t; e.classList.remove('is-new');
      if (pop && t) { void e.offsetWidth; e.classList.add('is-new'); }
    };
    return {
      share: function () { return ''; },                 /* 忘れたことは、友だちへ送るしおりに入れない */
      some: some,                                        /* 「最後に潜ったのは」だけでは、下のバーを出さない（すぐ下に出る返事の言葉をかくすので） */
      text: function () {
        var t = s.last ? '最後に潜ったのは、' + s.last + 'です。' : '';
        if (s.picks[0] === ANY) t += '器材の使い方から、ぜんぶ復習したいです。';
        else if (s.picks.length) t += '復習したいのは、' + names(inOrder(s.picks)) + 'です。';
        return t + (GEAR[s.gear] || '') + (s.more ? '同じ日に、もう1本潜りたいです。' : '');
      },
      money: function () {
        var rent = s.gear === 'rent';
        return { one: base + (rent ? day : 0) + (s.more ? plus : 0), note: rent ? 'レンタルも入った総額' : s.gear === 'some' ? 'レンタルは別。借りる分は、お返事で' : 'ガイドもタンクも入った料金', bar: rent ? 'レンタルも入った総額' : '復習と、海の1本' + (s.more ? '、もう1本' : '') };
      },
      render: function (pop) {
        sync(); save(); if (more) more.checked = s.more;
        var k = key(), any = s.picks[0] === ANY, old = /^(y4|y10|yx)$/.test(k), wet = inOrder(s.picks).filter(function (p) { return p !== 'set' && p !== ANY; });
        when(k);
        red('land', any || s.picks.indexOf('set') >= 0 || old ? '器材の名前から、ゆっくり。' : '', pop);
        red('shallow', any ? 'ひとつずつ、ぜんぶ。' : wet.length ? names(wet) + 'から。' : '', pop);
        red('sea', s.more ? 'もう1本、いっしょに。' : '', pop);
        show('rentrow', s.gear === 'rent'); show('somerow', s.gear === 'some'); show('plus', s.gear === 'some'); show('morerow', s.more);
      }
    };
  }

  /* ==========================================================================
     ファンダイビング：地図の海 → 本数
     ========================================================================== */
  if (kind === 'fun') {
    var from0 = +root.getAttribute('data-fee'), rent1 = +root.getAttribute('data-rent'), P = Object.create(null), ids = [], map = $('[data-log-map]'), mapWas = null;
    $$('input[data-log-plan]').forEach(function (i) { P[i.value] = i.dataset; ids.push(i.value); });
    var cur = function () { return s.place === ANY ? null : P[s.plan] || null; };
    var firstOf = function (place) { return ids.filter(function (v) { return P[v].place === place; })[0] || ''; };
    linked = function (k) {
      if (k === 'plan') s.place = P[s.plan].place;
      if (k !== 'place') return;
      /* 海だけ替えた時は、同じ本数を残す（宮川湾のボート3本 → 城ヶ島のボート3本） */
      var had = P[s.plan], same = had && s.place !== ANY ? ids.filter(function (v) { return P[v].place === s.place && P[v].same === had.same; })[0] : '';
      s.plan = s.place === ANY ? '' : same || firstOf(s.place);
    };
    if (s.place && s.place !== ANY && !cur()) linked('place');
    /* 友だちから届いたしおり（?p=miya-2） */
    var g = new URLSearchParams(location.search).get('p') || '';
    if (P[g]) { s.plan = g; s.place = P[g].place; save(); }
    var tix = $$('input[data-sh-ask]').filter(function (i) { return /回数券/.test(i.value); })[0];
    var oneF = function () { var p = cur(); return (p ? +p.fee : from0) + (s.gear === 'rent' ? rent1 : 0); };
    return {
      share: function () { return s.plan; },
      some: function () { return !!s.place; },
      text: function () {
        var p = cur();
        return (p ? p.say + 'が希望です。' : s.place === ANY ? '海は、おまかせしたいです。' : '') + (GEAR[s.gear] || '') + (s.last ? '最後に潜ったのは、' + s.last + 'です。' : '');
      },
      money: function () {
        var r = s.gear === 'rent', b = cur() && cur().boat;
        return { one: oneF(), from: cur() ? '' : yen(oneF()) + '〜', note: tix && tix.checked ? '回数券を使う日の金額は、お返事で' : r ? 'レンタルも入った総額' : s.gear === 'some' ? 'レンタルは別。借りる分は、お返事で' : b ? '船もガイドもタンクも入った料金' : 'ガイドもタンクも入った料金', bar: r ? 'レンタルも入った総額' : cur() ? cur().short : 'ビーチ2本・ガイドつき' };
      },
      bar: function (hasDay, n, who) {
        var p = cur(); if (!s.place) return null;
        var o = oneF(), tail = p ? '' : '〜';
        return { when: p ? p.short : '海は、おまかせ', sum: (n > 4 ? '1名 ' + yen(o) : (n > 1 ? who + ' ' : '') + yen(o * n)) + tail + (hasDay ? '' : '（税込）'), go: hasDay ? '空きを聞く' : '日にちをえらぶ' };
      },
      render: function (pop) {
        sync(); save();
        var p = cur(), place = s.place || 'beach', d = p || P[firstOf('beach')], n = +d.n;
        when(place);
        if (map && mapWas !== s.place) { map.setAttribute('data-on', s.place); mapWas = s.place; if (pop) { map.classList.remove('is-new'); void map.offsetWidth; map.classList.add('is-new'); } }
        show('eg', !s.place); show('picked', !!s.place && s.place !== ANY);
        set('planname', s.place === ANY ? 'ファンダイビング' : d.short);
        set('fee', yen(+d.fee) + (s.place === ANY ? '〜' : ''));
        set('dive2', n < 3 ? '2本目' : n === 3 ? '2・3本目' : '2〜4本目');
        show('mix', !!(p && p.mix)); show('nomix', !(p && p.mix)); show('incboat', !!d.boat);
        show('rentrow', s.gear === 'rent'); show('somerow', s.gear === 'some'); show('plus', s.gear === 'some');
        show('blank', !!s.last && s.last !== '半年以内');
        if (s.place === ANY) $$('[data-sh-one], [data-sh-total]').forEach(function (e) { if (/\d$/.test(e.textContent)) e.textContent += '〜'; });
      }
    };
  }

  /* ==========================================================================
     スペシャルティ：やりたいことから
     ========================================================================== */
  var cards = $('[data-log-cards]'), tpl = $('template[data-log-card]'), cardWas = '';
  /* 学科だけでも取れるコース（エンリッチド・エア）は、海の2本を付けるかをえらべる */
  var feeOf = function (k) { return +(s.sea && info[k].fee2 || info[k].fee); };
  var total = function () { return s.picks.reduce(function (a, k) { return a + feeOf(k); }, 0); };
  /* レンタル：1日で終わる講習を1つだけの時は、日数がきまるので足す。ほかは、1日の値段だけ見せる */
  var RENT = +(root.getAttribute('data-rent') || 0);
  var rentKnown = function () { return s.gear === 'rent' && s.picks.length === 1 && !!info[s.picks[0]].day && !info[s.picks[0]].norent; };
  var one = function () { return total() + (rentKnown() ? RENT : 0); };
  var dives = function () { return s.picks.reduce(function (a, k) { var m = /海で(?:.*、)?(\d+)本/.exec(s.sea && info[k].dives2 || info[k].dives || '') || /(\d+)本/.exec(info[k].dives || ''); return a + (m ? +m[1] : 0); }, 0); };
  /* いまのカードで足りない時だけ、先に要る物を言う */
  var needOf = function (k) { return s.card === 'owd' && info[k].need || ''; };
  function drawCards() {
    var sig = s.picks.join() + '|' + s.card + '|' + s.sea;
    if (!cards || !tpl || sig === cardWas) return;
    var before = cardWas.split('|')[0].split(',');
    cardWas = sig;
    var list = s.picks.length ? s.picks : [order[0]];
    cards.textContent = '';
    list.forEach(function (k) {
      var d = info[k], n = tpl.content.cloneNode(true), li = n.firstElementChild, q = function (x) { return li.querySelector('[data-c-' + x + ']'); };
      q('img').src = '/image/shiori/' + d.icon + '.webp';
      q('name').textContent = d.name; q('fee').textContent = yen(feeOf(k));
      q('say').textContent = d.say;
      var me = q('meta'); me.textContent = '';
      [s.sea && d.dives2 || d.dives, d.age, d.day].filter(Boolean).forEach(function (t) { var x = document.createElement('span'); x.textContent = t; me.appendChild(x); me.appendChild(document.createTextNode(' ')); });
      q('cond').textContent = d.cond || ''; q('cond').hidden = !d.cond;
      var need = needOf(k); q('need').textContent = need; q('need').hidden = !need;
      if (need && d.needUrl) { var g = document.createElement('a'); g.href = d.needUrl; g.textContent = d.needGo; q('need').appendChild(g); }
      var a = q('more'); a.href = '#' + d.id; a.setAttribute('aria-label', d.name + 'のくわしい中身へ');
      if (d.fee2) {
        var lab = q('sea'), box = lab.querySelector('input'); lab.hidden = false; box.checked = s.sea;
        lab.querySelector('span').textContent = '海で2本潜る分も付ける（' + yen(+d.fee2) + '）';
        box.addEventListener('change', function () { s.sea = box.checked; api.changed(box); var again = $('[data-c-sea] input', cards); if (again) again.focus({ preventScroll: true }); });
      }
      if (s.picks.length && before.indexOf(k) < 0) li.classList.add('is-new');
      cards.appendChild(n);
    });
  }
  /* マスター・スクーバ・ダイバーのスタンプ台紙。送る文には入れない */
  var stamps = $$('[data-log-stamp]', page), stampSay = page.querySelector('[data-log-stampsay]'), stampAsk = page.querySelector('[data-log-stampask]');
  stamps.forEach(function (i) {
    i.addEventListener('change', function () {
      var left = stamps.filter(function (x) { return !x.checked; }).length;
      if (stampSay) stampSay.textContent = left === stamps.length ? '持っている物に、はんこを。' : left ? 'マスターまで、あと' + left + 'つ。' : 'そろいました。カードの申請のしかたを、LINEで聞いてください。';
      var have = stamps.filter(function (x) { return x.checked; }).map(function (x) { return x.getAttribute('data-name'); });
      if (stampAsk) stampAsk.setAttribute('data-line-msg', 'マスター・スクーバ・ダイバーをめざしています。' + (have.length ? '持っているのは、' + have.join('・') + 'です。' : '') + (left ? 'あと何が要るか、教えてください。' : 'カードの申請のしかたを、教えてください。'));
    });
  });
  var CARD = { owd: 'オープンウォーター', aow: 'アドバンス', res: 'レスキュー以上' };

  return {
    share: share, some: some,
    text: function () {
      var t = s.picks.length ? '受けたいのは、' + s.picks.map(function (k) { return info[k].name + (info[k].fee2 ? (s.sea ? '（海で2本付き）' : '（学科のみ）') : ''); }).join('、') + 'です。' : '';
      return t + (s.card ? 'いまのカードは、' + CARD[s.card] + 'です。' : '') + (GEAR[s.gear] || '');
    },
    money: function () {
      var n = s.picks.length, t = one();
      return { one: n ? t : +root.getAttribute('data-fee'), from: n ? '' : root.getAttribute('data-from-yen'), note: rentKnown() ? 'レンタルも入った合計' : '講習料の合計', bar: '教材・船・申請料も入った講習料' };
    },
    /* 下のバー：コースをえらんだのに日にちがまだなら、日にちの札へ */
    bar: function (hasDay, n, who) {
      var c = s.picks.length; if (!c) return null;
      var sum = n > 4 ? '1名 ' + yen(one()) : (n > 1 ? who + ' ' : '') + yen(one() * n);
      return { when: c > 1 ? c + 'つの講習' : names(s.picks), sum: sum + (hasDay ? '' : '（税込）'), go: hasDay ? '空きを聞く' : '日にちをえらぶ' };
    },
    render: function () {
      sync(); save(); drawCards();
      var n = s.picks.length;
      show('picked', n > 0); show('nopick', !n); show('sumrow', n > 1);
      set('n', n > 1 ? n + 'つの講習で' : '');
      set('made', names(s.picks));
      set('sum', yen(n ? total() : feeOf(order[0])));
      set('sumlabel', n > 1 ? '講習料（' + n + 'コース）' : '講習料');
      set('sumname', n ? names(s.picks) : 'たとえば、' + info[order[0]].name);
      var dv = dives(), needs = s.picks.filter(needOf);
      set('divesum', '合わせて、海で' + dv + '本。1日に3本までなので、何日かに分けます。'); show('divesum', dv > 3);
      set('needsay', needs.map(function (k) { return info[k].name + '：' + needOf(k); }).join('')); show('needsay', needs.length > 0);
      show('rentrow', s.gear === 'rent'); show('somerow', s.gear === 'some');
      set('rentnote', rentKnown() ? 'フルセット・1日' : 'フルセット。日数がきまってから、合計に足します'); set('rentsum', rentKnown() ? yen(RENT) : '＋1日' + yen(RENT));
      set('goto', n > 1 ? n + 'つの中身と、日にちへ' : 'この講習の中身と、日にちへ');
    }
  };
};
