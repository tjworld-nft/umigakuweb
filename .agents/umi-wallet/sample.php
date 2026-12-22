<?php
namespace OceanPass;
if (PHP_SAPI!=='cli') exit;
require __DIR__.'/../../kaisuken/wallet/lib/stripe.php';
require_once __DIR__.'/../../kaisuken/wallet/lib/messages.php';
function fixture(string $dir,string $mode='test'): Store {
    date_default_timezone_set('Asia/Tokyo');
    umask(0077);
    if (!in_array($mode,['test','demo'],true)||is_dir($dir)||!mkdir($dir,0700)||!mkdir("$dir/sessions",0700)) throw new \Exception('new test folder only');
    putenv('UMI_PASS_DIR='.$dir);
    $c=['mode'=>$mode,'adminHash'=>password_hash('only-demo-not-a-password',PASSWORD_DEFAULT),
        'owner'=>'owner@example.invalid','secret'=>'whsec_'.randomKey(),'key'=>base64_encode(random_bytes(32)),
        'links'=>[3=>'plink_sample3',6=>'plink_sample6',12=>'plink_sample12'],'activeFrom'=>time()-600];
    file_put_contents("$dir/settings.json",json_encode($c));
    return new Store($c,"$dir/passes.sqlite",true);
}
function sample(Store $s): void {
    $s->tx(function()use($s){
        foreach ([['demo','三浦 なぎさ',12],['aoi','城ヶ島 あおい',6],['kai','三崎 海人',3]] as [$key,$name,$plan]) {
            $id=issue($s,"$key@example.invalid",$name,$plan,'cash',$key,date('Y-m-d',strtotime('-30 days')),null,'staff');
            if ($plan===12) {
                foreach ([22=>'beach',14=>'bonus',7=>'beach'] as $days=>$kind)
                    $s->run('INSERT INTO uses(pass,member,day,kind,at) VALUES(?,?,?,?,?)',
                        [$id,$s->tag('member:demo@example.invalid'),date('Y-m-d',strtotime("-$days days")),$kind,strtotime("-$days days")]);
            }
        }
    });
}
if (realpath($argv[0])===__FILE__) sample(fixture($argv[1],$argv[2]));
