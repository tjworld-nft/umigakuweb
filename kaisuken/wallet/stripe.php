<?php
declare(strict_types=1);
namespace OceanPass;
ini_set('display_errors','0');
header('Cache-Control: private, no-store');
if ($_SERVER['REQUEST_METHOD']!=='POST'){http_response_code(405);exit;}
require __DIR__.'/lib/stripe.php';
try {
    $s=store();
    if ($s->c['mode']==='demo') {http_response_code(404);exit;}
    acceptStripe($s,file_get_contents('php://input',false,null,0,524289),$_SERVER['HTTP_STRIPE_SIGNATURE']??'');
    http_response_code(204);
} catch (UserError $e) {http_response_code($e->getCode()===400?400:422);}
catch (\Throwable $e) {http_response_code(503);}
