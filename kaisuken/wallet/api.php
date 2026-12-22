<?php
declare(strict_types=1);
namespace OceanPass;
require __DIR__.'/lib/http.php';
secure();
header('Content-Type: application/json; charset=utf-8');
try {
    $method=$_SERVER['REQUEST_METHOD'];
    check(in_array($method,['GET','POST'],true),'操作できません。',405);
    check(in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'none',['none','same-origin'],true),'公式サイトから開いてください。',403);
    $s=store();
    startLogin($s);
    $msg=$_SESSION['flash']??'';
    unset($_SESSION['flash']);
    if ($method==='POST') {
        $origin=isLocal()?'http://'.$_SERVER['HTTP_HOST']:ORIGIN;
        check(($_SERVER['HTTP_ORIGIN']??'')===$origin&&hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''),'画面を更新してください。',403);
        check(strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))==='application/json','入力形式をご確認ください。',415);
        $raw=file_get_contents('php://input',false,null,0,8193);
        check(strlen($raw)<=8192);
        $data=json_decode($raw,true,8);
        check(is_array($data));
        $msg=action($s,$data);
    }
    $response=status($s,$msg);
    session_write_close();
    echo json_encode($response,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
} catch (UserError $e) {
    http_response_code($e->getCode());
    echo json_encode(['error'=>$e->getMessage()]);
} catch (\Throwable $e) {
    http_response_code(503);
    echo json_encode(['error'=>'回数券を開けません。少し待ってから画面を更新してください。']);
}
