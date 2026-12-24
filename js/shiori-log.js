/* ==========================================================================
   三浦 海の学校 — しおりの「えらぶ」部分（/advanced/・/specialty/ だけ）
   --------------------------------------------------------------------------
   js/shiori.js より先に読む。shiori.js が window.UmiLog(root, api) を呼び、返ってきた物を
   送る文・おかね・下のバーに入れる。日にち・人数・LINE・フォームは shiori.js の仕事。
   ・data-log="aow"：5本の組み方。ナビとディープは決まり、あと3本に丸。深さの線の絵と時間割が、赤ペンで決まる。
   ・data-log="sp" ：12コースから、受けたい物に丸（3つまで）。条件・本数・講習料の合計が出る。
   ・料金と条件は、ここに書かない。HTML の data 属性が正（data-fee・data-need ほか）。
   ・えらんだ物は、このタブの中だけに覚える（sessionStorage）。
   ========================================================================== */
window.UmiLog = function (root, api) {
  'use strict';
  var kind = root.getAttribute('data-log');
  if (!kind) return null;
  var KEY = 'umi-log-' + kind, MAX = 3;
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  var set = function (k, t) { $$('[data-log-' + k + ']').forEach(function (e) { if (e.textContent !== t) e.textContent = t; }); };
  var show = function (k, on) { $$('[data-log-' + k + ']').forEach(function (e) { e.hidden = !on; }); };
  var page = document.getElementById('main') || document;

  /* 札（しおりの中）と、下の説明の「これに丸」は、同じ物。どちらを押しても、両方に丸が付く */
  var inputs = $$('input[data-log-pick]', page), info = {}, order = [];
  inputs.forEach(function (i) {
    if (!info[i.value] && i.hasAttribute('data-name')) { info[i.value] = i.dataset; order.push(i.value); }
  });
  var note = $('[data-log-full]');

  /* ---------- えらんだこと ---------- */
  var s = { picks: [], gear: '', last: '', card: '', sea: false };
  try {
    var raw = JSON.parse(sessionStorage.getItem(KEY));
    if (raw && typeof raw === 'object') {
      s.picks = (Array.isArray(raw.picks) ? raw.picks : []).filter(function (p, n, a) { return info[p] && a.indexOf(p) === n; }).slice(0, MAX);
      ['gear', 'last', 'card'].forEach(function (k) {
        var hit = $$('input[data-log-' + k + ']').some(function (i) { return i.value === raw[k]; });
        if (hit) s[k] = raw[k];
      });
      s.sea = !!raw.sea;
    }
  } catch (e) {}
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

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
          here(i, full);
          return;
        }
        s.picks.push(v);
      }
      here(i, s.picks.indexOf(v) >= 0 ? '' : null);
      api.changed(i);
    });
  });
  /* 下の説明の「これに丸」を押した人へ、その場で返事をする（しおりは、上にあって見えないので） */
  var said = null;
  function here(i, t) {
    if (root.contains(i)) return;
    if (said) said.parentNode.removeChild(said);
    said = null;
    if (t === null) return;
    said = document.createElement('p'); said.className = 'sp-here'; said.setAttribute('role', 'status');
    if (t) said.textContent = t;
    else { var a = document.createElement('a'); a.href = '#hi'; a.textContent = '日にちをえらぶ'; said.appendChild(document.createTextNode('しおりに入れました。')); said.appendChild(a); }
    i.closest('li').appendChild(said);
  }
  ['gear', 'last', 'card'].forEach(function (k) {
    $$('input[data-log-' + k + ']').forEach(function (i) {
      i.addEventListener('change', function () { s[k] = i.value; api.changed(i); });
    });
  });
  function sync() {
    inputs.forEach(function (i) { i.checked = s.picks.indexOf(i.value) >= 0; });
    ['gear', 'last', 'card'].forEach(function (k) { $$('input[data-log-' + k + ']').forEach(function (i) { i.checked = i.value === s[k]; }); });
  }
  var names = function (list) { return list.map(function (p) { return info[p].name; }).join('・'); };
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
      if (boat >= 0) last = p.splice(boat, 1)[0]; else if (p.length === 3) last = p.pop();
      var warm = ['dry', 'ppb'].filter(function (k) { return p.indexOf(k) >= 0; })[0] || '';
      if (warm) p.splice(p.indexOf(warm), 1);
      var first = warm || p.shift() || '';
      return [first, 'navi', p.shift() || '', 'deep', last];
    };
    var FIX = { navi: 'ナビ', deep: 'ディープ', any: 'おまかせ' };
    var short = function (k) { return !k ? 'えらぶ' : FIX[k] || info[k].short; };
    var icon = function (k) { return k === 'navi' ? 'sp-compass' : k === 'deep' ? 'sp-deep' : k && k !== ANY ? info[k].icon : ''; };

    return {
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
        show('rentrow', s.gear === 'rent'); show('somerow', s.gear === 'some');
      }
    };
  }

  /* ==========================================================================
     スペシャルティ：やりたいことから
     ========================================================================== */
  var cards = $('[data-log-cards]'), tpl = $('template[data-log-card]'), cardWas = '';
  var yen = api.yen;
  /* 学科だけでも取れるコース（エンリッチド・エア）は、海の2本を付けるかをえらべる */
  var feeOf = function (k) { return +(s.sea && info[k].fee2 || info[k].fee); };
  var total = function () { return s.picks.reduce(function (a, k) { return a + feeOf(k); }, 0); };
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
      q('meta').textContent = [s.sea && d.dives2 || d.dives, d.age, d.day].filter(Boolean).join('・');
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
  var stamps = $$('[data-log-stamp]', page), stampSay = page.querySelector('[data-log-stampsay]');
  stamps.forEach(function (i) {
    i.addEventListener('change', function () {
      var left = stamps.filter(function (x) { return !x.checked; }).length;
      if (stampSay) stampSay.textContent = left === stamps.length ? '持っている物に、はんこを。' : left ? 'マスターまで、あと' + left + 'つ。' : 'そろいました。カードの申請は、LINEで聞いてください。';
    });
  });
  /* パソコン：左のページ（12の札）が画面より長い時は、下までとどく高さで止める */
  var cover = $('.sh__cover');
  var fit = function () { cover.style.setProperty('--cv', innerHeight - cover.offsetHeight - 8 + 'px'); };
  if (cover) { fit(); addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(cover); }
  var CARD = { owd: 'オープンウォーター', aow: 'アドバンス', res: 'レスキュー以上' };

  return {
    text: function () {
      var t = s.picks.length ? '受けたいのは、' + s.picks.map(function (k) { return info[k].name + (info[k].fee2 ? (s.sea ? '（海で2本付き）' : '（学科のみ）') : ''); }).join('、') + 'です。' : '';
      return t + (s.card ? 'いまのカードは、' + CARD[s.card] + 'です。' : '') + (GEAR[s.gear] || '');
    },
    money: function () {
      var n = s.picks.length, t = total();
      return { one: n ? t : +root.getAttribute('data-fee'), from: n ? '' : root.getAttribute('data-from-yen'), note: '講習料の合計', bar: '教材・船・申請料も入った講習料' };
    },
    /* 下のバー：コースをえらんだのに日にちがまだなら、日にちの札へ */
    bar: function (hasDay) { return s.picks.length ? { when: names(s.picks), sum: yen(total()) + (hasDay ? '' : '（税込）'), go: hasDay ? '空きを聞く' : '日にちをえらぶ' } : null; },
    render: function () {
      sync(); save(); drawCards();
      var n = s.picks.length;
      show('picked', n > 0); show('nopick', !n); show('sumrow', n > 1);
      set('n', n > 1 ? n + 'つの講習で' : '');
      set('made', names(s.picks));
      set('sum', yen(n ? total() : feeOf(order[0])));
      set('sumlabel', n > 1 ? '講習料（' + n + 'コース）' : '講習料');
      set('sumname', n ? names(s.picks) : 'たとえば、' + info[order[0]].name);
      set('goto', n > 1 ? n + 'つの中身と、日にちへ' : 'この講習の中身と、日にちへ');
    }
  };
};
