<?php
namespace OceanPass;
if (PHP_SAPI!=='cli') exit;
require __DIR__.'/sample.php';
require_once __DIR__.'/../../kaisuken/wallet/lib/snapshot.php';
$dir=sys_get_temp_dir().'/umi-backup-'.randomKey();
$s=fixture($dir);
sample($s);
$keypair=sodium_crypto_box_keypair();
file_put_contents($dir.'/recovery.pub',base64_encode(sodium_crypto_box_publickey($keypair)));
// A successful backup while a second connection is writing must contain committed rows only.
$writer=new Store($s->c,$dir.'/passes.sqlite');
$writer->db->exec('BEGIN IMMEDIATE');
$writer->run('UPDATE passes SET hold=1');
try { snapshot($s); } finally { $writer->db->exec('ROLLBACK'); }
if (glob($dir.'/snapshots/*.tmp*')) throw new \Exception('temporary copy');
$path=$dir.'/snapshots/'.day().'.sealed';
$sealed=file_get_contents($path);
snapshot($s);
if ($sealed!==file_get_contents($path)||str_contains($sealed,'SQLite format')||str_contains($sealed,'@example.invalid')) throw new \Exception('package');
if (sodium_crypto_box_seal_open($sealed,sodium_crypto_box_keypair())!==false) throw new \Exception('recipient');
$data=sodium_crypto_box_seal_open($sealed,$keypair);
if (!str_starts_with($data,"UMI-1\n")) throw new \Exception('format');
$c=['mode'=>'test','key'=>base64_encode(substr($data,6,32))];
file_put_contents($dir.'/recovered.sqlite',substr($data,38));
$copy=new Store($c,$dir.'/recovered.sqlite');
if ($copy->value('PRAGMA integrity_check')!=='ok'||$copy->value('SELECT COUNT(*) FROM passes')!==3) throw new \Exception('integrity');
$member=$copy->tag('member:demo@example.invalid');
$p=listPasses($copy,'customer',$member);
if ($copy->value('SELECT sum(hold) FROM passes')!=0||count($p)!==1||$p[0]['remaining']!==9||$p[0]['bonus']!==3||count($p[0]['history'])!==3) throw new \Exception('balance');
echo "PASS daily encrypted snapshot, restore, wrong-key rejection, 3 tickets, 9 + 3, 3 uses\n";
