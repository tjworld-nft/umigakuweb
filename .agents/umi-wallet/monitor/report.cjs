'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

class Finding extends Error {}
function verify(condition, label) {
  if (!condition) throw new Finding(label);
}

// All labels come from the checks. Never log response bodies, cookies or browser errors.
function report(title) {
  const rows = [];
  function log(line) {
    console.log(line);
    if (process.env.GITHUB_STEP_SUMMARY)
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n');
  }
  return {
    async check(name, task) {
      try {
        const result = await task();
        rows.push(['✅', name, result || '正常']);
      } catch (e) {
        const reason = e instanceof Finding ? e.message : '処理中断。実行環境と対象画面を確認';
        rows.push(['❌', name, reason]);
        process.exitCode = 1;
        if (process.env.GITHUB_ACTIONS) console.log('::error::' + name + ' — ' + reason);
        else if (process.env.UMI_DEBUG === '1') console.error(e.stack);
      }
    },
    finish() {
      const passed = rows.filter(r => r[0] === '✅').length;
      log('## ' + title + '　' + passed + ' / ' + rows.length + ' 項目合格');
      log('| 判定 | 点検した内容 | 結果・確認箇所 |');
      log('|---|---|---|');
      for (const row of rows) log('| ' + row.join(' | ') + ' |');
      if (!rows.length) process.exitCode = 1;
    }
  };
}
module.exports = { report, verify, read, root };
