<?php
namespace OceanPass;
require __DIR__.'/sample.php';
require_once __DIR__.'/../../kaisuken/wallet/lib/review.php';
$s=fixture(sys_get_temp_dir().'/umi-tests-'.randomKey());
$count=0;
function ok($val,string $test): void {
    global $count;
    if (!$val) throw new \Exception('failed '.$test);
    ++$count;
}
function rejects(callable $fn,$label): void {
    try {$fn();} catch (UserError $e) {ok(true,$label);return;}
    ok(false,$label);
}
function event(int $n, string $suffix,array $changes=[],string $type='checkout.session.completed'): array {
    return ['type'=>$type,'object'=>'event','livemode'=>false,'id'=>'evt_'.$suffix,'created'=>time(),'data'=>['object'=>$changes+[
        'id'=>'cs_test_'.$suffix,'object'=>'checkout.session','payment_link'=>'plink_sample'.$n,'payment_intent'=>'pi_'.$suffix,
        'payment_status'=>'paid','status'=>'complete','mode'=>'payment','livemode'=>false,'currency'=>'jpy','amount_total'=>PRICE[$n],
        'customer_details'=>['name'=>'確認用 架空','email'=>$suffix.'@example.invalid']]]];
}
function notify(array $e,int $lag=0,bool $bad=false): void {
    global $s;
    $ts=time()-$lag;
    $body=json_encode($e);
    $signature=hash_hmac('sha256',$ts.'.'.$body,$bad?'wrong':$s->c['secret']);
    acceptStripe($s,$body,"t=$ts,v1=no,v1=$signature");
}
function getid(string $name): string {
    global $s;
    return (string)$s->value('SELECT id FROM passes WHERE receipt=?',[$s->tag('stripe:cs_test_'.$name)]);
}
function input(string $id,string $kind='bonus'): array {
    global $s;
    return ['id'=>$id,'version'=>balance($s,$id)['version'],'kind'=>$kind];
}
function stopEvent(string $name,string $type='charge.refunded'): array {
    return event(3,'stop'.$name,['object'=>'charge','payment_intent'=>'pi_'.$name],$type);
}
$e=event(12,'main');
rejects(fn()=>notify($e,0,true),'signature');rejects(fn()=>notify($e,301),'expired');rejects(fn()=>notify($e,-301),'future');
foreach(['livemode'=>true,'account'=>'unrelated','context'=>'ctx'] as $k=>$v) rejects(fn()=>notify([$k=>$v]+$e),$k);
foreach(['amount_total'=>36000,'currency'=>'usd','livemode'=>true,'status'=>'open','mode'=>'setup','id'=>'cs_live_other','payment_intent'=>null] as $k=>$v)
    rejects(fn()=>notify(event(12,'bad',[$k=>$v])),$k);
