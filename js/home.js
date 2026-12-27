/* ==========================================================================
   三浦 海の学校 — トップページの動き（2026-09 リニューアル）
   --------------------------------------------------------------------------
   ・JSが無くてもページは完成している（映像はポスター、コースと料金は通常のリンク）。
     ここに書くのは「あると気持ちいい」拡張だけ。
   ・動きを減らす設定／データ節約モードでは、自動再生の映像を一切読み込まない。
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var mq = function (q) { return window.matchMedia ? window.matchMedia(q).matches : false; };
  var REDUCE = mq('(prefers-reduced-motion: reduce)');
  var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  var SAVE = !!(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')));
  var CALM = REDUCE || SAVE;            /* 自動で動く映像を出さない */
  var root = document.documentElement;
  if (CALM) root.classList.add('no-motion');

  /* ---------- 日本時間の「今日」 ---------- */
  function jstNow() {
    var n = new Date();
    return new Date(n.getTime() + n.getTimezoneOffset() * 60000 + 9 * 3600000);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  /* ==========================================================================
     1. 期限つきの表示（夏割など）
        data-expires="YYYY-MM-DD" … その日（日本時間）になったら外す
     ========================================================================== */
  (function expire() {
    var today = ymd(jstNow());
    $$('[data-expires]').forEach(function (el) {
      if (today >= el.getAttribute('data-expires')) el.parentNode && el.parentNode.removeChild(el);
    });
    /* data-deadline-days="YYYY-MM-DD" の中の .days に「あと◯日」を入れる（締切は要素ごとに書く） */
    var t = jstNow();
    $$('[data-deadline-days]').forEach(function (w) {
      var p = (w.getAttribute('data-deadline-days') || '').split('-');
      if (p.length !== 3) { w.hidden = true; return; }
      var days = Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000);
      if (days < 0) { w.hidden = true; return; }
      var slot = $('.days', w);
      if (slot) slot.textContent = days === 0 ? '本日まで' : 'あと' + days + '日';
    });
  })();

  /* 海の福袋 2027：期間の中で、売り場が「販売中」と答えた時だけ、トップに入口を出す（答えが無ければ出さない） */
  (function sea27() {
    var el = $('#sea27-shop');
    if (!el || ymd(jstNow()) < el.getAttribute('data-from') || !window.fetch) return;
    fetch('/fukubukuro/api.php?a=sale', { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && (d.data || d).selling === true) el.hidden = false; })
      .catch(function () {});
  })();

  /* ==========================================================================
     2. トースト（「コピーしました」）
     ========================================================================== */
  var toastEl = $('.toast');
  var toastTimer = 0;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 4200);
  }

  /* ==========================================================================
     3. LINEボタン：押したら「送る文面」をコピーしてからLINEを開く
        （友だち追加の導線はそのまま。最初のひと言に迷わないように）
     ========================================================================== */
  function copyText(text) {
    if (!text) return Promise.reject();
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy'); document.body.removeChild(ta);
        ok ? res() : rej();
      } catch (e) { rej(e); }
    });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-line-msg]');
    if (!a) return;
    var msg = a.getAttribute('data-line-msg');
    if (!msg) return;
    copyText(msg).then(function () {
      toast('「' + msg + '」をコピーしました。LINEのトークに貼り付けて送ってください。');
    }, function () { /* コピーできなくてもLINEはそのまま開く */ });
  });

  /* ==========================================================================
     4. シアター（映像を大きく、音ありで観る）
     ========================================================================== */
  var WIDE = function () { return window.innerWidth >= 1000 && !SAVE; };
  var FILMS = {
    pv: {
      title: '三浦 海の学校 プロモーション映像（1分38秒）',
      poster: 'image/home/pv-poster-1280.jpg',
      track: 'video/home/umigaku-pv-2026-ja.vtt?v=1',
      hi: [['video/home/umigaku-pv-2026-1080-hevc.mp4?v=1', 'video/mp4; codecs="hvc1.1.6.L120.90, mp4a.40.2"']],
      base: ['video/home/umigaku-pv-2026-720.mp4?v=1', 'video/mp4'],
      chapters: [['はじめから', 0], ['はじめての人へ', 27.3], ['ライセンス', 32.7], ['ブランク', 38.0], ['“迷子ダイバー”', 43.3], ['少人数制', 48.7], ['コースディレクター', 54.0], ['城ヶ島・宮川湾', 64.7]]
    },
    sites: {
      title: '東京から城ヶ島・宮川湾へ（38秒）',
      poster: 'image/home/sites-poster-1280.jpg',
      base: ['video/home/jogashima-miyagawa-720.mp4?v=1', 'video/mp4'],
      chapters: [['はじめから', 0], ['城ヶ島ビーチ', 12.32], ['宮川湾ボート', 19.52], ['城ヶ島ボート', 26.72]]
    },
    winter: {
      title: '海の季節は、終わらない。三浦の秋冬のダイビング（1分2秒）',
      poster: 'image/winter/winter-poster-1280.jpg',
      track: 'video/winter/umigaku-winter-2026-ja.vtt?v=1',
      hi: [['video/winter/umigaku-winter-2026-1080-hevc.mp4?v=1', 'video/mp4; codecs="hvc1.1.6.L120.90, mp4a.40.2"']],
      base: ['video/winter/umigaku-winter-2026-720.mp4?v=1', 'video/mp4'],
      /* 縦に持ったスマホでは縦の版を画面いっぱいに */
      portrait: { src: 'video/winter/umigaku-winter-2026-vertical-720.mp4?v=1', poster: 'image/winter/winter-poster-vertical-720.jpg' },
      more: ['/winter-diving/', '秋冬のダイビングをくわしく見る →'],
      chapters: [['はじめから', 0], ['陸と海', 6.6], ['10月上旬', 16.2], ['冬の青', 20.7], ['夏と冬', 26.3], ['季節の生き物', 31.3], ['ドライスーツ', 41.3]]
    },
    /* 20秒の紹介映像「SEA GLASS」。字幕は映像に焼き込み済み（音は音楽と効果音だけ）なので track は付けない。
       サイトで流すのは、最後の誘導が「このサイトから、公式LINEへ」の版（SNS版の「プロフィールのリンクから」は使わない） */
    seaglass: {
      title: 'この画面の向こうは、海。（20秒）',
      poster: 'image/sea-glass/sg-poster-1280.jpg?v=1',
      line: '20秒の映像を見ました。自分に合うコースを相談したいです。',
      lineLabel: 'LINEで相談する',
      hi: [['video/sea-glass/sea-glass-2026-1080-hevc.mp4?v=1', 'video/mp4; codecs="hvc1.1.6.L120.90, mp4a.40.2"']],
      base: ['video/sea-glass/sea-glass-2026-720.mp4?v=1', 'video/mp4'],
      portrait: { src: 'video/sea-glass/sea-glass-2026-vertical-720.mp4?v=1', poster: 'image/sea-glass/sg-poster-vertical-720.jpg?v=1' }
    },
    newyear: {
      title: '元日まで、ないしょ。',
      vertical: true,
      preview: true,
      poster: 'image/home/newyear-clara-540.webp?v=1',
      base: ['video/home/umigaku-newyear-2027.mp4?v=1', 'video/mp4'],
      track: 'video/home/umigaku-newyear-2027-ja.vtt?v=1'
    },
    cm: {
      title: '三浦 海の学校の海（28秒）',
      vertical: true,
      poster: 'image/home/cm-poster-540.webp',
      base: ['video/home/umigaku-sea-cm-2026.mp4?v=1', 'video/mp4']
    }
  };

  /* 新春短編。時刻と次の切替までの時間はサーバーが決める。
     開いているシアターの再生はそのまま、次に開く作品だけを更新する。 */
  (function newYearFilm() {
    var card = $('#newyear-movie');
    if (!card || !window.fetch || !window.AbortController) return;
    var link = $('.ny-film', card);
    var archive = $('.ny-archive', card);
    var endpoint = 'video/home/clara.php';
    var timer, pending = false, ended = false;
    // 直リンク用の位置を保ったまま、初回の判定まで第1話の表示を待つ。
    card.style.visibility = 'hidden';

    function episodeFilm(number, title) {
      var base = endpoint + '?file=' + number + '.';
      return {
        title: title, vertical: true, preview: true,
        poster: base + 'webp', base: [base + 'mp4', 'video/mp4'], track: base + 'vtt'
      };
    }

    function updateArchive(item) {
      if (!archive) return;
      var list = $('.ny-archive__list', archive);
      var template = $('template', archive);
      var previous = item.previous || [];
      // 切替時も、再生中の旧作のリンクを残して閉じた時のフォーカスを保つ。
      previous.forEach(function (episode, index) {
        var key = 'newyear-' + episode.number;
        var a = list.children[index];
        if (a && a.dataset.film === key) return;
        var film = episodeFilm(episode.number, episode.title);
        FILMS[key] = film;
        if (!a) {
          a = template.content.firstElementChild.cloneNode(true);
          list.appendChild(a);
        }
        a.dataset.film = key;
        a.href = film.base[0];
        $('b', a).textContent = '第' + episode.number + '話';
        $('span', a).textContent = episode.title;
        $('small', a).textContent = episode.seconds + '秒';
      });
      while (list.children.length > previous.length) list.lastElementChild.remove();
      archive.hidden = !previous.length;
    }

    function schedule(ms) {
      clearTimeout(timer);
      if (ms > 0) timer = setTimeout(refresh, ms);
    }

    function refresh() {
      if (pending || ended) return;
      pending = true;
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 10000);
      fetch(endpoint, { cache: 'no-store', signal: controller.signal })
        .then(function (response) {
          if (!response.ok) throw new Error('film unavailable');
          return response.json();
        })
        .then(function (item) {
          if (!Number.isInteger(item.number) || item.number < 0 || item.number > 6 ||
              !Number.isFinite(item.nextMs)) throw new Error('invalid schedule');
          schedule(item.nextMs);
          card.style.visibility = '';
          updateArchive(item);
          if (!item.number) {
            card.hidden = true;
            ended = item.nextMs === 0;
            return;
          }
          if (card.dataset.episode === String(item.number) && !card.hidden) return;

          var label = item.number === 6 ? '最終話' : '第' + item.number + '話';
          FILMS.newyear = episodeFilm(item.number, item.first + item.second);
          card.dataset.episode = item.number;
          link.href = FILMS.newyear.base[0];
          $('img', link).src = FILMS.newyear.poster;
          $('.ny-film__label', link).textContent = 'クララの新春短編　' + label;
          $('strong', link).firstChild.textContent = item.first;
          $('strong span', link).textContent = item.second;
          $('small', link).textContent = item.seconds + '秒';
          card.hidden = false;
        })
        .catch(function () {
          // 初回の確認に失敗した場合は古い告知を出さない。再生中ならそのまま。
          if (card.style.visibility === 'hidden') card.hidden = true;
          schedule(60000);
        })
        .finally(function () {
          clearTimeout(timeout);
          pending = false;
        });
    }

    refresh();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) refresh(); });
    window.addEventListener('online', refresh);
  })();

  var dlg = $('.theater');
  var tVideo = dlg && $('video', dlg);
  var tScreen = dlg && $('.theater__screen', dlg);
  var tTitle = dlg && $('#theater-title');
  var tChapters = dlg && $('.theater__chapters', dlg);
  var opener = null;
  var ambient = [];
  /* シアター下の「サブの導線」は映像ごとに差し替える（既定はコース探し） */
  var tMore = dlg && $('.theater__cta .sub', dlg);
  var moreDefault = tMore ? [tMore.getAttribute('href'), tMore.textContent] : null;   /* 開いている間は止めておく、ページ内の自動再生映像 */
  /* シアター下のLINEボタン：映像ごとに「最初のひと言」（FILMS の line）を付け替える（無い映像は付けない） */
  var tLine = dlg && $('.theater__cta .btn-line', dlg);
  var tLineText = tLine && tLine.lastChild && tLine.lastChild.nodeType === 3 ? tLine.lastChild : null;
  var lineLabelDefault = tLineText ? tLineText.textContent : '';
  /* 縦に持ったスマホかどうか。開いたあとに向きを変えたら、縦の版と横の版を入れ替える */
  var PORTRAIT = window.matchMedia ? window.matchMedia('(orientation: portrait) and (max-width: 767px)') : null;
  var curKey = null, curPortrait = false;
  var pendingRestore = null, pendingT = null, pendingPlaying = false;
  function clearRestore() {
    if (pendingRestore) tVideo.removeEventListener('loadedmetadata', pendingRestore);
    pendingRestore = null; pendingT = null; pendingPlaying = false;
  }

  function pauseAmbient() {
    ambient = $$('video.film-teaser, video.sea-video, video.phone-video').filter(function (v) { return !v.paused; });
    ambient.forEach(function (v) { v.pause(); });
  }
  function resumeAmbient() {
    /* 閉じたときに画面の外にあるループは再開しない（開いている間に向きが変わって外れたときなど） */
    ambient.forEach(function (v) { if (v._inView === false) return; var p = v.play(); if (p && p.catch) p.catch(function () {}); });
    ambient = [];
  }

  function markChapter(t) {
    if (!tChapters) return;
    var btns = $$('button', tChapters), on = -1;
    btns.forEach(function (b, i) { if (t + 0.25 >= parseFloat(b.getAttribute('data-t'))) on = i; });
    btns.forEach(function (b, i) { b.classList.toggle('on', i === on); });
  }

  function openFilm(key, startAt, from) {
    var f = FILMS[key];
    if (!f || !dlg || typeof dlg.showModal !== 'function') return false;
    opener = from || document.activeElement;
    startAt = startAt || 0;

    /* 映像の差し替え（前の再生を完全に止めてから） */
    tVideo.pause();
    clearRestore();
    var portrait = !!(f.portrait && PORTRAIT && PORTRAIT.matches);
    setSources(f, portrait, startAt);
    curKey = key; curPortrait = portrait;
    tVideo.muted = false;
    tTitle.textContent = f.title;
    dlg.classList.toggle('theater--preview', !!f.preview);
    if (tMore && moreDefault) {
      var mo = f.more || moreDefault;
      tMore.setAttribute('href', mo[0]); tMore.textContent = mo[1];
    }
    if (tLine) {
      if (f.line) tLine.setAttribute('data-line-msg', f.line); else tLine.removeAttribute('data-line-msg');
      if (tLineText) tLineText.textContent = f.lineLabel || lineLabelDefault;
    }
    /* 「文面をコピーしました」の表示は、開いている間はシアターの中に（モーダルの下に隠れないように） */
    if (toastEl && toastEl.parentNode !== dlg) dlg.appendChild(toastEl);

    tChapters.innerHTML = '';
    (f.chapters || []).forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = c[0]; b.setAttribute('data-t', c[1]);
      b.addEventListener('click', function () {
        try { tVideo.currentTime = c[1]; } catch (e) { /* noop */ }
        var p = tVideo.play(); if (p && p.catch) p.catch(function () {});
      });
      tChapters.appendChild(b);
    });
    tChapters.hidden = !(f.chapters && f.chapters.length);

    pauseAmbient();
    root.classList.add('is-theater');
    dlg.showModal();
    tVideo.load();
    if (startAt) {
      tVideo.addEventListener('loadedmetadata', function once() {
        tVideo.removeEventListener('loadedmetadata', once);
        if (Math.abs(tVideo.currentTime - startAt) > 0.5) { try { tVideo.currentTime = startAt; } catch (e) { /* noop */ } }
      });
    }
    /* クリックの流れの中で play() を呼ぶ（音ありの再生を許可してもらうため） */
    var p = tVideo.play();
    if (p && p.catch) p.catch(function () { /* 自動再生が止められたら、再生ボタンを押してもらう */ });

    /* 押した場所から、画面いっぱいへ広がる */
    if (!REDUCE && from && tScreen.animate) {
      var src = (f.preview && $('img', from)) || from.closest('.film-stage, .sea-screen, .phone') || from;
      var a = src.getBoundingClientRect(), b = tScreen.getBoundingClientRect();
      if (a.width > 40 && b.width > 0) {
        tScreen.animate([
          { transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + (a.width / b.width) + ',' + (a.height / b.height) + ')', opacity: .6 },
          { transform: 'none', opacity: 1 }
        ], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
    setTimeout(function () { var c = $('.theater__close', dlg); c && c.focus({ preventScroll: true }); }, 30);
    return true;
  }

  /* 版（縦／横・高画質／標準）を選んで source を入れ直す */
  function setSources(f, portrait, startAt) {
    while (tVideo.firstChild) tVideo.removeChild(tVideo.firstChild);
    var frag = '#t=' + (startAt || 0).toFixed(2);
    var list = portrait ? [[f.portrait.src, 'video/mp4']] : ((WIDE() && f.hi) ? f.hi.concat([f.base]) : [f.base]);
    list.forEach(function (s) {
      var el = document.createElement('source');
      el.src = s[0] + (startAt ? frag : ''); el.type = s[1];
      tVideo.appendChild(el);
    });
    if (f.track) {
      var tr = document.createElement('track');
      tr.kind = 'captions'; tr.srclang = 'ja'; tr.label = '日本語'; tr.src = f.track;
      tVideo.appendChild(tr);
    }
    tVideo.poster = portrait ? f.portrait.poster : f.poster;
    dlg.classList.toggle('theater--vertical', !!(f.vertical || portrait));
  }

  /* 開いたまま向きを変えたら、同じ位置から縦／横の版に入れ替える（縦の版を持つ映像だけ） */
  function onOrientation() {
    if (!dlg || !dlg.open || !curKey) return;
    var f = FILMS[curKey];
    if (!f || !f.portrait) return;
    var portrait = PORTRAIT.matches;
    if (portrait === curPortrait) return;
    curPortrait = portrait;
    /* 入れ替えの読み込み中にもう一度回したときは、最初に覚えた位置と再生状態を使う */
    var t = pendingRestore ? pendingT : (tVideo.currentTime || 0);
    var playing = pendingRestore ? pendingPlaying : (!tVideo.paused && !tVideo.ended);
    clearRestore();
    pendingT = t; pendingPlaying = playing;
    tVideo.pause();
    setSources(f, portrait, 0);
    tVideo.load();
    pendingRestore = function () {
      var tt = pendingT, pl = pendingPlaying;
      clearRestore();
      try { tVideo.currentTime = tt; } catch (e) { /* noop */ }
      if (pl) { var p = tVideo.play(); if (p && p.catch) p.catch(function () {}); }
    };
    tVideo.addEventListener('loadedmetadata', pendingRestore);
  }
  if (PORTRAIT) {
    if (PORTRAIT.addEventListener) PORTRAIT.addEventListener('change', onOrientation);
    else if (PORTRAIT.addListener) PORTRAIT.addListener(onOrientation);
  }

  function closeFilm() {
    if (!dlg || !dlg.open) return;
    curKey = null;
    clearRestore();
    if (toastEl && toastEl.parentNode === dlg) dlg.parentNode.insertBefore(toastEl, dlg.nextSibling);
    tVideo.pause();
    /* ダウンロードも止める */
    while (tVideo.firstChild) tVideo.removeChild(tVideo.firstChild);
    tVideo.removeAttribute('src');
    try { tVideo.load(); } catch (e) { /* noop */ }
    dlg.close();
    root.classList.remove('is-theater');
    resumeAmbient();
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }

  if (dlg) {
    $('.theater__close', dlg).addEventListener('click', closeFilm);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeFilm(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeFilm(); });
    $$('[data-theater-close]', dlg).forEach(function (a) { a.addEventListener('click', closeFilm); });
    tVideo.addEventListener('timeupdate', function () { markChapter(tVideo.currentTime); });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-film]');
    if (!b) return;
    var ok = openFilm(b.getAttribute('data-film'), parseFloat(b.getAttribute('data-t') || '0'), b);
    if (ok) e.preventDefault();
  });

  /* ==========================================================================
     5. 動くポスター（PVのクライマックスを無音でループ）
     ========================================================================== */
  function lazyLoop(video, threshold) {
    if (!video || CALM || !('IntersectionObserver' in window)) return;
    var t = threshold || 0.25;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        /* 端が1pxのぞいただけでは読み込まない（しきい値 t まで見えたら読み込んで再生、下回ったら止める） */
        var vis = en.isIntersecting && en.intersectionRatio >= t * 0.98;
        video._inView = vis;
        if (vis && !root.classList.contains('is-theater')) {
          if (!video.getAttribute('src')) video.src = video.getAttribute('data-src');
          var p = video.play(); if (p && p.catch) p.catch(function () {});
        } else if (!vis) {
          video.pause();
        }
      });
    }, { threshold: [0, t] });
    io.observe(video);
    video.addEventListener('playing', function () { video.classList.add('is-playing'); });
  }
  /* 帯の中のループは複数ある（PV・SEA GLASS）。1本ずつ見張る */
  $$('.film-teaser').forEach(function (v) { lazyLoop(v, 0.3); });

  /* ==========================================================================
     7. 城ヶ島と宮川湾：スクロールで、空からの映像の章が切り替わる
        1本の映像（無音）を、章ごとの区間だけループ再生する
     ========================================================================== */
  (function sea() {
    var sec = $('#sea');
    if (!sec) return;
    var screen = $('.sea-screen', sec);
    var video = $('.sea-video', sec);
    var still = $('[data-sea-still]', sec);
    var steps = $$('.sea-step', sec);
    var dots = $$('.sea-dots span', sec);
    var bar = $('.sea-bar i', sec);
    if (!steps.length) return;
    root.classList.add('js-sea');

    var active = null, visible = false, near = false, raf = 0;
    var useVideo = !CALM && video && 'IntersectionObserver' in window;

    /* 章の区間の頭から、無音でループ再生する（見えているときだけ） */
    function run() {
      if (!useVideo || !near || !active) return;
      if (!video.getAttribute('src')) video.src = video.getAttribute('data-src');
      if (!visible || root.classList.contains('is-theater')) { video.pause(); return; }
      var p = video.play(); if (p && p.catch) p.catch(function () {});
      loop();
    }

    function seg(step) {
      return { start: parseFloat(step.getAttribute('data-start')), end: parseFloat(step.getAttribute('data-end')) };
    }

    function tick() {
      raf = 0;
      if (!active || !visible || video.paused) return;
      var s = seg(active), t = video.currentTime;
      if (t >= s.end - 0.06 || t < s.start - 0.3) {
        try { video.currentTime = s.start; } catch (e) { /* noop */ }
      }
      if (bar) bar.style.width = Math.max(0, Math.min(1, (t - s.start) / (s.end - s.start))) * 100 + '%';
      raf = requestAnimationFrame(tick);
    }
    function loop() { if (!raf) raf = requestAnimationFrame(tick); }

    function activate(step) {
      if (active === step) return;
      active = step;
      var idx = steps.indexOf(step);
      steps.forEach(function (s) { s.classList.toggle('is-active', s === step); });
      dots.forEach(function (d, i) { d.classList.toggle('on', i === idx); });
      if (still) still.src = step.getAttribute('data-still');
      if (!useVideo || !video.getAttribute('src')) return;
      try { video.currentTime = seg(step).start; } catch (e) { /* noop */ }
      run();
    }

    if (useVideo) {
      video.addEventListener('playing', function () { screen.classList.add('is-video'); loop(); });
      /* シーク直後に止まったままになることがあるので、シークが終わったら再生を念押し */
      video.addEventListener('seeked', function () { if (visible && video.paused) run(); });
      video.addEventListener('loadedmetadata', function () {
        if (active) { try { video.currentTime = seg(active).start; } catch (e) { /* noop */ } }
        run();
      });
      /* 近づいたら読み込み開始（それまでは1バイトも取りに行かない） */
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && !near) { near = true; run(); }
      }, { rootMargin: '700px 0px' }).observe(screen);
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        run();
      }, { threshold: 0.15 }).observe(screen);
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) activate(en.target); });
      }, { rootMargin: '-42% 0px -42% 0px' });
      steps.forEach(function (s) { io.observe(s); });
    }
    activate(steps[0]);
  })();

  /* ==========================================================================
     8. スマホの画面に流れるSNS用の映像
     ========================================================================== */
  (function phone() {
    var v = $('.phone-video');
    var btn = $('.phone__sound');
    if (!v) return;
    lazyLoop(v, 0.4);
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (!v.getAttribute('src')) v.src = v.getAttribute('data-src');
      v.muted = !v.muted;
      if (!v.muted) { v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); v.classList.add('is-playing'); }
      btn.setAttribute('aria-pressed', v.muted ? 'false' : 'true');
      btn.setAttribute('aria-label', v.muted ? '音を出す' : '音を消す');
      $('use', btn).setAttribute('href', v.muted ? '#i-sound-off' : '#i-sound-on');
    });
  })();

  /* ==========================================================================
     8.5 写真の帯：横に流れる写真は、画面の外（横）にある間は遅延読み込みが働かない。
         帯が近づいたら、まとめて読み込んでおく（途中で白く抜けないように）
     ========================================================================== */
  (function marquee() {
    var m = $('.marquee');
    if (!m) return;
    var go = function () { $$('img', m).forEach(function (i) { i.loading = 'eager'; }); };
    if (!('IntersectionObserver' in window)) return go();
    var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); go(); } }, { rootMargin: '900px 0px' });
    io.observe(m);
  })();

  /* ==========================================================================
     9. Facebook の投稿は、押したときだけ読み込む（重い・追跡されるため）
     ========================================================================== */
  (function fb() {
    var b = $('.fb-load');
    if (!b) return;
    b.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = 'https://www.facebook.com/plugins/page.php?href=https%3A%2F%2Fwww.facebook.com%2Fmiuraumigaku%2F&tabs=timeline&width=460&height=520&small_header=true&adapt_container_width=true&hide_cover=false&show_facepile=false';
      f.title = 'Facebookページ「三浦 海の学校」の最新投稿';
      f.loading = 'lazy';
      f.setAttribute('allow', 'encrypted-media; picture-in-picture; web-share');
      b.parentNode.replaceChild(f, b);
    });
  })();

  /* ==========================================================================
     10. 3日間のダイビングコンディション（気象庁の天気予報・神奈川県東部）
         ・5時・11時・17時に新しくなる。11時と17時は3日分（きょう／今夜・あす・あさって）、5時の発表は「あす」まで＝夜中〜昼前は2日分
         ・天気・風・波は、気象庁の予報の言葉のまま。印（◎○△×）だけが、当店の目安。出典の1行（index.html）を消さない
         ・前の Open-Meteo の無料の口は「商用でない使い方だけ」なので、使わない（2026-12-27 吉田さん「気象庁に替える」）
     ========================================================================== */
  (function condition() {
    var box = $('#cond-cards');
    if (!box) return;
    var action = $('.cond-action');
    var U = 'https://www.jma.go.jp/bosai/forecast/data/forecast/140000.json', AREA = '140010';   /* 神奈川県の予報の中の「東部」（三浦半島が入る） */
    var DOW = ['日', '月', '火', '水', '木', '金', '土'];
    var RANK = [['best', '◎', '良好'], ['good', '○', 'OK'], ['caution', '△', '注意'], ['ng', '×', '厳しい']];
    /* 時の言葉が、潜る時間（だいたい9〜15時）にかかるか。o＝かかる・-＝ひとときだけ・x＝かからない。順に「そのまま・〜から・〜まで」（時間は気象庁の用語の決まり） */
    var TIME = { '未明': 'xox', '明け方': 'xox', '朝': '-o-', '昼前': 'ooo', '日中': 'ooo', '昼過ぎ': '--o', '午後': '--o', '夕方': 'xxo', '夜': 'xxo', '夜のはじめ頃': 'xxo', '夜遅く': 'xxo', 'はじめ': '---', '後': '---', 'のち': '---', '朝晩': '---', '朝夕': '---' };
    /* 予報の文（全角の空白で区切ってある）を、1語ずつ読む。f(語, 時, 所)：時＝潜る時間にかかるか（o・-・x）、所＝o ふつう・s「海上では」・空「横浜・川崎 では」など三浦でない所 */
    function read(text, f) {
      var t = '', from = false, at = 'o', here = 'o', buf = '';
      String(text || '').replace(/[\s\u3000]+/g, ' ').trim().split(' ').forEach(function (w) {
        if (TIME[w]) { at = !from ? TIME[w].charAt(0) : at === 'o' ? TIME[w].charAt(2) : at; t = w; from = false; buf = ''; }      /* 「朝 から 昼過ぎ」は、終わりのほうの「まで」で見る */
        else if (t && (w === 'から' || w === 'まで')) { from = w === 'から'; at = TIME[t].charAt(from ? 1 : 2); }
        else if (w === 'では') { here = /三浦|沿岸/.test(buf) ? 'o' : /海上/.test(buf) ? 's' : ''; at = 'o'; t = buf = ''; from = false; }
        else { t = ''; from = false; buf += w; f(w, at, here); }
      });
    }

    /* 風の言葉から、印を決める（例「南西の風　後　西の風　海上　では　南西の風　やや強く」）。気象庁の「やや強く」は 10m/s 以上、「強く」は 15、「非常に強く」は 20m/s 以上
         北・東よりの風 … ◎。「やや強く」「強く」が付けば ○（2026-12-27 吉田さん「強い日は○に」）
         南・西よりの風 … ○。「海上では やや強く」だけなら △。海上でない「やや強く」と、「強く」は ×（それが「はじめ」か「後」だけなら △）
         「非常に強く」「猛烈」は、どの向きでも ×
       夜や明け方だけの風と、三浦でない所だけの風は見ない。波の高さは印に入れない。読めない文の時は、印を出さない（null）
       △と×の分け方のもと：予報38回分（2021〜2025年）を三浦の観測とくらべた。「海上では やや強く」だけの11回は、三浦の最大がだいたい 4〜9m/s、海上でない「やや強く」の5回は 11〜14m/s */
    function judge(text, night) {
      var seg = [], cur = null, very = false, worst = -1;
      read(text, function (w, at, here) {
        var d = w.match(/^(北東|北西|南東|南西|北|南|東|西)の風$/), s;
        if (d) seg.push(cur = { d: d[1], s: 0, at: at, here: here });
        else if (w === '非常に') very = true;
        else if (/強く|強い|猛烈|暴風/.test(w)) {
          s = very || /非常に|猛烈|暴風/.test(w) ? 3 : /やや/.test(w) ? 1 : 2; very = false;
          if (cur && (cur.at !== at || cur.here !== here)) seg.push(cur = { d: cur.d, s: 0, at: at, here: here });      /* 「南の風　後　やや強く」＝向きは同じまま、強くなる */
          if (cur) cur.s = Math.max(cur.s, s);
        }
      });
      seg.forEach(function (g) {
        var at = night && g.at === 'x' ? '-' : g.at, sea = /南|^西/.test(g.d);      /* 今夜の予報では、夜の風も見る。sea＝海から吹く風 */
        if (!g.here || at === 'x') return;
        worst = Math.max(worst, g.s === 3 ? 3 : !sea ? (g.s ? 1 : 0) : !g.s ? 1 : at === '-' || (g.here === 's' && g.s === 1) ? 2 : 3);
      });
      return RANK[worst] || null;
    }
    /* 天気の絵（「所により」と、夕方からあとの天気は入れない）。今夜の晴れは月 */
    function icon(text, night) {
      var has = '';
      read(String(text || '').split('所により')[0], function (w, at, here) {
        if (here && (night || at !== 'x')) has += /晴/.test(w) ? 's' : /くもり|曇/.test(w) ? 'c' : /雪|みぞれ/.test(w) ? 'w' : /雨/.test(w) ? 'r' : '';
      });
      if (/w/.test(has)) return '🌨';
      if (/r/.test(has)) return /s/.test(has) && !night ? '🌦' : '🌧';
      if (night) return /^s/.test(has) ? '🌙' : has ? '☁️' : '';
      return /^s+$/.test(has) ? '☀️' : /^s/.test(has) ? '🌤' : /s/.test(has) ? '⛅' : has ? '☁️' : '';
    }
    /* 気象庁の言葉を、読みやすい形に（中身は変えない）：全角の数字とメートルは 1.5m に、「後」は「のち」に */
    function words(s) {
      return String(s || '').replace(/[\s\u3000]+/g, ' ').trim().replace(/[０-９．]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/メートル/g, 'm')
        .replace(/(^| )後(?= )/g, '$1のち').replace(/うねり を伴う/g, '（うねりを伴う）').replace(/ と /g, 'と').replace(/ (から|まで|では|を伴う)(?= |$)/g, '$1').replace(/[&<>"]/g, '');
    }

    function pick(btn) {
      $$('button.cond-card', box).forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      if (!action) return;
      var label = btn.getAttribute('data-label'), iso = btn.getAttribute('data-iso');
      $('[data-cond-label]', action).textContent = label;
      var line = $('.btn-line', action);
      line.setAttribute('data-line-msg', btn.getAttribute('data-day') + 'に参加したいです。空きはありますか？');
      /* 押すと相談シート（js/ask.js）が、この日を入れた状態でひらく。コースと人数をえらんで送れる */
      line.setAttribute('data-ask', '');
      line.setAttribute('data-ask-date', iso);
      $('[data-cond-form]', action).href = '/contact/?from=home-condition&date=' + iso + '#form';
      action.hidden = false;
    }

    /* 「やや強く」などが、言葉の途中で折れないように。「海上では」の前で行をかえる */
    function lines(s) { return s.replace(/ (\S+では )/g, '\n$1').split('\n').map(function (l) { return '<span class="nw">' + l.split(' ').join('</span> <span class="nw">') + '</span>'; }).join('<br>'); }

    function render(all) {
      var r = all[0], ts = r.timeSeries[0], a = ts.areas.filter(function (x) { return x.area.code === AREA; })[0], today = ymd(jstNow()), cards = [];
      ts.timeDefines.forEach(function (at, i) {
        var iso = at.slice(0, 10), far = Math.round((Date.parse(iso) - Date.parse(today)) / 864e5);
        if (!(far >= 0)) return;      /* 0時をすぎて、5時の予報が出るまでは、きのうの分が残っている */
        var night = !far && +at.slice(11, 13) >= 17, dow = new Date(iso + 'T12:00:00Z').getUTCDay(), mm = +iso.slice(5, 7), dd = +iso.slice(8, 10);
        var j = judge(a.winds[i], night), dayTxt = mm + '月' + dd + '日(' + DOW[dow] + ')', wind = words(a.winds[i]), wave = a.waves ? words(a.waves[i].split('ただし')[0]) : '', tag = night ? 'div' : 'button';
        cards.push('<' + tag + ' class="cond-card"' + (night ? '' : ' type="button" aria-pressed="false" data-iso="' + iso + '" data-day="' + dayTxt + '" data-label="' + dayTxt + (j ? ' ' + j[1] + ' ' + j[2] : '') + '"') + '>' +
          '<span class="day"><span class="d">' + (night ? '今夜' : ['きょう', 'あす', 'あさって'][far] || '') + '</span>' +
          '<span class="date ' + (dow === 0 ? 'sun' : dow === 6 ? 'sat' : '') + '">' + mm + '/' + dd + '(' + DOW[dow] + ')</span></span>' +
          '<span class="ic" role="img" aria-label="' + words(a.weathers[i]) + '">' + icon(a.weathers[i], night) + '</span>' +
          '<span class="w">' + lines(wind) + (wave ? '<br>' + lines('波 ' + wave) : '') + '</span>' +
          '<span class="mk">' + (j ? '<span class="rank rank-' + j[0] + '" aria-hidden="true">' + j[1] + '</span><span class="rl">' + j[2] + '</span>' : '') + '</span>' + (night ? '' : '<span class="sr-only">押すと、この日の空きを聞けます</span>') + '</' + tag + '>');
      });
      var n = cards.length, at = $('[data-cond-at]'), t = r.reportDatetime;
      if (n < 2) throw new Error('予報が古い');
      box.innerHTML = cards.join('');
      $$('button.cond-card', box).forEach(function (b) { b.addEventListener('click', function () { pick(b); }); });
      $$('div.cond-card', box).forEach(function (d) { d.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); });      /* 今夜の札は押せないので、水の輪（main.js）も出さない */
      $('#cond-title .nw').textContent = n + '日間の';
      if (at) at.textContent = '（' + +t.slice(5, 7) + '/' + +t.slice(8, 10) + ' ' + +t.slice(11, 13) + '時の発表' + (n < 3 ? '。あさっての分は、11時の発表で出ます' : '') + '）';
    }

    function load() {
      var stop = window.AbortController ? new AbortController() : null, late = setTimeout(function () { if (stop) stop.abort(); }, 9000);      /* 返事が来ない時に「読み込み中」のまま残さない */
      fetch(U, stop ? { signal: stop.signal } : {}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(render)
        .catch(function () { box.innerHTML = '<p class="cond-loading">天気予報を読み込めませんでした。海況はLINEでお気軽にお尋ねください。</p>'; })
        .then(function () { clearTimeout(late); });
    }
    /* 見えそうになってから取りに行く（最初の表示を軽く） */
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { io.disconnect(); load(); }
      }, { rootMargin: '600px 0px' });
      io.observe(box);
    } else { load(); }
  })();

  /* ==========================================================================
     11. 右端の水深計 ＋ スマホ下部のボタンの出し入れ
     ========================================================================== */
  (function depth() {
    var gauge = $('.depth');
    var read = gauge && $('[data-depth]', gauge);
    var links = gauge ? $$('a', gauge) : [];
    var targets = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var hero = $('.hero');
    var bar = $('.mobile-cta-bar');
    var dark = [$('#film'), $('#contact'), $('.home-manga'), $('.site-footer'), $('.more-card--app')].filter(Boolean);
    var ticking = false;

    function update() {
      ticking = false;
      var y = window.scrollY || window.pageYOffset;
      var vh = window.innerHeight;
      var max = Math.max(1, document.documentElement.scrollHeight - vh);
      var heroBottom = hero ? hero.getBoundingClientRect().bottom : 0;

      if (bar) bar.classList.toggle('is-hidden', heroBottom > vh * 0.35);
      if (!gauge) return;
      gauge.classList.toggle('is-on', heroBottom < vh * 0.6);
      if (read) read.textContent = (Math.min(1, y / max) * 18).toFixed(1);

      var line = vh * 0.4, on = 0;
      targets.forEach(function (t, i) { if (t && t.getBoundingClientRect().top <= line) on = i; });
      links.forEach(function (a, i) { a.classList.toggle('on', i === on); if (i === on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });

      /* 濃い色の帯の上では、目盛りを白に */
      var mid = vh / 2, isDark = dark.some(function (s) { var r = s.getBoundingClientRect(); return r.top < mid && r.bottom > mid; });
      gauge.classList.toggle('is-dark', isDark);
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  })();
})();
