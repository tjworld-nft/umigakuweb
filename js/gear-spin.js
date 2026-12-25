/* /gear-names/ の「まわして見る」。押したときだけ、24枚の絵を1枚にまとめた画像を読む（外の部品は使わない）。
   <div class="gn-spin" data-spin="/image/gear-names/spin-mask.webp?v=…" data-name="マスク"><img …></div>
   絵は Blender で作った24コマ（横6×縦4・15度ずつ）。JS が無いときは、止まった絵だけが見える。 */
(function () {
  var N = 24, COLS = 6, ROWS = 4;
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  Array.prototype.forEach.call(document.querySelectorAll('.gn-spin[data-spin]'), function (box) {
    var still = box.querySelector('img');
    var name = box.getAttribute('data-name') || '器材';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gn-spin__btn';
    btn.textContent = 'まわして見る';
    btn.setAttribute('aria-label', name + 'をまわして見る');
    box.appendChild(btn);

    btn.addEventListener('click', function () {
      btn.disabled = true;
      btn.textContent = '読みこみ中…';
      var sheet = new Image();
      sheet.onload = function () { start(sheet.src); };
      sheet.onerror = function () { btn.disabled = false; btn.textContent = 'もう一度'; };
      sheet.src = box.getAttribute('data-spin');
    });

    function start(src) {
      var pos = 0, timer = 0, x0 = null, p0 = 0;
      var view = document.createElement('div');
      view.className = 'gn-spin__view';
      view.style.backgroundImage = 'url("' + src + '")';
      view.tabIndex = 0;
      view.setAttribute('role', 'slider');
      view.setAttribute('aria-label', name + 'の向き。左右の矢印キーでまわせます');
      view.setAttribute('aria-valuemin', '0');
      view.setAttribute('aria-valuemax', '345');
      var hint = document.createElement('p');
      hint.className = 'gn-spin__hint';
      hint.textContent = '← なぞって、まわす →';
      hint.setAttribute('aria-hidden', 'true');
      var back = document.createElement('button');
      back.type = 'button';
      back.className = 'gn-spin__back';
      back.textContent = 'もどす';
      back.setAttribute('aria-label', name + 'をまわすのをやめて、はじめの絵にもどす');
      back.addEventListener('click', function () {
        stop();
        box.classList.remove('is-on');
        still.style.visibility = '';
        box.removeChild(view); box.removeChild(hint);
        btn.disabled = false;
        btn.textContent = 'まわして見る';
        box.replaceChild(btn, back);
        btn.focus({ preventScroll: true });
      });

      function show(p) {
        pos = ((Math.round(p) % N) + N) % N;
        view.style.backgroundPosition = (pos % COLS) * 100 / (COLS - 1) + '% ' + Math.floor(pos / COLS) * 100 / (ROWS - 1) + '%';
        view.setAttribute('aria-valuenow', String(pos * 15));
        view.setAttribute('aria-valuetext', pos * 15 + '度');
      }
      function stop() { clearInterval(timer); timer = 0; }

      view.addEventListener('pointerdown', function (e) {
        stop(); x0 = e.clientX; p0 = pos;
        try { view.setPointerCapture(e.pointerId); } catch (err) { /* 古いブラウザ */ }
      });
      view.addEventListener('pointermove', function (e) {
        if (x0 === null) return;
        show(p0 + (e.clientX - x0) / (view.clientWidth || 300) * N * 0.9);
      });
      ['pointerup', 'pointercancel'].forEach(function (t) { view.addEventListener(t, function () { x0 = null; }); });
      view.addEventListener('keydown', function (e) {
        var d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (!d) return;
        e.preventDefault(); stop(); show(pos + d);
      });

      show(0);
      still.style.visibility = 'hidden';
      box.classList.add('is-on');
      box.replaceChild(view, btn);
      box.appendChild(hint);
      box.appendChild(back);
      view.focus({ preventScroll: true });
      /* はじめに1周だけ、ゆっくりまわす（動きを減らす設定の方には、まわさない） */
      if (!calm) {
        var left = N;
        timer = setInterval(function () { show(pos + 1); if (--left <= 0) stop(); }, 110);
      }
    }
  });
})();
