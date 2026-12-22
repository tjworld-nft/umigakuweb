<?php
if (PHP_SAPI!=='cli-server'||($_SERVER['REMOTE_ADDR']??'')!=='127.0.0.1'||!preg_match('/^127[.]0[.]0[.]1:[0-9]+$/D',$_SERVER['HTTP_HOST']??'')) {http_response_code(403);exit;}
$path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);
if ($path==='/kaisuken/wallet/'||$path==='/kaisuken/wallet/index.php') {require __DIR__.'/../../kaisuken/wallet/index.php';exit;}
if (in_array($path,['/kaisuken/wallet/api.php','/kaisuken/wallet/stripe.php','/kaisuken/wallet/line.php','/kaisuken/wallet/wallet.css','/kaisuken/wallet/wallet.js','/image/kaisuken/four-dives-768.webp','/kaisuken/','/fun-diving/','/refresh/'],true)) return false;
if (preg_match('~^/(css|image|js|fonts)/[A-Za-z0-9/_-]+\.(svg|png|webp|jpg|jpeg|css|js|woff2)$~D',$path)) return false;
http_response_code(404);
