// 初心者ガイドの年間費用。講習費は定額。器材レンタルは潜る本数ではなく日数分。
(() => {
  const root = document.getElementById('budget');
  if (!root) return;
  const field = name => root.querySelector('#db-' + name);
  const yen = n => '¥' + n.toLocaleString('ja-JP');
  function calculate() {
    const course = Number(field('course').value);
    const days = Number(field('days').value);
    const gear = Number(field('gear').value);
    const price = Number(field('site').value);
    const lessons = course ? 53900 : 0;
    const trips = course + days;
    const rent = trips * gear;

    field('site').disabled = !days;
    field('lesson-label').textContent = course ? '講習費（実技' + course + '日）' : '講習なし';
    field('lesson').textContent = yen(lessons);
    field('fun-label').textContent = days ? 'ファン ' + yen(price) + ' × ' + days + '日' : 'ファンなし';
    field('fun').textContent = yen(price * days);
    field('rent-label').textContent = gear ? '器材 ' + yen(gear) + ' × ' + trips + '日' : '器材持参';
    field('rent').textContent = yen(rent);
    field('total').textContent = yen(lessons + price * days + rent);
    field('visits').textContent = trips ? '日帰りなら、交通費は別に' + trips + '往復分です。' : '潜る日数を選んでください。';
  }
  root.addEventListener('change', calculate);
  window.addEventListener('pageshow', calculate);
  calculate();
  root.querySelector('.db-panel').hidden = false;
})();
