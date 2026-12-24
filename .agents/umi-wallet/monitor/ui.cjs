'use strict';
const fs = require('node:fs');
const path = require('node:path');
const axe = require('axe-core');
const {verify} = require('./report.cjs');
const widths = [320, 375, 430, 768, 1024, 1440, 390];
const line = 'https://lin.ee/kK3d5p2';
const tickets = [
  [3,'36,000','8x214n6T3bkG40Q3EL18c01'],
  [6,'69,000','00w7sL2CNbkG7d2b7d18c02'],
  [12,'138,000','14AfZhdhr88u68Y5MT18c03']
];
const flat = text => text.replace(/\s/g,'');
async function pageFor(browser, origin) {
  verify(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin), 'テスト専用URLではありません');
  const p=await browser.newPage({locale:'ja-JP', viewport:{width:390,height:844},hasTouch:true,
    reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Asia/Tokyo'});
  const errors=[];
  p.on('pageerror',()=>errors.push('script'));
  await p.context().route('**/*',route=>{
    const req=route.request(), u=new URL(req.url());
    if (u.origin===origin && (req.method()==='GET' ||
        (req.method()==='POST' && u.pathname==='/kaisuken/wallet/api.php'))) return route.continue();
    return route.abort();
  });
  return {p, errors};
}

async function layout(p,scope,label) {
  const panel=p.locator(scope);
  await panel.waitFor();
  await panel.scrollIntoViewIfNeeded();
  for (const width of widths) {
    await p.setViewportSize({width,height:844});
    const faults=await panel.evaluate(async el=>{
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const result=new Set();
      if (document.documentElement.scrollWidth>innerWidth+1 || el.scrollWidth>el.clientWidth+1)
        result.add('横はみ出し');
      const rect=el.getBoundingClientRect();
      if (rect.left < -1 || rect.right>innerWidth+1 || !rect.height) result.add('領域外');
      for(const n of el.querySelectorAll('button, input, .btn, a[data-stripe], a[data-ticket], #kaisuken .linkrow a, #kaisuken .mp-tix a')) {
        const r=n.getBoundingClientRect();
        if(!r.width || n.type==='radio') continue;
        if(r.left < -1 || r.right>innerWidth+1 || n.scrollWidth>n.clientWidth+2) result.add('操作部分の欠け');
        if(Math.min(r.width,r.height)<43.9) result.add('操作部分が44px未満');
        if(n.matches('input') && parseFloat(getComputedStyle(n).fontSize)<16) result.add('入力文字が16px未満');
      }
      return [...result];
    });
    verify(!faults.length, label+' '+width+'px '+faults.join('・'));
  }
}

// Run on local fixture pages only. Return rule identifiers, never markup or form values.
async function accessibility(p,label,selector) {
  if(!await p.evaluate(()=>!!window.axe)) await p.evaluate(axe.source);
  const failures=await p.evaluate(async scope=>{
    const result=await window.axe.run(scope || document,{
      runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
      resultTypes:['violations']
    });
    return result.violations.map(v=>v.id);
  },selector);
  verify(!failures.length,label+' '+failures.join('・'));
}

async function storefront(browser,{origin},key) {
  const {p,errors}=await pageFor(browser,origin);
  try {
    const selector={kaisuken:'#tickets','fun-diving':'#kaisuken',refresh:'#kaisuken'}[key];
    await p.goto(origin+'/'+key+'/?ocean=off',{waitUntil:'domcontentloaded'});
    const section=p.locator(selector);
    await layout(p,selector,key);
    const text=flat(await section.innerText());
    if(key==='kaisuken'){
      verify(await p.locator('[data-stripe]').count()===6 && await p.locator('[data-ticket]').count()===3,'購入ボタン数');
      for(const [n,price,slug] of tickets){
        const ticket=section.locator('#ticket-'+n);
        verify(flat(await ticket.locator('.kt__name').innerText())===n+'回券' &&
          (await ticket.locator('.kt__price').innerText()).includes('¥'+price),'券種別料金');
        const query='[data-stripe="'+n+'"]', links=p.locator(query);
        verify(await links.count()===2 && await ticket.locator(query).isVisible(),'決済ボタン');
        for(const a of await links.all()) {
          verify(await a.getAttribute('href')==='https://buy.stripe.com/'+slug &&
            (await a.getAttribute('rel')||'').includes('noopener'),'券種別の決済リンク');
        }
        verify(await ticket.locator('[data-ticket="'+n+'"]').getAttribute('href')===line,'LINE購入リンク');
      }
      verify(text.includes('ビーチの3本目が4回分無料'),'12回券の追加特典');
    }else{
      verify(await section.locator('a[href="/kaisuken/#tickets"]').isVisible(),'回数券へのリンク');
      if(key==='refresh'){
        const rates=await section.locator('dl > div').allInnerTexts();
        verify(rates.length===2 && /^器材持参の日.*¥6,600$/.test(flat(rates[0])) &&
          /^器材をぜんぶ借りる日.*¥12,100$/.test(flat(rates[1])) && text.includes('回数券1回分'),'リフレッシュ差額');
      } else {
        for(const [n,price] of tickets){
          verify(flat(await section.locator('a[href="/kaisuken/#ticket-'+n+'"]').innerText()).startsWith(n+'回券¥'+price),'ファンの券種別料金');
        }
        verify(text.includes('ビーチの3本目が無料になる券が4枚') && text.includes('1日1枚'),'ファンの追加特典');
      }
    }
    if(key!=='fun-diving') verify(await p.locator('a[href="/kaisuken/wallet/index.php"]').first().isVisible(),'残高へのリンク');
    await accessibility(p,key,selector);
    verify(!errors.length, '画面スクリプト');
    return widths.length+'幅・料金・リンク・アクセシビリティ';
  } finally { await p.close(); }
}

async function login(p,{origin,data},staff) {
  const id=staff?'店舗':'お客様';
  const email=staff?'owner@example.invalid':'demo@example.invalid';
  await p.goto(origin+'/kaisuken/wallet/'+(staff?'#staff':''));
  await p.locator('#login-form').waitFor();
  verify(await p.locator('#login-password').isVisible()===staff,id+'の入口');
  await layout(p,'#login-view',id+'ログイン');
  await accessibility(p,id+'ログイン');
  await p.locator('#login-email').fill(email);
  if(staff) await p.locator('#login-password').fill('only-demo-not-a-password');
  await p.locator('#login-form button').tap();
  await p.locator('#code').waitFor();
  await layout(p,'#verify-view','確認コード');
  verify(await p.locator('#code').getAttribute('autocomplete')==='one-time-code' &&
    await p.locator('#code').getAttribute('inputmode')==='numeric','スマホの確認コード入力');
  await accessibility(p,'確認コード');
  // sample.php writes only to a throwaway local mailbox in test mode.
  const mail=JSON.parse(fs.readFileSync(path.join(data,'test.ndjson'),'utf8').trim().split('\n').at(-1));
  verify(mail[0]===email && /確認コード\s+\d{6}/u.test(mail[2]),'テストメールと宛先');
  await p.locator('#code').fill(mail[2].match(/確認コード\s+(\d{6})/u)[1]);
  await p.locator('#code').press('Enter');
  await p.locator(staff?'#staff-view':'#customer-view').waitFor();
}

async function balance(p,remaining,bonus) {
  await p.locator('#customer-passes .left b').waitFor();
  verify(await p.locator('#customer-passes .left b').textContent()===String(remaining) &&
    await p.getByText('残り'+bonus+'枚',{exact:true}).isVisible(),'利用回数または追加ダイブの残り');
  verify(!/城ヶ島 あおい|三崎 海人/.test(await p.locator('body').textContent()) &&
    !await p.locator('#staff-view').isVisible(),'他の会員または店舗の表示');
}
async function wallet(browser,config) {
  const {p:c,errors:ce}=await pageFor(browser,config.origin);
  const {p:s,errors:se}=await pageFor(browser,config.origin);
  try {
    c.setDefaultTimeout(6000);
    s.setDefaultTimeout(6000);
    await login(c,config,false);
    await balance(c,9,3);
    await layout(c,'#customer-view','残高');
    await accessibility(c,'残高');
    verify(await c.locator('#customer-links a').first().getAttribute('href')===line,'LINE予約');
    await login(s,config,true);
    await s.locator('#search').fill('なぎさ');
    const row=s.getByRole('button',{name:/三浦 なぎさ/});
    await row.waitFor();
    verify(await s.locator('#staff-passes button').count()===1,'店舗検索結果');
    await layout(s,'#staff-view','店舗検索');
    await accessibility(s,'店舗検索');
    await row.tap();
    const dialog=s.locator('dialog[open]');
    await layout(s,'dialog[open]','メニュー');
    await accessibility(s,'メニュー');
    verify((await dialog.innerText()).includes('10,100円') &&
      (await dialog.getByRole('button',{name:/リフレッシュ/}).innerText()).includes('6,600円'),'店舗の差額');
    await dialog.getByRole('button',{name:/ビーチ2本＋3本目無料/}).tap();
    await layout(s,'dialog[open]','最終確認');
    await accessibility(s,'最終確認');
    const text=flat(await dialog.innerText());
    verify(text.includes('9→8回') && text.includes('3→2枚'),'確定前の残り表示');
    const confirm=async label=>{
      await s.waitForTimeout(450); // 意図しない連続タップを防ぐ400msの待機
      await dialog.getByRole('button',{name:label,exact:true}).tap();
      await dialog.waitFor({state:'hidden'});
    };
    await confirm('1回分を使う');
    await c.reload();
    await balance(c,8,2);
    await row.tap();
    verify(await dialog.locator('.menu button').count()===5 &&
      await dialog.locator('.menu button:enabled').count()===0 &&
      await dialog.getByText('本日はもう使用済みです。').isVisible(),'二重利用の防止');
    await dialog.getByText('本日の使用を取り消す').tap();
    await confirm('取り消す');
    await c.reload();
    await balance(c,9,3);
    for(const p of [s,c]){
      await p.locator('#logout').tap();
      await p.locator('#login-view').waitFor();
      verify(!(await p.locator('body').textContent()).includes('三浦 なぎさ') &&
        await p.locator('#login-password').inputValue()==='' && await p.locator('#code').inputValue()==='','ログアウト時の消去');
    }
    verify(!ce.length && !se.length,'画面スクリプト');
    return '7幅・本人確認・検索・9回/3枚 → 8回/2枚 → 9回/3枚・ログアウト';
  } finally {await s.close(); await c.close();}
}
module.exports={storefront,wallet};
