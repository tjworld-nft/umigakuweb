/* ==========================================================================
   三浦 海の学校 — 予約・お問い合わせフォーム（contact/）
   ・?from= … 流入元を hidden の ref に（英数字・ハイフン・下線のみ・32字まで）
   ・?category=体験ダイビング&date=2027-01-09&people=2名 … えらんだ内容を、先に入れておく
   ・?msg=… … 定型文を入れる。自由に書いた文は ?draft= とタブ内の一時保存で受けとる（js/ask.js）。
   ・しおり（js/shiori.js）でえらんだ日・人数・ひとことは、同じタブの中の控えから受けとる。
   ・送る文（message）は、種別・希望日・人数・書いた文から、送る直前に組み立てる。
   ・送信前にサーバー発行のトークンを取得。エラーのときも、書いた内容は消さない。
   項目名 name/kana/email/phone/category/date/people/message/ref は変えない。
   ========================================================================== */
(function () {
  'use strict';
  var params = new URLSearchParams(window.location.search);
  var form = document.getElementById('contactForm');
  if (!form) return;
  var S = window.UmiShiori || null;                 /* js/shiori.js が読めないときは、日付の欄だけで動く */
  var id = function (x) { return document.getElementById(x); };

  // 入力欄の上にもう一つ「予約フォーム」を重ねない。
  var bar = document.querySelector('.mobile-cta-bar');
  var section = document.querySelector('.sh--form') || id('form');
  if (bar && section && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      bar.hidden = entries[entries.length - 1].isIntersecting;
    }).observe(section);
  }

  var from = (params.get('from') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  if (from) id('refSource').value = from;

  var radios = Array.prototype.slice.call(form.querySelectorAll('input[name="category"]'));
  var peopleR = Array.prototype.slice.call(form.querySelectorAll('input[name="people"]'));
  var dateField = id('date'), msgField = id('message'), letter = id('letter');
  var catNow = function () { var c = form.querySelector('input[name="category"]:checked'); return c ? c.value : ''; };
  var catText = function (v) {
    for (var i = 0; i < radios.length; i++) if (radios[i].value === v) {
      /* 小さい字（値段など）だけ外す。先頭の字だけを読むと、iPhone では折れ目が入って「迷っている・」で切れる（2026-12-24） */
      return Array.from(radios[i].nextElementSibling.childNodes).filter(function (n) { return n.nodeName !== 'SMALL'; }).map(function (n) { return n.textContent; }).join('');
    }
    return '';
  };

  /* ---------- 先に入れておくもの ---------- */
  var cat = params.get('category') || '';
  radios.forEach(function (r) { if (r.value === cat) r.checked = true; });
  if (!catNow()) cat = '';

  var viaShiori = /-shiori$/.test(from), viaAsk = /-ask$/.test(from);
  var st = S ? S.load() : { days: [], other: '', none: false, people: '', split: false, own: false };
  var qd = params.get('date') || '', qp = params.get('people') || '';
  var isIso = /^\d{4}-\d{2}-\d{2}$/;
  if (viaAsk || qd) { st.days = (S ? S.okDay(qd) : isIso.test(qd)) ? [qd] : []; st.other = ''; st.none = false; }
  if (viaAsk || qp) st.people = qp;
  peopleR.forEach(function (r) { r.checked = r.value === st.people; });
  if (!form.querySelector('input[name="people"]:checked')) st.people = '';

  /* 前のページで書いた文。raw = 文の全部が入っている（こちらで足さない） */
  var raw = false, extraBase = '', missingNote = false;
  var pm = (params.get('msg') || '').replace(/\r\n?/g, '\n').slice(0, 600);
  var draftId = params.get('draft');
  if (draftId) {
    missingNote = true;
    try {
      var saved = JSON.parse(sessionStorage.getItem('umi-ask-draft'));
      if (saved && saved.id === draftId) {
        sessionStorage.removeItem('umi-ask-draft');
        if (saved.expires > Date.now() && typeof saved.text === 'string') { pm = saved.text.slice(0, 600); missingNote = false; }
      }
    } catch (e) { /* タブの保存領域を使えなければ定型文を生かす */ }
  }
  if (pm && !msgField.value) { msgField.value = pm; raw = true; }
  /* しおりの「伝えたいこと」とひとこと。どこから来ても必ず消し、使うのは、しおりから来た時だけ */
  {
    try {
      var n = JSON.parse(sessionStorage.getItem('umi-shiori-note'));
      sessionStorage.removeItem('umi-shiori-note');
      if (viaShiori && n && n.t > Date.now()) {
        if (typeof n.n === 'string' && n.n && !msgField.value) msgField.value = n.n.slice(0, 480);
        if (typeof n.b === 'string') extraBase = n.b.slice(0, 120);
      }
    } catch (e) {}
  }
  /* 読み直した時：えらんだ講習だけは、もう一度入れる。「伝えたいこと」は覚えていないので、そのことを知らせる */
  var lostNote = false;
  if (viaShiori && !extraBase) {
    try {
      var k = JSON.parse(sessionStorage.getItem('umi-shiori-pick'));
      if (k && k.t > Date.now() && typeof k.b === 'string') {
        extraBase = k.b.slice(0, 120);
        if (typeof k.n === 'string' && k.n && !msgField.value) msgField.value = k.n.slice(0, 480);
        lostNote = !!k.more;
      }
    } catch (e) {}
  }
  var first = { date: '', people: st.people, cat: cat };

  /* ---------- 送る文 ---------- */
  var BASE = {
    '体験ダイビング': '体験ダイビングの空きを知りたいです。',
    'OWDライセンス': 'ライセンス講習（オープンウォーター）の空きを知りたいです。',
    'AOWライセンス': 'アドバンス・スペシャルティ講習の日程を相談したいです。',
    'ファンダイビング': 'ファンダイビングの空きを知りたいです。',
    'リフレッシュ': 'リフレッシュダイビングの内容と日程を相談したいです。',
    'マリンアクティビティ': 'スノーケリングの空きを知りたいです。'
  };
  var TWO = { 'OWDライセンス': 1, 'AOWライセンス': 1 };
  var SP = /^specialty/.test(from);
  if (SP) TWO['AOWライセンス'] = 0;   /* スペシャルティは、1日ずつえらぶ */
  var base = function () { var c = catNow(); return (extraBase && c === cat ? extraBase : BASE[c]) || ''; };
  function auto() {
    var c = catNow(), two = !!TWO[c];
    var x = { days: st.days, other: st.other, none: st.none, people: st.people, split: st.split && two, own: st.own && c === 'OWDライセンス', buddy: st.buddy && c === 'OWDライセンス' };
    if (c === '書籍・講座') x = { days: [], other: '', none: false, people: '', split: false, own: false, buddy: false };
    if (S) return S.message(base(), x, two, '');
    return base() + (dateField.value ? '希望日は' + dateField.value.replace(/-/g, '/') + 'です。' : '') + (x.people ? '人数は' + x.people + 'です。' : '');
  }
  /* 自分で書くことが要る種別（迷っている・質問だけ／本・講座） */
  function talkNow() { var c = catNow(); return c === '書籍・講座' || (c === 'その他' && !base()); }
  function compose() {
    var own = msgField.value.replace(/\r\n?/g, '\n').trim(), who = id('name').value.replace(/\s+/g, ' ').trim();
    /* 頭にお名前を入れる（手紙として自然に読めるように） */
    if (!raw) { var a = (auto() + (own ? '\n' + own : '')).trim(); return a && who ? who + 'です。\n' + a : a; }
    /* 前のページの文をそのまま送るとき：あとで変えた所だけ足す */
    var c = catNow(), diff = [];
    if (dateField.value !== first.date) diff.push(dateField.value ? '希望日は' + (S ? S.whenText(st, !!TWO[c]) : dateField.value) : '希望日は未定');
    if (st.people !== first.people && st.people) diff.push('人数は' + st.people);
    if (first.cat && c !== first.cat) diff.unshift('コースは「' + catText(c) + '」');
    return (own + (diff.length ? '\n（変えたところ：' + diff.join('、') + '）' : '') + (own && who ? '\n' + who : '')).trim();
  }

  /* ---------- 日にちの札 ---------- */
  var host = form.querySelector('[data-sh-days]'), kind = '';
  function days() {
    var k = TWO[catNow()] ? 'weekend' : 'single';
    if (!S) { var f = id('dateFallback'); if (f && !f._on) { f._on = 1; f.addEventListener('change', function () { dateField.value = f.value; paint(); }); } return; }
    if (k === kind) { host._sync(); return; }
    kind = k;
    var old = host.nextElementSibling;
    if (old && old.classList.contains('sh-closed')) old.remove();
    var fresh = host.cloneNode(false);
    fresh.setAttribute('data-sh-kind', k); fresh.setAttribute('data-sh-lead', k === 'weekend' ? '7' : '3');
    host.parentNode.replaceChild(fresh, host); host = fresh;
    S.buildDays(host, st, function () { host._sync(); paint(); });
  }

  /* 書く箱は、中の文が全部見える高さに */
  function grow() { var m = msgField.style; m.overflow = 'hidden'; m.height = 'auto'; m.height = Math.min(msgField.scrollHeight + 4, 420) + 'px'; m.overflow = ''; }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', grow);   /* 字のファイルが届くと、行の数が変わる */
  function paint() {
    if (submitting) return;
    var c = catNow(), w = S ? S.wanted(st) : [];
    if (S) dateField.value = c === '書籍・講座' ? '' : w[0] || '';
    var book = c === '書籍・講座', talk = talkNow();
    if (!compact) { id('g-date').hidden = book; id('g-people').hidden = book; }
    id('msgLabel').textContent = raw ? '送る文' : '聞きたいこと';
    var must = raw || talk, mark = id('msgMark');
    mark.textContent = must ? '必須' : 'なくても大丈夫'; mark.className = must ? 'sf-req' : 'sf-opt';
    id('submitText').textContent = talk || !c ? 'この内容で送る' : 'この内容で、空きを聞く';
    var winter = id('winterNote');
    if (winter) winter.hidden = !(S && c === '体験ダイビング' && w.some(S.dryDay));
    if (S) S.paper(letter, compose()); else letter.textContent = compose();
    letter.hidden = (raw || compact) && !/（変えたところ/.test(letter.textContent) || !letter.textContent;   /* 上に「えらんだ内容」と書いた文が見えている時は、同じ文を2回見せない */
    var kyozai = id('kyozai'); if (kyozai) kyozai.hidden = !!c && !/ライセンス/.test(c);
    grow();
    if (S) S.save(st);
    if (compact) sumText();
  }

  /* ---------- えらんだ内容を1枚にまとめる（しおり・相談シートから来たとき） ---------- */
  var sum = id('sfSummary'), compact = false;
  function sumText() {
    var c = catNow(), a = [c === 'AOWライセンス' && viaShiori ? (SP ? 'スペシャルティ講習' : 'アドバンス講習') : catText(c)], t = S ? S.whenText(st, !!TWO[c]) : dateField.value;
    a.push(t || '日にちは未定'); if (st.people) a.push(st.people);
    id('sfSummaryText').textContent = a.join('　');
  }
  function open() {
    if (!compact) return;
    compact = false; sum.hidden = true;
    ['g-category', 'g-date', 'g-people'].forEach(function (x) { id(x).hidden = false; });
    paint();
  }
  id('sfChange').addEventListener('click', function () { open(); var r = form.querySelector('input[name="category"]:checked'); if (r) r.focus(); });

  days();
  paint();
  first.date = dateField.value;
  if (cat && (viaShiori || viaAsk)) {
    compact = true; sum.hidden = false;
    ['g-category', 'g-date', 'g-people'].forEach(function (x) { id(x).hidden = true; });
    paint();
  }
  if (missingNote || lostNote) {
    var warning = document.createElement('p');
    warning.className = 'sf-err'; warning.setAttribute('role', 'alert');
    warning.textContent = lostNote ? 'ページを読み直したので、「伝えたいこと」と「ひとこと」が消えました。下の欄に、もう一度お書きください。' : '前のページで書いた「ひとこと」を引き継げませんでした。お手数ですが、下の欄にもう一度お書きください。';
    form.insertBefore(warning, form.firstChild);
  }

  form.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'category') { days(); err('category', ''); paint(); }
    if (t.name === 'people') { st.people = t.value; paint(); }
  });
  msgField.addEventListener('input', function () { err('message', ''); paint(); });
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    if (S) { st = Object.assign(st, S.load()); host._sync(); }
    peopleR.forEach(function (r) { r.checked = r.value === st.people; });
    paint();
  });

  /* ---------- たしかめる（欄の横に、直し方を出す） ---------- */
  form.noValidate = true;
  function err(key, text) {
    var p = id(key + '-err'); if (!p) return;
    p.textContent = text; p.hidden = !text;
    var f = id(key); if (f && f.setAttribute) { if (text) f.setAttribute('aria-invalid', 'true'); else f.removeAttribute('aria-invalid'); }
  }
  var nameF = id('name'), mailF = id('email'), tip = id('email-tip');
  function mail(v) {
    /* 全角で打った英数字と＠を半角に。間に入った空白も取る */
    return v.replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[\s　]+/g, '');
  }
  var DOMAIN = { 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.co.jp': 'gmail.com', 'gmail.jp': 'gmail.com', 'gmai.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'gnail.com': 'gmail.com', 'yahoo.co.jo': 'yahoo.co.jp', 'yahoo.co.p': 'yahoo.co.jp', 'yaho.co.jp': 'yahoo.co.jp', 'yahoo.jp': 'yahoo.co.jp', 'yahoo.co': 'yahoo.co.jp', 'icloud.con': 'icloud.com', 'iclud.com': 'icloud.com', 'icloud.co': 'icloud.com', 'docomo.ne.jo': 'docomo.ne.jp', 'docomo.co.jp': 'docomo.ne.jp', 'ezweb.co.jp': 'ezweb.ne.jp', 'softbank.co.jp': 'softbank.ne.jp', 'hotmail.con': 'hotmail.com', 'outlook.con': 'outlook.com' };
  function suggest() {
    tip.hidden = true; tip.textContent = '';
    var v = mailF.value, at = v.lastIndexOf('@'), d = at > 0 ? DOMAIN[v.slice(at + 1).toLowerCase()] : '';
    if (!d) return;
    var fix = v.slice(0, at + 1) + d, b = document.createElement('button');
    b.type = 'button'; b.textContent = fix + ' に直す';
    b.addEventListener('click', function () { mailF.value = fix; suggest(); mailF.focus(); });
    tip.append('もしかして ', b); tip.hidden = false;
  }
  function check(show) {
    var bad = [];
    var put = function (key, text, label) { if (show || !text) err(key, text); if (text) bad.push([key, label]); };
    put('category', catNow() ? '' : '近いものを1つえらんでください。まだ決まっていなければ「迷っている・質問だけ」を。', 'どのコースのことですか');
    put('name', nameF.value.trim() ? '' : 'お名前を書いてください。', 'お名前');
    var v = mailF.value = mail(mailF.value);
    put('email', !v ? 'お返事の送り先を書いてください。' : v.indexOf('@') < 1 ? '「@」が入っていません。例：hanako@example.com' : !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v) || !mailF.validity.valid ? '「@」の後ろをご確認ください。例：hanako@example.com' : '', 'メールアドレス');
    put('message', (raw || talkNow() ? msgField.value.trim() : compose()) ? '' : '聞きたいことを、ひとことお書きください。', '聞きたいこと');
    return bad;
  }
  nameF.addEventListener('input', function () { if (nameF.value.trim()) err('name', ''); paint(); });
  mailF.addEventListener('input', function () { err('email', ''); tip.hidden = true; });
  mailF.addEventListener('blur', function () { if (mailF.value) { mailF.value = mail(mailF.value); suggest(); } });

  var errorBox = id('formError');
  var successBox = id('formSuccess');
  var button = form.querySelector('button[type="submit"]');
  var tokenField = id('csrfToken');
  var tokenReadyAt = 0, tokenExpiresAt = 0, tokenRequest = null, submitting = false;

  function reveal(box) {
    box.hidden = false;
    box.setAttribute('tabindex', '-1');
    box.focus({ preventScroll: true });
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: box === successBox ? 'start' : 'center' });
  }
  function showError(message) { errorBox.textContent = message; reveal(errorBox); }
  function showMissing(bad) {
    /* しおりから来た人には、足りない欄だけを出す（たたんだ札は、種別が要るときだけ開く） */
    if (bad.some(function (b) { return b[0] === 'category'; })) open();
    errorBox.textContent = bad.length === 1 ? 'あと1か所、お願いします。' : 'あと' + bad.length + 'か所、お願いします。';
    var ul = document.createElement('ul');
    bad.forEach(function (b) {
      var li = document.createElement('li'), a = document.createElement('a'), to = b[0] === 'category' ? 'g-category' : b[0];
      a.href = '#' + to; a.textContent = b[1];
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var f = b[0] === 'category' ? radios[0] : id(b[0]);
        id(to).scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true });
      });
      li.appendChild(a); ul.appendChild(li);
    });
    errorBox.appendChild(ul);
    errorBox.hidden = false;
    /* まとめは上に出し、手は最初の欄へ */
    var f = bad[0][0] === 'category' ? radios[0] : id(bad[0][0]);
    (bad[0][0] === 'category' ? id('g-category') : f).scrollIntoView({ block: 'center' });
    f.focus({ preventScroll: true });
  }
  var BACK = { 'OWDライセンス': ['/license/', 'ライセンスのしおりに戻る'], '体験ダイビング': ['/trial-diving/', '体験のしおりに戻る'], 'ファンダイビング': ['/fun-diving/', 'ファンダイビングのしおりに戻る'], 'リフレッシュ': ['/refresh/', 'リフレッシュのしおりに戻る'], 'AOWライセンス': ['/advanced/', 'アドバンスのしおりに戻る'], 'マリンアクティビティ': ['/marine-activity/', 'スノーケリングを見る'] };
  function showSuccess(line, c) {
    errorBox.hidden = true;
    form.hidden = true;
    id('form-title').hidden = true;
    if (id('after')) id('after').hidden = true;                 /* 同じ「このあと」が2回並ばないように */
    var o = id('okSummary');
    if (line) { o.textContent = line; o.hidden = false; }
    try { sessionStorage.removeItem('umi-shiori-pick'); } catch (e) {}
    var bk = SP && c === 'AOWライセンス' ? ['/specialty/', 'スペシャルティのしおりに戻る'] : c && BACK[c];
    if (bk) { id('okBack').href = bk[0]; id('okBack').textContent = bk[1]; }
    reveal(successBox);
  }

  // 旧フォームからの戻りURLでも、従来の完了・エラー表示を維持する。
  var status = params.get('status');
  if (status !== 'success' && window.umiTap) window.umiTap('form_open');
  if (status === 'success') { showSuccess(); return; }
  if (status === 'error') {
    var reason = params.get('reason') || '';
    var msg = 'エラーが発生しました。お手数ですが、もう一度お試しいただくか、LINEからお問い合わせください。';
    if (reason === 'rate') msg = '短い時間に何度も送信されています。時間をおいて再度お試しいただくか、LINEからお問い合わせください。';
    if (reason === 'validation') msg = '入力内容に不備がありました。必須の項目（種別・お名前・メールアドレス・内容）をご確認ください。';
    if (reason === 'send') msg = 'メールの送信に失敗しました。お手数ですが、LINEからお問い合わせください。';
    if (reason === 'csrf') msg = '送信の確認期限が切れました。内容をご確認のうえ、もう一度送信してください。';
    showError(msg);
  }

  function clearToken() { tokenField.value = ''; tokenReadyAt = 0; tokenExpiresAt = 0; }
  function loadToken() {
    if (tokenRequest) return tokenRequest;
    clearToken();
    tokenRequest = (async function () {
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 15000);
      try {
        var url = new URL(form.action, window.location.href);
        url.searchParams.set('action', 'token');
        var response = await fetch(url, {
          credentials: 'same-origin', cache: 'no-store',
          headers: { Accept: 'application/json' }, signal: controller.signal
        });
        var data = await response.json();
        if (!response.ok || data.success !== true || !/^[a-f0-9]{64}$/i.test(data.token || '')) {
          throw new Error('Token unavailable');
        }
        tokenField.value = data.token;
        tokenReadyAt = Date.now() + Math.max(3, Number(data.min_wait) || 3) * 1000;
        tokenExpiresAt = Date.now() + Math.max(0, (Number(data.expires_in) || 7200) - 10) * 1000;
      } finally {
        clearTimeout(timeout);
      }
    })().finally(function () { tokenRequest = null; });
    return tokenRequest;
  }
  // 入力中に準備する。失敗しても入力は続けられ、送信操作で取得を再試行する。
  loadToken().catch(function () {});

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (submitting) return;
    var bad = check(true);
    if (bad.length) { showMissing(bad); return; }
    submitting = true;
    button.disabled = true;
    var label = button.innerHTML;
    var body = new FormData(form), sentCat = catNow(), when = S ? S.whenText(st, !!TWO[sentCat]) : '';
    body.set('message', compose());                              /* 押した時の文を送る */
    if (sentCat === '書籍・講座') body.delete('people');
    button.textContent = '送信の準備をしています…';
    errorBox.hidden = true;
    var postStarted = false;
    try {
      if (!tokenField.value || Date.now() >= tokenExpiresAt) await loadToken();
      var wait = tokenReadyAt - Date.now();
      if (wait > 0) await new Promise(function (resolve) { setTimeout(resolve, wait); });
      button.textContent = '送信しています…';
      postStarted = true;
      body.set('csrf_token', tokenField.value);
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 30000);
      var response, data;
      try {
        response = await fetch(form.action, {
          method: 'POST', body: body, credentials: 'same-origin',
          headers: { Accept: 'application/json' }, signal: controller.signal
        });
        data = await response.json().catch(function () { return {}; });
      } finally {
        clearTimeout(timeout);
      }
      if (response.ok && data.success === true) {
        if (window.umiTap) window.umiTap('form_sent');
        form.reset();
        showSuccess([catText(sentCat), when, body.get('people')].filter(Boolean).join('　'), sentCat);
      } else {
        showError(data.message || '送信できませんでした。入力内容はそのままで、時間をおいてお試しいただくか、LINEからお問い合わせください。');
      }
    } catch (error) {
      showError(postStarted
        ? '送信結果を確認できませんでした。確認メールが届いていない場合は、時間をおいて再度お試しいただくか、LINEまたは info@miura-diving.com へご連絡ください。'
        : '送信の準備ができませんでした。Cookieを有効にして再度お試しいただくか、LINEまたは info@miura-diving.com へご連絡ください。');
    } finally {
      // 通信の結果が不明な場合もトークンを取り直す。入力内容は自動再送しない。
      if (postStarted) loadToken().catch(function () {});
      submitting = false;
      button.disabled = false;
      button.innerHTML = label;
      if (!form.hidden) paint();
    }
  });
})();
