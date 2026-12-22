<?php
declare(strict_types=1);
namespace OceanPass;
require_once __DIR__.'/review.php';

function stripeSignature(string $body,string $header,string $secret): bool {
    if ($secret===''||strlen($header)>4096) return false;
    $v1=[];$time='';
    foreach(explode(',',$header) as $pair){
        [$type,$value]=array_pad(explode('=',trim($pair),2),2,'');
        if ($type==='t') $time=$value;
        if ($type==='v1') $v1[]=$value;
    }
    if (!ctype_digit($time)||abs(time()-(int)$time)>300) return false;
    $expected=hash_hmac('sha256',$time.'.'.$body,$secret);
    foreach ($v1 as $signature) if (hash_equals($expected,$signature)) return true;
    return false;
}
function acceptStripe(Store $s,string $body,string $header): void {
    check(strlen($body)<=524288 && stripeSignature($body,$header,$s->c['secret']??''),'signature',400);
    $e=json_decode($body,true,48);
    $live=$s->c['mode']==='live';
    check(is_array($e)&&($e['livemode']??null)===$live&&empty($e['account'])&&empty($e['context'])&&
        preg_match('/^evt_[A-Za-z0-9]+$/D',$e['id']??'')&&($e['object']??'')==='event','event',400);
    $t=$e['type']??'';
    $obj=$e['data']['object']??[];
    $stop=in_array($t,['charge.refunded','charge.dispute.created'],true);
    if (!$stop && !in_array($t,['checkout.session.completed','checkout.session.async_payment_succeeded'],true)) return;
    $pi=$obj['payment_intent']??'';
    if (!$stop) {
        $n=array_search($obj['payment_link']??null,$s->c['links'],true);
        if ($n===false||($obj['payment_status']??'')!=='paid') return;
        check(isset(PRICE[$n]) && ($obj['object']??'')==='checkout.session' && ($obj['livemode']??null)===$live &&
            ($obj['mode']??'')==='payment' && ($obj['status']??'')==='complete' &&
            ($obj['currency']??'')==='jpy' && ($obj['amount_total']??0)===PRICE[$n] &&
            str_starts_with($obj['id']??'',$live?'cs_live_':'cs_test_') &&
            is_int($e['created']??null) && $e['created']>0 && $e['created']<=time()+300,'invalid checkout',422);
        if ($e['created']<($s->c['activeFrom']??0)) return;
    } else {
        if (!$pi) return;
        $n=0;
    }
    check(is_string($pi)&&preg_match('/^pi_[A-Za-z0-9]+$/D',$pi)===1,'intent',400);
    $intent=$s->tag('pi:'.$pi);
    $event=$s->tag('event:'.$e['id']);
    $s->tx(function()use($s,$obj,$t,$n,$e,$intent,$event,$stop){
        if (!$s->run('INSERT OR IGNORE INTO events VALUES(?,?)',[$event,time()])->rowCount()) return;
        if ($stop) {
            $s->run('INSERT OR IGNORE INTO holds VALUES(?,?,?)',[$intent,$t,time()]);
            $id=$s->value('SELECT id FROM passes WHERE intent=?',[$intent]);
            if ($id) {
                $s->run('UPDATE passes SET hold=1,version=version+1 WHERE id=?',[$id]);
                $s->log('stripe','hold',$id,$event);
            }
            return;
        }
        if ($s->value('SELECT 1 FROM passes WHERE intent=? OR receipt=?',[$intent,$s->tag('stripe:'.$obj['id'])])) return;
        if ($s->value('SELECT 1 FROM reviews WHERE intent=? OR receipt=?',[$intent,$s->tag('stripe:'.$obj['id'])])) return;
        $bought=date('Y-m-d',$e['created']);
        $details=$obj['customer_details']??[];
        try {
            $email=address($details['email']??null);
            $name=clean($details['name']??null);
            issue($s,$email,$name,(int)$n,'stripe',$obj['id'],$bought,$intent,'stripe');
        } catch (UserError $e) {
            keepReview($s,$intent,$obj['id'],(int)$n,$bought,$details);
        }
    });
}
