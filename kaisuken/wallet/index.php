<?php
declare(strict_types=1);
namespace OceanPass;
require __DIR__.'/lib/http.php';
secure();
try { $mode=store()->c['mode']==='demo'?'demo':'live'; }
catch (\Throwable $e) {http_response_code(503);exit('<!doctype html><html lang="ja"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>海の回数券</title><p>ただいま残り回数を表示できません。<a href="/kaisuken/">海の回数券のご案内</a>からお問い合わせください。</p>');}
?>
<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>海の回数券｜三浦 海の学校</title>
<link rel="stylesheet" href="wallet.css?v=<?=filemtime(__DIR__.'/wallet.css')?>">
<script defer src="wallet.js?v=<?=filemtime(__DIR__.'/wallet.js')?>"></script>
</head>
<body data-mode="<?=$mode?>">
<?php readfile(__DIR__.'/body.html'); ?>
</body>
</html>
