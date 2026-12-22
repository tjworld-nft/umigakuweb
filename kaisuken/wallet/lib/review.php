<?php
declare(strict_types=1);
namespace OceanPass;
require_once __DIR__.'/passes.php';

// A captured payment with no reliable identity stays outside the customer's balance.
function keepReview(Store $s,string $intent,string $receipt,int $plan,string $date,array $details): void {
    $tag=$s->tag('stripe:'.$receipt);
    $mail=mb_substr((string)($details['email']??''),0,254);
    $name=mb_substr((string)($details['name']??''),0,100);
    $s->run('INSERT OR IGNORE INTO reviews(id,intent,receipt,session,plan,bought,mail,person) VALUES(?,?,?,?,?,?,?,?)',
        [randomKey(),$intent,$tag,$s->seal($receipt),$plan,$date,$s->seal($mail),$s->seal($name)]);
    $s->log('stripe','review',null,$tag);
}
function reviews(Store $s): array {
    $out=[];
    foreach ($s->run('SELECT r.* FROM reviews r LEFT JOIN holds h ON r.intent=h.intent WHERE h.intent IS NULL ORDER BY bought') as $r) {
        $out[]=['id'=>$r['id'],'plan'=>$r['plan'],'bought'=>$r['bought'],'name'=>$s->open($r['person']),
            'email'=>$s->open($r['mail']),'reference'=>substr($s->open($r['session']),-10)];
    }
    return $out;
}
function approve(Store $s,array $in): void {
    $id=clean($in['id']??null,48);
    $email=address($in['email']??null);
    $name=clean($in['name']??null);
    $s->tx(function()use($s,$id,$email,$name){
        $r=$s->row('SELECT * FROM reviews WHERE id=?',[$id]);
        check($r!==null&&!$s->value('SELECT 1 FROM holds WHERE intent=?',[$r['intent']]),'処理済みまたは保留中です。',409);
        issue($s,$email,$name,$r['plan'],'stripe',$s->open($r['session']),$r['bought'],$r['intent'],'staff');
        $s->run('DELETE FROM reviews WHERE id=?',[$id]);
        $s->log('staff','verified',null,$r['receipt']);
    });
}
function failedJobs(Store $s): array {
    return $s->run('SELECT id,pass,kind FROM outbox WHERE done IS NULL AND tries>=6 AND retry<=? ORDER BY stamp',[time()])->fetchAll();
}
function retryJob(Store $s,array $in): void {
    $id=clean($in['id']??null,90);
    $s->tx(function()use($s,$id){
        check($s->run('UPDATE outbox SET tries=0,retry=? WHERE id=? AND done IS NULL AND tries>=6 AND retry<=?',[time(),$id,time()])->rowCount()===1,'処理済みです。',409);
        $s->log('staff','retry',null,$id);
    });
}
