'use strict';
// Ordinary anonymous page loads only. No submitted forms, redirects or persistent sessions.
const { report, verify, read } = require('./report.cjs');
const base = 'https://miura-diving.com';
const mount = '/kaisuken/wallet/';
const paths = new Set(['/kaisuken/', '/fun-diving/', '/refresh/', mount, mount+'index.php',
  mount+'api.php', mount+'wallet.css', mount+'wallet.js',
  '/css/kaisuken.css','/css/refresh-pass.css','/css/fun-pass.css']);

async function visit(path) {
  verify(paths.has(path), '監視対象外のURL');
  let res;
  for (let i=0; i<2; ++i) {
    try {
      res = await fetch(base+path, {method:'GET', redirect:'manual', credentials:'omit',
        signal:AbortSignal.timeout(12000), headers:{'Cache-Control':'no-cache'}});
      if (res.status < 500 || i) break;
      await res.body?.cancel();
    } catch {
      if (i) verify(false, 'HTTPS接続または応答時間を確認');
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  verify(res.status===200, 'HTTP ' + res.status + '。公開状態を確認');
  verify(Number(res.headers.get('content-length')) < 1500000, '応答サイズが想定外');
  const body = await res.text();
  verify(body.length > 0 && body.length < 1500000, '応答サイズが想定外');
  return {body, headers:res.headers};
}

function protections(headers) {
  const has = (name,value) => (headers.get(name)||'').toLowerCase().split(',').some(v=>v.trim()===value);
  verify(has('cache-control','no-store') && has('cache-control','private'), 'キャッシュ禁止設定');
  verify(has('x-frame-options','deny') && has('x-content-type-options','nosniff'), '埋め込み・型判定の制限');
  verify(has('referrer-policy','no-referrer') && has('x-robots-tag','noindex'), '参照元・検索除外の設定');
  const policies = (headers.get('content-security-policy')||'').split(';').map(x=>x.trim().replace(/\s+/g,' '));
  for (const key of ['default-src','object-src','base-uri','frame-ancestors','form-action','script-src','style-src','connect-src','img-src']) {
    const source = ['default-src','object-src','base-uri','frame-ancestors'].includes(key) ? "'none'" : "'self'";
    verify(policies.find(p=>p.startsWith(key+' '))===key+' '+source,'CSPの '+key+' を確認');
  }
}

function guest({body,headers}) {
  protections(headers);
  verify(headers.get('content-type')?.startsWith('application/json'), '応答の種類');
  const cookie=headers.getSetCookie().find(c=>c.startsWith('__Host-umiWallet='));
  const attrs=(cookie||'').toLowerCase().split(';').slice(1).map(x=>x.trim());
  verify(['secure','httponly','samesite=lax','path=/'].every(a=>attrs.includes(a)) &&
    !attrs.some(a=>a.startsWith('domain=')), 'セッションCookieの保護設定');
  const state=JSON.parse(body);
  verify(state.role==='guest' && state.pending===false && state.lineLinked===false &&
    state.deliveryErrors===0 && !state.message && typeof state.csrf==='string' && state.csrf.length>=32 &&
    ['passes','review','failedJobs'].every(k=>Array.isArray(state[k]) && !state[k].length) &&
    Object.keys(state).every(k=>['role','csrf','today','pending','review','failedJobs','searchRequired','passes',
      'lineAvailable','lineLinked','deliveryErrors','message'].includes(k)), '未ログインの応答範囲を確認');
}

function wallet({body,headers}) {
  protections(headers);
  verify(headers.get('content-type')?.startsWith('text/html') && body.includes('data-mode="live"') &&
    body.includes(read('kaisuken/wallet/body.html').trim()),'残高画面と公開版の相違');
  verify((body.match(/<script\b/gi)||[]).length===1 && /<script defer src="wallet\.js\?v=\d+"><\/script>/.test(body)
    && /href="wallet\.css\?v=\d+"/.test(body), '読み込み先を確認');
}
async function run() {
  const r=report('本番の匿名閲覧');
  for (const url of [mount,mount+'index.php'])
    await r.check(url,async()=>{ wallet(await visit(url)); return '残高画面・キャッシュ禁止・CSP'; });
  await r.check('ログイン前の表示範囲', async()=>{ guest(await visit(mount+'api.php')); return '匿名・残高なし・Cookie設定'; });
  for (const url of [...paths].filter(x=>!x.startsWith(mount)||/\.(js|css)$/.test(x))) {
    await r.check(url,async()=>{
      const expected=read(url.slice(1)+(url.endsWith('/')?'index.html':''));
      let response=await visit(url);
      if (response.body!==expected) {
        // Avoid reporting transient differences while the public server finishes publishing.
        await new Promise(resolve=>setTimeout(resolve,25000));
        response=await visit(url);
      }
      const {body,headers}=response;
      const type=url.endsWith('/')?'text/html':url.endsWith('.css')?'text/css':'javascript';
      verify(headers.get('content-type')?.includes(type), 'ファイル形式を確認');
      verify(body===expected, '公開版に差異。デプロイと配信キャッシュを確認');
      return 'HTTP 200・公開内容一致';
    });
  }
  r.finish();
}
if (require.main===module) run().catch(()=>{console.error('本番点検を完了できませんでした');process.exitCode=1;});
module.exports={protections,guest,wallet};
