<?php
declare(strict_types=1);
namespace OceanPass;
require_once __DIR__.'/passes.php';

function sendMail(Store $s,string $to,string $subject,string $body): bool {
    if ($s->c['mode']!=='live') {
        if ($s->c['mode']==='test') file_put_contents(privateDir().'/test.ndjson',json_encode([$to,$subject,$body],JSON_UNESCAPED_UNICODE)."\n",FILE_APPEND|LOCK_EX);
        return true;
    }
    $from=address($s->c['from']);
    $to=address($to);
    $encoded=mb_encode_mimeheader('三浦 海の学校','UTF-8','B',"\r\n");
    return mail($to,mb_encode_mimeheader($subject,'UTF-8','B',"\r\n"),chunk_split(base64_encode($body)),
        ['From'=>"$encoded <$from>",'MIME-Version'=>'1.0','Content-Type'=>'text/plain; charset=UTF-8','Content-Transfer-Encoding'=>'base64']);
}
function lineEnabled(Store $s): bool {
    return $s->c['mode']==='live' && !empty($s->c['lineLogin']) && !empty($s->c['lineSecret']) && !empty($s->c['lineToken']);
}
function lineRequest(string $path,?array $payload,array $headers=[],bool $json=false): array {
    $ch=curl_init('https://api.line.me/'.$path);
    $opts=[CURLOPT_TIMEOUT=>10,CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_RETURNTRANSFER=>true,
        CURLOPT_HTTPHEADER=>$headers,CURLOPT_FOLLOWLOCATION=>false];
    if ($payload!==null) $opts[CURLOPT_POSTFIELDS]=$json?json_encode($payload,JSON_THROW_ON_ERROR):http_build_query($payload);
    curl_setopt_array($ch,$opts);
    $r=curl_exec($ch);
    return [(int)curl_getinfo($ch,CURLINFO_HTTP_CODE),json_decode((string)$r,true)];
}
function pushLine(Store $s,string $uid,string $message,string $id): bool {
    $hex=substr($s->tag('push:'.$id),0,32);
    $retry=substr($hex,0,8).'-'.substr($hex,8,4).'-4'.substr($hex,13,3).'-8'.substr($hex,17,3).'-'.substr($hex,20);
    [$code]=lineRequest('v2/bot/message/push',['to'=>$uid,'messages'=>[['type'=>'text','text'=>$message]]],
        ['Authorization: Bearer '.$s->c['lineToken'],'Content-Type: application/json','X-Line-Retry-Key: '.$retry],true);
    return in_array($code,[200,409],true);
}
function deliver(Store $s,array $job): void {
    $p=balance($s,$job['pass']);
    if ($p['hold']) return;
    if (in_array($job['kind'],['use','undo'],true) &&
        $s->value("SELECT 1 FROM outbox WHERE pass=? AND kind IN ('use','undo') AND rowid>(SELECT rowid FROM outbox WHERE id=?)",[$p['id'],$job['id']])) return;
    if ($job['kind']==='expiry' && ($p['remaining']<=0||$p['expires']<day()||$job['id']!==$p['id'].':exp'.$p['expires'])) return;
    $title=match($job['kind']){
        'issue'=>'海の回数券を発行しました',
        'use'=>'ご利用後の残り回数です',
        'undo'=>'本日の利用を取り消しました',
        'expiry'=>'海の回数券の期限が近づいています',
    };
    $url=ORIGIN.MOUNT;
    $body="三浦 海の学校\n{$title}\n\n{$p['plan']}回券　残り{$p['remaining']}回\n";
    if ($p['plan']===12 && $p['remaining']>0) $body.="ビーチ3本目の無料券　残り{$p['bonus']}枚\n回数券を使う日に1日1枚。ボートは対象外です。\n";
    $body.="有効期限　{$p['expires']}\n\nスマホで残り回数・利用履歴を見る\n$url\n決済または登録時のメールアドレスでご本人確認ができます。\n\nご予約は公式LINEに「回数券で」とご希望日をお送りください。\nhttps://lin.ee/kK3d5p2";
    $line=$s->value('SELECT line_id FROM members WHERE id=?',[$p['member']]);
    $important=in_array($job['kind'],['issue','expiry'],true);
    if (lineEnabled($s)&&$line&&!$job['line_sent']) {
        if (pushLine($s,$s->open($line),$body,$job['id'])) {
            $s->run('UPDATE outbox SET line_sent=1 WHERE id=?',[$job['id']]);
            if (!$important) return;
        }
    }
    if (!$job['mail_sent']&&($important||!$job['line_sent'])) {
        if (!sendMail($s,$s->open($p['mail']),$title,$body)) throw new \RuntimeException('mail');
        $s->run('UPDATE outbox SET mail_sent=1 WHERE id=?',[$job['id']]);
    }
}
function dispatch(Store $s,int $limit=30): int {
    $alert=$s->value('SELECT r.id FROM reviews r LEFT JOIN holds h ON h.intent=r.intent WHERE r.alerted IS NULL AND h.intent IS NULL LIMIT 1');
    if ($alert && sendMail($s,$s->c['owner'],'海の回数券　入金済みの確認依頼',"発券前にご本人の確認が必要です。店舗画面にログインして確認してください。\n".ORIGIN.MOUNT.'#staff')) {
        $s->run('UPDATE reviews SET alerted=? WHERE id=?',[time(),$alert]);
    }
    $count=0;
    for($i=0;$i<$limit;$i++) {
        $job=$s->tx(function()use($s){
            $j=$s->row('SELECT * FROM outbox WHERE done IS NULL AND retry<=? AND tries<6 ORDER BY stamp,rowid LIMIT 1',[time()]);
            if ($j) $s->run('UPDATE outbox SET tries=tries+1,retry=? WHERE id=?',[time()+600,$j['id']]);
            return $j;
        });
        if (!$job) break;
        try {
            deliver($s,$job);
            $s->run('UPDATE outbox SET done=? WHERE id=?',[time(),$job['id']]);
            $count++;
        }catch(\Throwable $e) {
            $s->run('UPDATE outbox SET retry=? WHERE id=?',[time()+60*(2**$job['tries']),$job['id']]);
        }
    }
    return $count;
}
