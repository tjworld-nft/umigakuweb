'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const { execFileSync, spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');
const { verify, report, root } = require('./report.cjs');
const { storefront, wallet } = require('./ui.cjs');
const { chromium, webkit } = require('playwright');
const suite = report('架空の回数券での動作確認');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'umi-qa-'));
const disabled = ['mail','mb_send_mail','curl_exec','curl_multi_exec','fsockopen','pfsockopen',
  'stream_socket_client','socket_connect','proc_open','exec','shell_exec','system','passthru','popen'];
const phpArgs = ['-d','disable_functions='+disabled.join(','),'-d','sendmail_path=/bin/false',
  '-d','allow_url_fopen=0','-d','sys_temp_dir='+dir];
const env = {PATH:process.env.PATH, TMPDIR:dir, TZ:'Asia/Tokyo', LANG:'C'};
function php(...args) {
  return execFileSync('php', [...phpArgs,...args], {env,cwd:root,stdio:'pipe',encoding:'utf8',timeout:60000});
}
async function server(engine, run) {
  const data = path.join(dir, engine);
  php('.agents/umi-wallet/sample.php',data,'test');
  verify(JSON.parse(fs.readFileSync(path.join(data,'settings.json'))).mode==='test','テスト用データを確認');
  const socket = net.createServer().listen(0, '127.0.0.1');
  await once(socket,'listening');
  const address='127.0.0.1:'+socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  const proc=spawn('php',[...phpArgs,'-S',address,'.agents/umi-wallet/local.php'],{
    cwd:root, env:{...env,UMI_PASS_DIR:data},stdio:'ignore'
  });
  try {
    const origin='http://'+address;
    let up=false;
    for (let attempt=0;attempt<100 && proc.exitCode===null;attempt++) {
      await wait(100);
      try {
        const response=await fetch(origin+'/kaisuken/wallet/',{redirect:'error',signal:AbortSignal.timeout(2000)});
        up=response.ok && (await response.text()).includes('data-mode="live"');
        if (up) break;
      } catch { /* 起動を待つ */ }
    }
    verify(up && proc.exitCode===null,'ローカルPHPの起動');
    await run({origin,data});
  } finally {
    if (proc.exitCode===null && !proc.signalCode) {
      const done=once(proc,'exit');
      proc.kill();
      await done;
    }
  }
}

async function main() {
  await suite.check('検査データと送信先の分離',()=>{
    const flags=php('-r','echo json_encode([function_exists("mail"),function_exists("mb_send_mail"),function_exists("curl_exec"),ini_get("sendmail_path"),ini_get("allow_url_fopen")]);');
    verify(JSON.stringify(JSON.parse(flags))===JSON.stringify([false,false,false,'/bin/false','0']),'テスト用PHPの送信停止設定');
    verify(fs.readFileSync(path.join(root,'kaisuken/wallet/lib/.htaccess'),'utf8').trim()==='Require all denied',
      '内部処理ディレクトリの閲覧制限');
    return '実メール・外部送信関数の制限と内部ファイル保護設定';
  });
  await suite.check('決済・発券・本人確認・同時利用・返金保留',()=>{
    verify(php('-r','echo function_exists("pcntl_fork") ? "yes" : "no";')==='yes','PHP pcntl が必要');
    const count=php('.agents/umi-wallet/test.php').match(/Total: (\d+) checks passed/);
    verify(count && Number(count[1])>=40,'台帳の試験不足');
    return count[1]+'件。8件の同時操作を含む';
  });
  await suite.check('閲覧権限・店舗専用操作・ログイン期限',()=>{
    verify(php('.agents/umi-wallet/monitor/access.php').trim()==='OK','権限またはセッション期限');
    return '他会員との分離・権限・ログアウト・確認コード期限・店舗15分/8時間・会員7日';
  });
  await suite.check('暗号化バックアップの復元',()=>{
    verify(php('.agents/umi-wallet/snapshot-test.php').startsWith('PASS '),'復元と残数の照合');
    return '架空の3券・残り9回・追加3枚を照合';
  });
  await suite.check('点検機能の自己テスト',()=>require('./self-test.cjs')());
  for (const [engine,type] of Object.entries({Chromium:chromium, WebKit:webkit})) {
    await suite.check(engine+' の隔離環境',async()=>server(engine,async config=>{
      const opts={headless:true};
      if (engine==='Chromium' && process.platform==='darwin' && !fs.existsSync(chromium.executablePath()))
        opts.executablePath='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
      const browser=await type.launch(opts);
      try {
        for (const key of ['kaisuken','fun-diving','refresh']) {
          await suite.check(engine+' /'+key+'/',()=>storefront(browser,config,key));
        }
        await suite.check(engine+' お客様・店舗の操作',()=>wallet(browser,config));
      } finally {await browser.close();}
    }));
  }
}
main().catch(()=>{process.exitCode=1;console.error('ローカル点検を完了できませんでした');}).finally(()=>{
  suite.finish();
  fs.rmSync(dir,{recursive:true,force:true});
});
