<?php
declare(strict_types=1);
namespace OceanPass;
require __DIR__.'/lib/http.php';
secure();
try {
    $s=store();
    if (!lineEnabled($s)) { http_response_code(404); exit; }
    startLogin($s);
    check($_SESSION['role']==='customer'&&$_SERVER['REQUEST_METHOD']==='GET','',403);
    $client=(string)$s->c['lineLogin'];
    $redirect=ORIGIN.MOUNT.'line.php';
    $member=$_SESSION['id'];
    if (!$_GET) {
        check(($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')==='same-origin','',403);
        $pkce=bin2hex(random_bytes(32));
        $_SESSION['oauth']=$flow=['state'=>randomKey(),'nonce'=>randomKey(),'verifier'=>$pkce,'expire'=>time()+300];
        $args=['response_type'=>'code','client_id'=>$client,'redirect_uri'=>$redirect,'state'=>$flow['state'],
            'scope'=>'openid profile','nonce'=>$flow['nonce'],'bot_prompt'=>'normal',
            'code_challenge'=>rtrim(strtr(base64_encode(hash('sha256',$pkce,true)),'+/','-_'),'='),'code_challenge_method'=>'S256'];
        header('Location: https://access.line.me/oauth2/v2.1/authorize?'.http_build_query($args,'','&',PHP_QUERY_RFC3986),true,303);
        exit;
    }
    $flow=$_SESSION['oauth']??null;
    check($flow && $flow['expire']>=time() && hash_equals($flow['state'],$_GET['state']??''),'',403);
    unset($_SESSION['oauth']);
    [$status,$token]=lineRequest('oauth2/v2.1/token',['grant_type'=>'authorization_code','code'=>clean($_GET['code']??'',2048),
        'client_id'=>$client,'client_secret'=>$s->c['lineSecret'],'code_verifier'=>$flow['verifier'],'redirect_uri'=>$redirect]);
    check($status===200&&isset($token['id_token'],$token['access_token']));
    [$status,$verified]=lineRequest('oauth2/v2.1/verify',['id_token'=>$token['id_token'],'client_id'=>$client,'nonce'=>$flow['nonce']]);
    $uid=$verified['sub']??'';
    check($status===200&&($verified['iss']??'')==='https://access.line.me'&&($verified['aud']??'')===$client&&
        ($verified['exp']??0)>time()&&hash_equals($flow['nonce'],$verified['nonce']??'')&&preg_match('/^U[0-9a-f]{32}$/D',$uid));
    [$status,$friend]=lineRequest('friendship/v1/status',null,['Authorization: Bearer '.$token['access_token']]);
    check($status===200&&($friend['friendFlag']??false)===true);
    [$status,$profile]=lineRequest('v2/bot/profile/'.$uid,null,['Authorization: Bearer '.$s->c['lineToken']]);
    check($status===200&&($profile['userId']??'')===$uid);
    $s->tx(function()use($s,$member,$uid){
        check($s->run('UPDATE members SET line_id=?,line_hash=? WHERE id=? AND line_id IS NULL',[$s->seal($uid),$s->tag('line:'.$uid),$member])->rowCount()===1);
        $s->log($member,'link');
    });
    $_SESSION['flash']='公式LINEで利用後と期限前のお知らせを受け取れます。';
} catch (\Throwable $e) {
    if (session_status()===PHP_SESSION_ACTIVE) $_SESSION['flash']='LINEと連携できませんでした。公式LINEを友だち追加してからもう一度お試しください。';
}
header('Location: '.MOUNT,true,303);
