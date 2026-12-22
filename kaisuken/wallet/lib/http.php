<?php
declare(strict_types=1);
namespace OceanPass;
require_once __DIR__.'/messages.php';
require_once __DIR__.'/review.php';

function secure(): void {
    ini_set('display_errors','0');
    header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'");
    header('Referrer-Policy: no-referrer');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('X-Robots-Tag: noindex, nofollow, noarchive');
    header('Cache-Control: no-store, private, max-age=0');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
}
function resetLogin(string $role='guest',string $id=''): void {
    if (!session_regenerate_id(true)) throw new \RuntimeException('session');
    $_SESSION=['role'=>$role,'id'=>$id,'csrf'=>randomKey(),'start'=>time(),'last'=>time()];
}
function startLogin(Store $s): void {
    $live=$s->c['mode']==='live';
    $dir=privateDir().'/sessions';
    if (!is_dir($dir)||is_link($dir)) throw new \RuntimeException('sessions');
    ini_set('session.use_strict_mode','1');
    ini_set('session.use_only_cookies','1');
    ini_set('session.use_trans_sid','0');
    ini_set('session.gc_maxlifetime','604800');
    session_name($live?'__Host-umiWallet':'umiLocal'.$s->c['mode']);
    session_save_path($dir);
    session_cache_limiter('');
    session_set_cookie_params(['lifetime'=>604800,'path'=>'/','secure'=>$live,'httponly'=>true,'samesite'=>'Lax']);
    if (!session_start()) throw new \RuntimeException('session');
    if (!isset($_SESSION['csrf'])||time()-$_SESSION['start']>=604800||
        ($_SESSION['role']==='staff'&&(time()-$_SESSION['last']>=900||time()-$_SESSION['start']>=28800||
         !hash_equals($_SESSION['id'],$s->tag('staff:'.$s->c['adminHash']))))) resetLogin();
    if ($s->c['mode']==='live' && $_SERVER['REQUEST_METHOD']==='GET') unset($_SESSION['search']);
    if (isset($_SESSION['pending'])&&time()>=$_SESSION['pending']['expires']) unset($_SESSION['pending']);
    $_SESSION['last']=time();
}
function requestLogin(Store $s,array $in): void {
    check($_SESSION['role']==='guest'&&$s->c['mode']!=='demo','ログイン状態をご確認ください。',403);
    $ip=$_SERVER['REMOTE_ADDR']??'';
    $s->throttle('request',$ip,24,900);
    $email=address($in['email']??null);
    $staff=($in['staff']??false)===true;
    $s->throttle('mail'.(int)$staff,$email,4,900);
    $member=$s->tag('member:'.$email);
    if ($staff) {
        $password=$in['password']??'';
        check(is_string($password)&&strlen($password)<=256);
        $match=password_verify($password,$s->c['adminHash'])&&hash_equals($s->c['owner'],$email);
    } else {
        $match=(bool)$s->value('SELECT 1 FROM members WHERE id=?',[$member]);
    }
    $code=sprintf('%06d',random_int(0,999999));
    $nonce=randomKey();
    resetLogin();
    $_SESSION['pending']=['key'=>$nonce,'id'=>$staff?$s->tag('staff:'.$s->c['adminHash']):$member,
        'role'=>$staff?'staff':'customer','expires'=>time()+300,'tries'=>0,
        'proof'=>$match?$s->tag($nonce.':'.$code):$s->tag(randomKey())];
    if ($match) {
        $label=$staff?'店舗ログイン':'回数券をひらく';
        $sent=sendMail($s,$email,"三浦 海の学校　{$label}確認コード",
            "確認コード　{$code}\n有効時間は5分です。\n\nこのコードを入力できるのは三浦 海の学校の回数券画面だけです。スタッフもコードをお聞きしません。心当たりがなければ、入力せずに破棄してください。");
        if (!$sent) $s->log('system','otp-mail-error');
    }
}
function verifyLogin(Store $s,array $in): void {
    $s->throttle('verify',$_SERVER['REMOTE_ADDR']??'',40,900);
    $p=$_SESSION['pending']??null;
    check($p!==null&&$_SESSION['role']==='guest','新しい確認コードをお取りください。',401);
    $code=$in['code']??null;
    if (++$_SESSION['pending']['tries']>=5) unset($_SESSION['pending']);
    $match=is_string($code)&&preg_match('/^[0-9]{6}$/D',$code)&&hash_equals($p['proof'],$s->tag($p['key'].':'.$code));
    check((bool)$match,'コードが違うか、有効期限が切れています。',isset($_SESSION['pending'])?422:401);
    if ($p['role']==='staff') {
        check(hash_equals($p['id'],$s->tag('staff:'.$s->c['adminHash'])),'再ログインしてください。',401);
        $s->log('staff','login');
    }
    resetLogin($p['role'],$p['id']);
}
function action(Store $s,array $in): string {
    $role=$_SESSION['role'];
    $id=$_SESSION['id'];
    $what=$in['action']??'';
    if ($what==='logout') {resetLogin();return 'ログアウトしました。';}
    if ($what==='demo'&&$s->c['mode']==='demo'&&isLocal()&&$role==='guest') {
        $staff=($in['staff']??false)===true;
        resetLogin($staff?'staff':'customer',$staff?$s->tag('staff:'.$s->c['adminHash']):$s->tag('member:demo@example.invalid'));
        return '';
    }
    if ($what==='request') {requestLogin($s,$in);return '';}
    if ($what==='verify') {verifyLogin($s,$in);return '';}
    if ($what==='unlink'&&$role==='customer') {
        unset($_SESSION['oauth']);
        $s->run('UPDATE members SET line_id=NULL,line_hash=NULL WHERE id=?',[$id]);
        $s->log($id,'unlink');
        return 'LINE通知を解除しました。';
    }
    check($role==='staff','店舗のログインが必要です。',403);
    if ($what==='search') {
        $search=$in['text']??'';
        check(is_string($search)&&strlen($search)<=254);
        $_SESSION['search']=$s->seal($search);
        return '';
    }
    if ($what==='approve') {approve($s,$in);return '本人確認済みの回数券を発行しました。';}
    if ($what==='retry') {retryJob($s,$in);return 'お知らせを再送待ちにしました。';}
    if ($what==='issue') {
        $number=manual($s,$in,'staff');
        return '回数券を発行しました。券番号 '.$number;
    }
    check(in_array($what,['use','undo'],true));
    redeem($s,$in,'staff',$what==='undo');
    return $what==='undo'?'本日の利用を取り消しました。':'本日の利用を記録しました。';
}
function status(Store $s,string $msg): array {
    $role=$_SESSION['role'];
    $id=$_SESSION['id'];
    $errors=$role==='staff'?(int)$s->value('SELECT COUNT(*) FROM outbox WHERE done IS NULL AND tries>=6'):0;
    $linked=$role==='customer'&&lineEnabled($s)&&(bool)$s->value('SELECT line_id FROM members WHERE id=?',[$id]);
    return ['role'=>$role,'csrf'=>$_SESSION['csrf'],'today'=>day(),'pending'=>isset($_SESSION['pending']),
        'review'=>$role==='staff'?reviews($s):[],'failedJobs'=>$role==='staff'?failedJobs($s):[],
        'searchRequired'=>$role==='staff'&&$s->c['mode']==='live',
        'passes'=>listPasses($s,$role,$id,isset($_SESSION['search'])?$s->open($_SESSION['search']):''),'lineAvailable'=>$role==='customer'&&lineEnabled($s),
        'lineLinked'=>$linked,'deliveryErrors'=>$errors,'message'=>$msg];
}