notify(event(3,'unpaid',['payment_status'=>'unpaid']));
notify(event(3,'other',['payment_link'=>'plink_other']));
notify(['created'=>time()-1800]+event(6,'old'));
ok(!$s->value('SELECT COUNT(*) FROM passes'),'no invalid pass');
notify($e);notify($e);notify(['id'=>'evt_duplicate']+$e);
notify(event(12,'duplicatePI',['payment_intent'=>'pi_main']));
ok($s->value('SELECT COUNT(*) FROM passes')===1,'one pass');
notify(event(6,'six',[],'checkout.session.async_payment_succeeded'));
notify(event(3,'three'));
ok($s->value('SELECT COUNT(*) FROM passes')===3,'plans');
$one=getid('main');$three=getid('three');$six=getid('six');
ok(balance($s,$one)['bonus']===4&&balance($s,$one)['remaining']===12,'12+4');
rejects(fn()=>redeem($s,input($three),'staff'),'no bonus 3');
rejects(fn()=>redeem($s,input($six),'staff'),'no bonus 6');
ok(dispatch($s)===3 && dispatch($s)===0,'issue once');
ok(str_contains(file_get_contents(privateDir().'/test.ndjson'),'ビーチ3本目の無料券　残り4枚'),'description');
$in=input($one);redeem($s,$in,'staff');
rejects(fn()=>redeem($s,$in,'staff'),'old version');
rejects(fn()=>redeem($s,input($one),'staff'),'same day');
ok(balance($s,$one)['remaining']===11&&balance($s,$one)['bonus']===3,'bonus decrement');
redeem($s,input($one),'staff',true);
ok(balance($s,$one)['remaining']===12&&balance($s,$one)['bonus']===4,'undo');
rejects(fn()=>redeem($s,input($one),'staff',true),'no undo');
foreach(['beach','miyagawa','jogashima','refresh'] as $kind) {
    redeem($s,input($one,$kind),'staff');
    ok(balance($s,$one)['remaining']===11 && balance($s,$one)['bonus']===4,$kind);
    redeem($s,input($one),'staff',true);
}
for($i=1;$i<=12;$i++){
    if ($i===5) rejects(fn()=>redeem($s,input($one),'staff'),'bonus empty');
    redeem($s,input($one,$i<=4?'bonus':'beach'),'staff');
    ok(balance($s,$one)['remaining']===12-$i&&balance($s,$one)['bonus']===max(4-$i,0),'running balance');
    $s->run('UPDATE uses SET day=? WHERE void IS NULL AND day=?',[date('Y-m-d',strtotime('-'.(13-$i).' days')),day()]);
}
rejects(fn()=>redeem($s,input($one,'beach'),'staff'),'empty');
rejects(fn()=>redeem($s,input($one),'staff',true),'past day');
notify(stopEvent('three'));rejects(fn()=>redeem($s,input($three,'beach'),'staff'),'refund');
notify(stopEvent('later','charge.dispute.created'));notify(event(6,'later'));
ok(balance($s,getid('later'))['hold']===1,'hold first');
$in=['receipt'=>'R001','plan'=>6,'name'=>'確認用 架空','email'=>'six@example.invalid','payment'=>'bank'];
$s->run('UPDATE passes SET expires=? WHERE id=?',[day(),$six]);
reminders($s);reminders($s);
ok($s->value("SELECT COUNT(*) FROM outbox WHERE kind='expiry'")===1,'one reminder');
$new=manual($s,$in,'staff');
ok(balance($s,$six)['expires']===anniversary(day()),'extended');
rejects(fn()=>manual($s,$in,'staff'),'receipt');
rejects(fn()=>manual($s,['name'=>'別の人','receipt'=>'R002']+$in,'staff'),'mismatch');
redeem($s,input($six,'beach'),'staff');
rejects(fn()=>redeem($s,input($new,'beach'),'staff'),'all passes once per day');
$views=listPasses($s,'customer',$s->tag('member:six@example.invalid'));
ok(count($views)===2&&!isset($views[0]['email'])&&!$views[0]['canUse'],'privacy');
ok(!listPasses($s,'guest',''),'guest');
ok(!str_contains(file_get_contents(privateDir().'/passes.sqlite'),'@example.invalid'),'encrypted');
$s->run('UPDATE passes SET expires=? WHERE id=?',[date('Y-m-d',strtotime('-1 day')),$new]);
redeem($s,input($six),'staff',true);
rejects(fn()=>redeem($s,input($new,'beach'),'staff'),'expired');
ok(anniversary('2024-02-29')==='2025-02-28','leap');
$s->run('UPDATE outbox SET retry=0 WHERE done IS NULL');
dispatch($s);
ok(!str_contains(file_get_contents(privateDir().'/test.ndjson'),'期限が近づいています'),'cancel stale reminder');
ok(remindOn('2027-04-30')==='2027-02-28'&&remindOn('2028-04-30')==='2028-02-29','calendar');
notify(event(12,'mismatch',['customer_details'=>['email'=>'six@example.invalid','name'=>'ABC DEF']]));
notify(event(12,'missing',['customer_details'=>[]]));
$pending=reviews($s);
ok(count($pending)===2&&!getid('mismatch')&&!getid('missing'),'paid but pending');
$approved=['id'=>$pending[0]['id'],'email'=>'six@example.invalid','name'=>'確認用 架空'];
approve($s,$approved);
rejects(fn()=>approve($s,$approved),'approved once');
ok(count(reviews($s))===1 && getid('mismatch'),'review and issue');
notify(stopEvent('missing'));
ok(count(reviews($s))===0,'block review of refunded');
echo "OK $count checks\n";
$sim = new Store(['mode'=>'live']+$s->c,':memory:',true);
$simId=manual($sim,['name'=>'三浦 なぎさ','email'=>'fake@example.invalid','payment'=>'bank','plan'=>12,'receipt'=>'T-A','bought'=>date('Y-m-d',strtotime('-2 days'))],'staff');
ok(listPasses($sim,'staff','')===[],'production hidden before search');
$found=listPasses($sim,'staff','','三浦');
ok(count($found)===1&&$found[0]['email']==='f***@example.invalid'&&$found[0]['id']===$simId,'production mask');
ok(count(listPasses($sim,'staff','','fake@example.invalid'))===1&&count(listPasses($sim,'staff','','example.invalid'))===0,'mail exact only');
ok(balance($sim,$simId)['expires']===anniversary(date('Y-m-d',strtotime('-2 days'))),'bank received date');
rejects(fn()=>manual($sim,['bought'=>'2100-02-30']+$in,'staff'),'impossible date');
if (function_exists('pcntl_fork')) {
    $id=manual($s,['name'=>'競合 テスト','email'=>'race@example.invalid','plan'=>12,'receipt'=>'race1','payment'=>'bank'],'staff');
    $same=input($id);
    $children=[];
    for($i=0;$i<8;$i++){
        $pid=pcntl_fork();
        if ($pid<0) throw new \RuntimeException('fork');
        if ($pid===0) {
            try {redeem(store(),$same,'staff');exit(0);}
            catch(UserError $e){exit($e->getCode()===409?2:3);}
        }
        $children[]=$pid;
    }
    $codes=[];
    foreach($children as $pid) {
        pcntl_waitpid($pid,$status);
        if (!pcntl_wifexited($status)) throw new \RuntimeException('interrupted');
        $codes[]=pcntl_wexitstatus($status);
    }
    sort($codes);
    ok($codes===[0,2,2,2,2,2,2,2],'race once');
    ok(balance($s,$id)['remaining']===11&&balance($s,$id)['bonus']===3,'race counts');
}
echo "Total: $count checks passed\n";
