/* 冬スキル割の通常受付。日付は共通の data-expires と同じ日本時間。 */
(function () {
  'use strict';
  var cutoff = '2026-12-28';
  var deadline = Date.parse(cutoff + 'T00:00:00+09:00');
  var timer;

  function update() {
    clearTimeout(timer);
    var remaining = deadline - Date.now();
    if (remaining > 0) {
      timer = setTimeout(update, Math.min(remaining, 86400000));
      return;
    }

    document.querySelectorAll('[data-fuyu-status]').forEach(function (el) {
      el.textContent = '新規受付は終了しました';
    });
    // 日付をまたいで開いたままのページでも、受付中の案内を外す。
    document.querySelectorAll('[data-expires="' + cutoff + '"]').forEach(function (el) {
      el.remove();
    });
    document.querySelectorAll('[data-from="' + cutoff + '"]').forEach(function (el) {
      el.hidden = false;
    });
  }

  update();
  window.addEventListener('pageshow', update);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) update();
  });
})();
