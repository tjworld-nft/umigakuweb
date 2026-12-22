(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const demo = document.body.dataset.mode === 'demo';
  const LINE_URL = 'https://lin.ee/kK3d5p2';
  const VIEWS = ['loading', 'login', 'verify', 'customer', 'staff'];
  const KINDS = [
    { kind: 'beach', name: 'ビーチ2本', extra: '' },
    { kind: 'bonus', name: 'ビーチ2本＋3本目無料', extra: '' },
    { kind: 'miyagawa', name: '宮川湾ボート', extra: '6,600円' },
    { kind: 'jogashima', name: '城ヶ島ボート', extra: '10,100円' },
    { kind: 'refresh', name: 'リフレッシュ', extra: '6,600円' },
  ];

  let state = null;
  let shownKey = '';
  let lastRole = null;
  let lastView = null;
  let reader = null; // 読み込み中のGET
  let posting = false;
  let failed = false;
  let timer = 0;
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('umi-wallet-login') : null;

  /* ---------- 小さな道具 ---------- */

  function h(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === false || value == null) continue;
      if (key === 'onclick') node.addEventListener('click', value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...kids.filter((kid) => kid != null && kid !== false));
    return node;
  }

  function facts(rows) {
    return h('dl', { class: 'facts' }, ...rows.filter(Boolean).map(([name, value, strong]) =>
      h('div', { class: strong && 'strong' }, h('dt', null, name), h('dd', null, String(value)))));
  }

  function dateText(day) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day || '');
    return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : '—';
  }

  const plain = (text) => String(text || '').normalize('NFKC').toLowerCase().replace(/\s/g, '');

  // 見本では、外へ出るリンクを開かない
  function link(label, href, cls) {
    return demo
      ? h('span', { class: `btn ${cls}`, 'aria-disabled': 'true' }, `${label}（見本では開きません）`)
      : h('a', { class: `btn ${cls}`, href, rel: 'noopener' }, label);
  }

  function tell(text, focus) {
    $('notice').textContent = text || '';
    if (text && focus) $('notice').focus();
  }

  function fail(text) {
    failed = true;
    closeDialog();
    $('problem').hidden = false;
    $('problem-text').textContent = text;
    $('problem').scrollIntoView({ block: 'center' });
  }

  function clearFailure() {
    failed = false;
    $('problem').hidden = true;
    $('problem-text').textContent = '';
  }

  /* ---------- 画面の切りかえ ---------- */

  function show(name) {
    for (const view of VIEWS) $(`${view}-view`).hidden = view !== name;
    if (!name || name === 'loading') return;
    if (lastView && lastView !== name) $(name === 'verify' ? 'code' : `${name}-title`).focus();
    lastView = name;
  }

  // お客様の情報を画面から消す
  function wipe() {
    clearTimeout(timer);
    state = null;
    shownKey = '';
    closeDialog();
    tell('');
    $('logout').hidden = true;
    for (const id of ['customer-passes', 'customer-links', 'customer-notify', 'staff-passes']) $(id).replaceChildren();
    $('search-count').textContent = '';
    $('exceptions').replaceChildren();
  }

  function resetForms() {
    for (const id of ['login-form', 'verify-form', 'issue-form']) $(id).reset();
    $('search').value = '';
    $('issue').open = false;
  }

  function apply(next) {
    const key = JSON.stringify({ ...next, csrf: '', message: '' });
    if (state && state.role !== next.role) {
      wipe();
      resetForms();
    }
    state = next;
    clearFailure();
    if (key === shownKey) return; // 変わっていなければ、読んでいる途中の画面を動かさない
    shownKey = key;
    render();
  }

  function render() {
    closeDialog();
    if (lastRole && lastRole !== state.role) resetForms();
    lastRole = state.role;
    $('logout').hidden = state.role === 'guest';
    if (state.role === 'customer') {
      renderCustomer();
      show('customer');
    } else if (state.role === 'staff') {
      renderStaff();
      show('staff');
    } else if (state.pending) {
      show('verify');
    } else {
      renderLogin();
      show('login');
    }
  }

  /* ---------- 通信 ---------- */

  async function send(body, control) {
    const limit = setTimeout(() => control.abort(), 20000);
    try {
      const options = { credentials: 'same-origin', cache: 'no-store', signal: control.signal, headers: { Accept: 'application/json' } };
      if (body) {
        options.method = 'POST';
        options.headers['Content-Type'] = 'application/json';
        options.headers['X-CSRF-Token'] = state.csrf;
        options.body = JSON.stringify(body);
      }
      const response = await fetch('api.php', options);
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const error = new Error(data && typeof data.error === 'string' ? data.error : '');
        error.status = response.status;
        throw error;
      }
      if (!data || !['guest', 'customer', 'staff'].includes(data.role) || !Array.isArray(data.passes)) throw new Error('');
      return data;
    } finally {
      clearTimeout(limit);
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (state && state.role === 'staff') {
      timer = setTimeout(() => {
        wipe();
        resetForms();
        show('loading');
        load();
      }, 901000);
    }
    if (state && state.role === 'customer' && !document.hidden && !failed) timer = setTimeout(() => load(true), 30000);
  }

  // quiet: いまの画面を出したまま、裏で読み直す
  async function load(quiet) {
    if (posting) return;
    const control = new AbortController();
    const before = reader;
    reader = control;
    if (before) before.abort();
    if (!quiet) {
      wipe();
      clearFailure();
      show('loading');
    }
    try {
      const next = await send(null, control);
      if (reader !== control) return;
      apply(next);
      if (next.message) tell(next.message);
    } catch (error) {
      if (reader !== control) return;
      const expired = error.status === 401 || error.status === 403;
      if (expired) resetForms();
      if (expired || !quiet) {
        wipe();
        show(null);
      }
      fail(error.message && error.status ? error.message
        : quiet ? '最新の状態を確認できませんでした。表示が古い可能性があります。'
          : '読み込めませんでした。電波の状態を確かめてください。');
    }
    if (reader === control) reader = null;
    schedule();
  }

  async function post(body) {
    if (posting || !state) return null;
    posting = true;
    clearTimeout(timer);
    if (reader) {
      const before = reader;
      reader = null;
      before.abort();
    }
    tell('');
    clearFailure();
    document.body.classList.add('is-busy');
    let next = null;
    try {
      next = await send(body, new AbortController());
      apply(next);
      closeDialog();
    } catch (error) {
      next = null;
      const status = error.status || 0;
      const unknown = !status || status >= 500;
      const entry = ['request', 'verify', 'demo'].includes(body.action);
      // 結果が分からない・情報が古いときは、読み直すまで次の操作をさせない
      if (!entry && (unknown || [401, 403, 409].includes(status) || body.action === 'logout')) {
        if (status === 401 || status === 403 || body.action === 'logout') resetForms();
        wipe();
        show(null);
      }
      const text = status ? error.message : '';
      fail(unknown
        ? `${text}結果を確認できませんでした。もう一度操作する前に、最新の状態を読み込んでください。`
        : text || '操作できませんでした。最新の状態を読み込んでください。');
    }
    posting = false;
    document.body.classList.remove('is-busy');
    schedule();
    return next;
  }

  /* ---------- 確認の画面 ---------- */

  function openDialog(title, ...nodes) {
    $('dialog-title').textContent = title;
    $('dialog-body').replaceChildren(...nodes.filter(Boolean));
    if (!$('dialog').open) $('dialog').showModal();
    $('dialog').scrollTop = 0;
    $('dialog-title').focus();
  }

  function closeDialog() {
    if ($('dialog').open) $('dialog').close();
    $('dialog-title').textContent = '';
    $('dialog-body').replaceChildren();
  }

  function confirmDialog({ title, rows, note, label, danger, back, run }) {
    const opened = performance.now();
    const go = h('button', {
      type: 'button',
      class: `btn ${danger ? 'btn-danger' : 'btn-main'}`,
      onclick: () => {
        // 前の画面の連打で、そのまま確定しないように
        if (posting || performance.now() - opened < 400) return;
        go.textContent = '通信しています…';
        go.disabled = true;
        run();
      },
    }, label);
    openDialog(title, rows && facts(rows), note && h('p', { class: 'warn' }, note), h('div', { class: 'sheet-foot' },
      h('button', { type: 'button', class: 'btn btn-line', onclick: () => { if (!posting) (back || closeDialog)(); } }, '戻る'), go));
  }

  /* ---------- ログイン ---------- */

  const staffLogin = () => location.hash === '#staff';

  function renderLogin() {
    const staff = staffLogin();
    $('login-title').textContent = staff ? '店舗ログイン' : '回数券をひらく';
    $('login-lead').textContent = demo ? '見本では、メールアドレスの入力と送信はできません。'
      : staff ? '店舗のメールアドレスとパスワードを入れてください。'
        : '決済・お申し込みのときのメールアドレスを入れてください。登録済みの場合に、確認コードが届きます。';
    $('password-row').hidden = !staff;
    $('login-password').required = staff;
    if (!staff) $('login-password').value = '';
    $('login-switch').textContent = staff ? 'お客様の画面へ' : '店舗の方はこちら';
    $('login-switch').setAttribute('href', staff ? '#guest' : '#staff');
  }

  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (demo) return;
    const staff = staffLogin();
    const body = { action: 'request', email: $('login-email').value.trim(), staff };
    if (staff) body.password = $('login-password').value;
    const next = await post(body);
    $('login-password').value = '';
    if (next) tell(next.message);
  });

  $('verify-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const code = $('code').value.normalize('NFKC').replace(/\D/g, '');
    if (code.length !== 6) {
      $('code').setCustomValidity('6桁の数字を入れてください。');
      $('code').reportValidity();
      return;
    }
    const next = await post({ action: 'verify', code });
    $('code').value = '';
    if (next) tell(next.message);
  });
  $('code').addEventListener('input', () => $('code').setCustomValidity(''));

  async function logout() {
    const next = await post({ action: 'logout' });
    if (!next) return;
    if (channel) channel.postMessage('refresh');
    resetForms();
    tell(next.message);
  }

  /* ---------- お客様 ---------- */

  function ticket(pass) {
    const dots = h('div', { class: 'dots', 'aria-hidden': 'true' });
    for (let i = 0; i < pass.plan; i += 1) dots.append(h('i', { class: i < pass.remaining && 'on' }));
    const history = recent(pass);
    return h('article', { class: `ticket${pass.canUse || pass.canUndo || ['本日使用済み','利用可能'].includes(pass.status) ? '' : ' is-off'}` },
      h('div', { class: 'ticket-main' },
        h('div', { class: 'ticket-top' }, h('h2', null, `${pass.plan}回券`), h('span', { class: 'chip' }, pass.status)),
        h('p', { class: 'left' }, h('span', null, '残り'), h('b', null, String(pass.remaining)), h('span', null, '回')),
        dots),
      h('div', { class: 'ticket-stub' }, facts([
        pass.plan === 12 && ['ビーチ3本目の無料券', pass.remaining && ['利用可能', '本日使用済み'].includes(pass.status) ? `残り${pass.bonus}枚` : '現在利用不可', true],
        ['お名前', `${pass.name} 様`],
        ['期限', dateText(pass.expires)],
        ['購入日', dateText(pass.bought)],
        ['券番号', pass.id],
      ])),
      h('div', { class: 'history' }, h('h3', null, '最近の利用'),
        history.length
          ? h('ul', null, ...history.map((item) => h('li', null, h('time', { datetime: item.day }, dateText(item.day)), h('span', null, item.description))))
          : h('p', { class: 'small' }, 'まだ利用はありません。')));
  }

  function recent(pass) {
    return [...(pass.history || [])].sort((a, b) => String(b.day).localeCompare(String(a.day))).slice(0, 5);
  }

  function renderCustomer() {
    $('customer-passes').replaceChildren(...(state.passes.length
      ? state.passes.map(ticket)
      : [h('p', { class: 'box empty' }, 'このメールアドレスの回数券は、見つかりませんでした。公式LINEでお問い合わせください。')]));
    $('customer-links').replaceChildren(
      link('公式LINEで予約する', LINE_URL, 'btn-green'),
      link('回数券を買う', '/kaisuken/', 'btn-line'));

    const notify = [h('p', null, state.lineLinked ? '利用のお知らせは、LINEに届きます。' : '利用のお知らせは、メールに届きます。')];
    if (state.lineLinked) {
      notify.push(h('button', {
        type: 'button',
        class: 'btn btn-line btn-small',
        onclick: () => confirmDialog({
          title: 'LINE通知を解除しますか？',
          note: '解除したあとは、メールでお知らせします。',
          label: '解除する',
          run: async () => {
            const next = await post({ action: 'unlink' });
            if (next) tell(next.message || 'LINE通知を解除しました。', true);
          },
        }),
      }, 'LINE通知を解除'));
    } else if (state.lineAvailable) {
      notify.push(link('LINE通知を連携', 'line.php', 'btn-line btn-small'));
    }
    $('customer-notify').replaceChildren(...notify);
  }

  /* ---------- 店舗 ---------- */

  function checkPayment(row) {
    const form = h('form', { method: 'post' });
    const name = h('input', { required: true, maxlength: '80', autocomplete: 'off' });
    const email = h('input', { required: true, type: 'email', maxlength: '254', autocomplete: 'off' });
    form.append(h('p', { class: 'warn' }, 'Stripeの入金とご本人を照合してから、登録先を入力してください。登録済みなら台帳と同じお名前を使います。'),
      facts([['入金日', row.bought], ['決済番号の末尾', row.reference], ['決済時の名前', row.name || '未入力'], ['メール', row.email || '未入力']]),
      h('label', null, '確認したお名前', name), h('label', null, 'ご本人専用のメール', email),
      h('button', { type: 'submit', class: 'btn btn-main btn-wide' }, '登録先を確認する'),
      h('button', { type: 'button', class: 'btn btn-line btn-wide', onclick: closeDialog }, '閉じる'));
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = { action: 'approve', id: row.id, email: email.value.trim(), name: name.value.trim() };
      confirmDialog({title: 'ご本人を確認しましたか？', rows: [['お名前',data.name],['メール',data.email],['入金日',row.bought],['発券',row.plan+'回券']],
        label: '確認済み・発券する', run: async () => { const next = await post(data); if (next) tell(next.message,true); }});
    });
    openDialog('入金済み・'+row.plan+'回券', form);
  }

  function renderStaff() {
    $('issue-date').max = state.today;
    if (!$('issue-date').value) $('issue-date').value = state.today;
    $('exceptions').replaceChildren(
      ...(state.review || []).map(row => h('button', { type:'button',class:'btn btn-line btn-wide',onclick:()=>checkPayment(row) },
        '入金済み・本人確認待ち　'+row.bought+'　'+row.plan+'回券')),
      ...(state.failedJobs || []).map(job => h('button', { type:'button',class:'btn btn-line btn-wide',onclick:()=>{
        confirmDialog({ title:'お知らせを再送しますか？', rows:[['券番号',job.pass],['内容',({issue:'発券',undo:'取消',use:'利用',expiry:'期限'})[job.kind]]],
          label:'再送する',run:async()=>{ const next=await post({action:'retry',id:job.id}); if(next)tell(next.message,true); } });
      } }, '未送信　'+job.pass+'　再送を確認する')));

    const errors = Number(state.deliveryErrors) || 0;
    $('delivery').hidden = !errors;
    $('delivery').textContent = errors ? `お客様へのお知らせで、要確認が${errors}件あります。` : '';
    renderList();
  }

  function renderList() {
    if (!state || state.role !== 'staff') return;
    const word = state.searchRequired ? '' : plain($('search').value);
    const found = state.passes.filter((pass) => [pass.name, pass.id, pass.email].some((text) => plain(text).includes(word)));
    $('search-count').textContent = found.length ? `${found.length}件` : state.searchRequired && !$('search').value.trim() ? 'お名前または券番号で検索してください。' : '見つかりません。';
    if (state.searchRequired && found.length === 15) $('search-count').textContent = '15件まで表示しています。券番号で絞り込めます。';
    $('staff-passes').replaceChildren(...found.map((pass) => h('li', null,
      h('button', { type: 'button', class: `row${pass.canUse ? '' : ' is-off'}`, onclick: () => openPass(pass) },
        h('span', null,
          h('span', { class: 'name' }, `${pass.name} 様`),
          h('span', { class: 'small' }, `${pass.id}・${pass.plan}回券`),
          h('span', { class: 'small' }, pass.email),
          !pass.canUse && h('span', { class: 'state' }, pass.canUndo ? '本日使用済み' : pass.status)),
        h('span', { class: 'count' }, '残り', h('b', null, String(pass.remaining)), '回')))));
  }

  function openPass(pass) {
    if (posting) return;
    const sameName = state.passes.some((other) => plain(other.name) === plain(pass.name) && other.id !== pass.id);
    openDialog(`${pass.name} 様`,
      facts([
        ['券番号', `${pass.id}（${pass.plan}回券）`],
        ['残り', `${pass.remaining}回`, true],
        pass.plan === 12 && ['ビーチ3本目の無料券', pass.remaining ? `${pass.bonus}枚` : '利用終了'],
        ['期限', dateText(pass.expires)],
      ]),
      sameName && h('p', { class: 'warn' }, `同じお名前の券が複数あります。券番号とメールをご確認ください。${pass.email}`),
      !pass.canUse && h('p', { class: 'warn' }, pass.canUndo ? '本日はもう使用済みです。' : `いまは使えません（${pass.status}）。`),
      h('div', { class: 'menu' }, ...KINDS.map((item) => {
        const noBonus = item.kind === 'bonus' && !(pass.bonus > 0);
        const side = item.kind === 'bonus' ? (noBonus ? '無料券なし' : '無料券 1枚') : item.extra ? `差額 ${item.extra}` : '差額なし';
        return h('button', { type: 'button', disabled: !pass.canUse || noBonus, onclick: () => confirmUse(pass, item) },
          h('span', null, item.name), h('small', null, side));
      })),
      pass.canUndo && h('button', { type: 'button', class: 'btn btn-line btn-wide', onclick: () => confirmUndo(pass) }, '本日の使用を取り消す'),
      h('button', { type: 'button', class: 'btn btn-line btn-wide', onclick: closeDialog }, '閉じる'));
  }

  function result(next, pass, fallback) {
    const now = next.passes.find((item) => item.id === pass.id);
    if (!next.searchRequired) $('search').value = '';
    renderList();
    tell(`${next.message || fallback} ${pass.name} 様（${pass.id}）${now ? `残り${now.remaining}回` : ''}`, true);
  }

  function confirmUse(pass, item) {
    const bonus = item.kind === 'bonus';
    confirmDialog({
      title: `${pass.name} 様`,
      rows: [
        ['券番号', pass.id],
        ['内容', item.name],
        ['いただく差額', item.extra || 'なし'],
        ['残り', `${pass.remaining} → ${pass.remaining - 1}回`, true],
        bonus && ['ビーチ3本目の無料券', `${pass.bonus} → ${pass.bonus - 1}枚`, true],
      ],
      label: '1回分を使う',
      back: () => openPass(pass),
      run: async () => {
        const next = await post({ action: 'use', id: pass.id, version: pass.version, kind: item.kind });
        if (next) result(next, pass, '使用を記録しました。');
      },
    });
  }

  function confirmUndo(pass) {
    const used = (pass.history || []).find((item) => item.day === state.today && !item.description.startsWith('取消済み'));
    confirmDialog({
      title: `${pass.name} 様`,
      rows: [
        ['券番号', pass.id],
        used && ['本日の記録', used.description],
        ['残り', `${pass.remaining} → ${pass.remaining + 1}回`, true],
        used && used.description === 'ビーチ2本＋3本目無料' && ['ビーチ3本目の無料券', `${pass.bonus} → ${pass.bonus + 1}枚`, true],
      ],
      note: '本日の使用を取り消します。',
      label: '取り消す',
      danger: true,
      back: () => openPass(pass),
      run: async () => {
        const next = await post({ action: 'undo', id: pass.id, version: pass.version });
        if (next) result(next, pass, '使用を取り消しました。');
      },
    });
  }

  $('issue-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (posting || !state) return;
    const form = event.currentTarget;
    const body = {
      action: 'issue',
      name: $('issue-name').value.trim(),
      email: $('issue-email').value.trim(),
      plan: Number(form.elements.plan.value),
      payment: form.elements.payment.value,
      receipt: $('issue-receipt').value.trim(),
      bought: $('issue-date').value,
    };
    for (const [id, value] of [['issue-name', body.name], ['issue-receipt', body.receipt]]) {
      if (value) continue;
      $(id).value = '';
      $(id).reportValidity();
      return;
    }
    confirmDialog({
      title: 'この内容で発券しますか？',
      rows: [
        ['お名前', `${body.name} 様`],
        ['メール', body.email],
        ['券の種類', `${body.plan}回券`, true],
        ['お支払い', body.payment === 'cash' ? '現金（入金済み）' : '銀行振込（入金済み）'],
        ['入金日', body.bought],
        ['受領番号', body.receipt],
      ],
      note: 'カード払いの方ではないことを、確かめてください。',
      label: '発券する',
      run: async () => {
        const next = await post(body);
        if (!next) return;
        form.reset();
        $('issue-date').value = next.today;
        $('issue').open = false;
        tell(next.message || `${body.name} 様の${body.plan}回券を発券しました。`, true);
      },
    });
  });

  /* ---------- はじめる ---------- */

  if (channel) channel.onmessage = () => { if (!posting) load(); };
  $('logout').addEventListener('click', logout);
  $('verify-cancel').addEventListener('click', logout);
  $('reload').addEventListener('click', () => load());
  $('staff-refresh').addEventListener('click', () => { $('search').value=''; load(); });
  let searchWait = 0;
  $('search').addEventListener('input', () => {
    if (!state || !state.searchRequired) { renderList(); return; }
    clearTimeout(searchWait);
    $('staff-passes').replaceChildren();
    $('search-count').textContent = '検索中…';
    async function lookup() {
      if (!state || state.role !== 'staff') return;
      if (posting) { searchWait=setTimeout(lookup,250); return; }
      const text=$('search').value.trim();
      const result=await post({action:'search',text});
      if (!result) return;
      if (text!==$('search').value.trim()) $('staff-passes').replaceChildren();
      else renderList();
    }
    searchWait=setTimeout(lookup,300);
  });
  $('dialog').addEventListener('cancel', (event) => { if (posting) event.preventDefault(); });

  window.addEventListener('hashchange', () => {
    if (!state || state.role !== 'guest' || state.pending) return;
    renderLogin();
    $('login-title').focus();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(timer);
      if (!posting && state && state.role !== 'guest') {
        wipe();
        resetForms();
        show('loading');
      }
    }
    else load(Boolean(state && state.role === 'guest')); // コードを見に行って戻った人の入力は残す
  });
  window.addEventListener('pagehide', () => {
    wipe();
    resetForms();
    show('loading');
  });
  window.addEventListener('pageshow', (event) => { if (event.persisted) load(); });

  if (demo) {
    document.body.prepend(h('p', { class: 'demo-bar' }, '見本です。決済や送信は行いません。'));
    document.querySelector('.brand').removeAttribute('href');
    $('login-form').hidden = true;
    $('login-switch').hidden = true;
    const enter = (label, staff) => h('button', {
      type: 'button',
      class: `btn ${staff ? 'btn-line' : 'btn-main'}`,
      onclick: async () => {
        const next = await post({ action: 'demo', staff });
        if (next) tell(next.message);
      },
    }, label);
    $('demo-login').append(enter('お客様として体験', false), enter('お店として体験', true));
    $('issue-form').prepend(h('p', { class: 'small' }, '見本です。本物のお名前やメールは入れないでください。'));
  }

  load();
})();
