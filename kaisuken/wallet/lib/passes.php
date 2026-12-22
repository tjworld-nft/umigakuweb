<?php
declare(strict_types=1);
namespace OceanPass;
require_once __DIR__.'/base.php';

function enqueue(Store $s,string $id,string $event,string $kind,int $lag=0): void {
    $s->run('INSERT OR IGNORE INTO outbox(id,pass,kind,stamp,retry) VALUES(?,?,?,?,?)',
        [$id.':'.$event,$id,$kind,time(),time()+$lag]);
}
function remainingSQL(): string {
    return "SELECT p.*,m.person,m.mail,
     p.plan-(SELECT COUNT(*) FROM uses u WHERE u.pass=p.id AND u.void IS NULL) remaining,
     (CASE p.plan WHEN 12 THEN 4 ELSE 0 END)-(SELECT COUNT(*) FROM uses u WHERE u.pass=p.id AND u.kind='bonus' AND u.void IS NULL) bonus,
     (SELECT u.pass FROM uses u WHERE u.member=p.member AND u.day=? AND u.void IS NULL) used_today
     FROM passes p JOIN members m ON p.member=m.id ";
}
function balance(Store $s,string $id): array {
    $pass=$s->row(remainingSQL().'WHERE p.id=?',[day(),$id]);
    check($pass!==null,'回数券が見つかりません。',404);
    return $pass;
}
function makeView(Store $s,array $p,bool $staff): array {
    $state=match(true) {
        (bool)$p['hold']=>'利用保留',
        $p['remaining']<=0=>'使い切り',
        $p['expires']<day()=>'期限切れ',
        $p['bought']>day()=>'利用開始前',
        default=>'利用可能',
    };
    $recent=$s->run('SELECT day,kind,void FROM uses WHERE pass=? ORDER BY id DESC LIMIT 25',[$p['id']])->fetchAll();
    $history=[];
    foreach ($recent as $u) $history[]=['day'=>$u['day'],'description'=>($u['void']?'取消済み・':'').TYPES[$u['kind']]];
    $item=array_intersect_key($p,array_flip(['id','plan','remaining','bonus','expires','bought','version']));
    if ($p['used_today'] && $state==='利用可能') $state='本日使用済み';
    $item['name']=$s->open($p['person']);
    if ($staff) $item['email']=$s->open($p['mail']);
    return $item+['status'=>$state,'canUse'=>$staff&&$state==='利用可能'&&!$p['used_today'],
        'canUndo'=>$staff&&$p['used_today']===$p['id']&&!$p['hold'],'history'=>$history];
}
function listPasses(Store $s, string $role,string $member,string $search=''): array {
    if (!in_array($role,['customer','staff'],true)) return [];
    $staff=$role==='staff';
    $private=$staff && $s->c['mode']==='live';
    if ($private&&$search==='') return [];
    $query=remainingSQL().($staff?'':' WHERE p.member=? ').' ORDER BY p.bought DESC, p.rowid DESC';
    $out=[];
    $plain=fn($text)=>mb_strtolower(preg_replace('/[\s　]+/u','',mb_convert_kana($text,'asKV','UTF-8')));
    $needle=$plain($search);
    if ($private && !$needle) return [];
    foreach ($s->run($query,$staff?[day()]:[day(),$member]) as $row) {
        if ($private && !str_contains($plain($s->open($row['person'])),$needle) &&
            !str_contains($plain($row['id']),$needle) && !hash_equals($s->open($row['mail']),$needle)) continue;
        $v=makeView($s,$row,$staff);
        if ($private) {
            $v['email']=substr($v['email'],0,1).'***@'.explode('@',$v['email'])[1];
        }
        $out[]=$v;
        if ($private && count($out)>=15) break;
    }
    return $out;
}
// Caller holds a write transaction. A purchase and its initial notification commit together.
function issue(Store $s,string $email,string $name,int $plan,string $source,string $receipt,string $bought,?string $intent,string $actor): string {
    $email=address($email);
    $name=clean($name);
    check(isset(PRICE[$plan])&&in_array($source,['stripe','cash','bank'],true));
    $member=$s->tag('member:'.$email);
    $reference=$s->tag($source.':'.$receipt);
    check(!$s->value('SELECT 1 FROM passes WHERE receipt=? OR intent=?',[$reference,$intent]),'この入金は登録済みです。',409);
    $s->run('INSERT OR IGNORE INTO members(id,mail,person) VALUES(?,?,?)',[$member,$s->seal($email),$s->seal($name)]);
    $prior=$s->open($s->value('SELECT person FROM members WHERE id=?',[$member]));
    $key=fn($v)=>mb_strtolower(preg_replace('/[\s　]+/u','',$v));
    check($key($prior)===$key($name),'同じメールに別の氏名が登録されています。ご本人を確認してください。',409);
    $id='U-'.strtoupper(bin2hex(random_bytes(6)));
    $hold=$intent&&$s->value('SELECT 1 FROM holds WHERE intent=?',[$intent]);
    $until=anniversary($bought);
    $s->run('INSERT INTO passes(id,member,plan,source,receipt,intent,bought,expires,hold) VALUES(?,?,?,?,?,?,?,?,?)',
        [$id,$member,$plan,$source,$reference,$intent,$bought,$until,(int)$hold]);
    if (!$hold) {
        // 延長対象は、購入日の時点で使える残数がある本人の券だけ。
        $s->run("UPDATE passes SET expires=?,version=version+1 WHERE member=? AND id<>? AND expires>=? AND expires<? AND hold=0 AND
          plan>(SELECT COUNT(*) FROM uses WHERE pass=passes.id AND void IS NULL)",[$until,$member,$id,$bought,$until]);
        enqueue($s,$id,'new','issue');
    }
    $s->log($actor,$hold?'held':'issue',$id,$reference);
    return $id;
}
function manual(Store $s,array $in,string $staff): string {
    $receipt=clean($in['receipt']??null,64);
    $method=$in['payment']??null;
    check(in_array($method,['cash','bank'],true)&&is_int($in['plan']??null));
    $date=clean($in['bought']??day(),10);
    check(preg_match('/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/D',$date)===1 && $date>=date('Y-m-d',strtotime('-1 year')) &&
        $date<=day() && date('Y-m-d',strtotime($date))===$date,'入金日をご確認ください。');
    return $s->tx(fn()=>issue($s,address($in['email']??null),clean($in['name']??null),$in['plan'],$method,$receipt,$date,null,$staff));
}
function redeem(Store $s,array $in,string $staff,bool $undo=false): void {
    $id=clean($in['id']??null,32);
    $s->tx(function()use($s,$in,$id,$staff,$undo){
        $p=balance($s,$id);
        check(($in['version']??null)===$p['version'],'残数が更新されています。再読み込みしてください。',409);
        check(!$p['hold'],'利用保留中です。',409);
        if ($undo) {
            check($p['used_today']===$id,'本日の利用記録がありません。',409);
            $s->run('UPDATE uses SET void=? WHERE pass=? AND day=? AND void IS NULL',[time(),$id,day()]);
            $action='undo';
        } else {
            $kind=$in['kind']??null;
            check(is_string($kind)&&isset(TYPES[$kind]));
            check(!$p['used_today'],'本日分は記録済みです。1日に使えるのは1枚です。',409);
            check($p['remaining']>0 && $p['expires']>=day() && $p['bought']<=day(),'残り回数または期限をご確認ください。',409);
            check($kind!=='bonus'||$p['bonus']>0,'ビーチ3本目の無料券は残っていません。',409);
            $s->run('INSERT INTO uses(pass,member,day,kind,at) VALUES(?,?,?,?,?)',[$id,$p['member'],day(),$kind,time()]);
            $action='use';
        }
        $s->run('UPDATE passes SET version=version+1 WHERE id=?',[$id]);
        $s->log($staff,$action,$id,$undo?'undo':$kind);
        $s->run("UPDATE outbox SET done=? WHERE pass=? AND kind IN ('use','undo') AND done IS NULL AND tries=0",[time(),$id]);
        enqueue($s,$id,'v'.($p['version']+1),$action,30);
    });
}
function remindOn(string $date): string {
    $month=(new \DateTimeImmutable($date))->modify('first day of this month')->modify('-2 months');
    return $month->format('Y-m-').sprintf('%02d',min((int)substr($date,8),(int)$month->format('t')));
}
function reminders(Store $s): void {
    $s->tx(function()use($s){
        $limit=date('Y-m-d',strtotime('+62 days'));
        $rows=$s->run(remainingSQL().'WHERE p.expires BETWEEN ? AND ? AND p.hold=0',[day(),day(),$limit])->fetchAll();
        foreach($rows as $p) if ($p['remaining']>0&&remindOn($p['expires'])<=day()) enqueue($s,$p['id'],'exp'.$p['expires'],'expiry');
        $s->run('DELETE FROM limits WHERE until<?',[time()]);
    });
}
