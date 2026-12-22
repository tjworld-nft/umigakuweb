<?php
declare(strict_types=1);
namespace OceanPass;

// Only generated fixtures; no real session, payment or email account.
if (PHP_SAPI !== 'cli') exit(1);
require __DIR__.'/../sample.php';
require_once __DIR__.'/../../../kaisuken/wallet/lib/http.php';
$s = fixture(sys_get_temp_dir().'/roles-'.randomKey());
sample($s);
function expect(bool $ok): void {
    if (!$ok) throw new \RuntimeException('access policy');
}
startLogin($s);
$customer = $s->tag('member:demo@example.invalid');
$other = $s->tag('member:aoi@example.invalid');
$own = listPasses($s,'customer',$customer);
$second = listPasses($s,'customer',$other);
expect(count($own)===1 && count($second)===1 && $own[0]['id']!==$second[0]['id']);
foreach (['guest','customer'] as $role) {
    resetLogin($role,$role==='guest'?'':$customer);
    $before = status($s,'');
    expect($before['passes']===($role==='guest'?[]:$own) && $before['review']===[] && $before['failedJobs']===[]);
    foreach (['search','issue','approve','use','undo','retry'] as $operation) {
        $blocked=false;
        try { action($s,['action'=>$operation]); }
        catch (UserError $e) { $blocked=$e->getCode()===403; }
        expect($blocked);
    }
    expect(status($s,'')['passes']===$before['passes']);
}
$old=session_id();
$csrf=$_SESSION['csrf'];
action($s,['action'=>'logout']);
expect(session_id()!==$old && $csrf!==$_SESSION['csrf'] && status($s,'')['passes']===[]);

function resumeSession(Store $s): void {
    $id=session_id();
    session_write_close();
    session_id($id);
    startLogin($s);
}
$_SESSION['pending']=['expires'=>time()-1];
resumeSession($s);
expect(!status($s,'')['pending']);
$staff=$s->tag('staff:'.$s->c['adminHash']);
resetLogin('staff',$staff);
resumeSession($s);
expect($_SESSION['role']==='staff');
foreach (['last'=>900,'start'=>28800] as $key=>$age) {
    resetLogin('staff',$staff);
    $_SESSION[$key]=time()-$age;
    resumeSession($s);
    expect($_SESSION['role']==='guest' && status($s,'')['passes']===[]);
}
resetLogin('customer',$customer);
$_SESSION['start']=time()-604800;
resumeSession($s);
expect($_SESSION['role']==='guest' && status($s,'')['passes']===[]);
session_write_close();
echo "OK\n";
