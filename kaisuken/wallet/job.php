<?php
declare(strict_types=1);
namespace OceanPass;
if (PHP_SAPI!=='cli') {http_response_code(404);exit;}
require __DIR__.'/lib/messages.php';
require_once __DIR__.'/lib/snapshot.php';
try {
    $s=store();
    $lock=fopen(privateDir().'/worker.lock','c');
    if (!flock($lock,LOCK_EX|LOCK_NB)) exit;
    reminders($s);
    dispatch($s);
    if ($s->c['mode']==='live') snapshot($s);
    file_put_contents(privateDir().'/last-run',(string)time(),LOCK_EX);
    if ($s->value('SELECT 1 FROM outbox WHERE done IS NULL AND tries>=6')) throw new \RuntimeException('retry');
} catch (\Throwable $e) {fwrite(STDERR,"海の回数券の通知処理を確認してください。\n");exit(1);}
