<?php
declare(strict_types=1);
namespace OceanPass;
use PDO, RuntimeException, Throwable;

const PRICE = [3=>36000, 6=>69000, 12=>138000];
const TYPES = ['beach'=>'ビーチ2本','bonus'=>'ビーチ2本＋3本目無料','miyagawa'=>'宮川湾ボート','jogashima'=>'城ヶ島ボート','refresh'=>'リフレッシュ'];
const MOUNT = '/kaisuken/wallet/';
const ORIGIN = 'https://miura-diving.com';

final class UserError extends RuntimeException {}
function check(bool $ok, string $message='入力内容をご確認ください。',int $code=422): void {
    if (!$ok) throw new UserError($message,$code);
}
function randomKey(): string { return bin2hex(random_bytes(20)); }
function day(): string {return date('Y-m-d');}
function anniversary(string $bought): string {
    $date = new \DateTimeImmutable($bought);
    $next = $date->modify('+1 year');
    if ($date->format('m-d')==='02-29') $next=$next->modify('-1 day');
    return $next->format('Y-m-d');
}
function clean(mixed $s,int $max=100): string {
    check(is_string($s)&&trim($s)!==''&&mb_strlen($s)<=$max&&!preg_match('/[\p{C}]/u',$s));
    return trim($s);
}
function address(mixed $s): string {
    $s=strtolower(clean($s,254));
    check((bool)filter_var($s,FILTER_VALIDATE_EMAIL)&&!strpbrk($s,',;<> "'));
    return $s;
}
function isLocal(): bool {
    return PHP_SAPI==='cli-server' && ($_SERVER['REMOTE_ADDR']??'')==='127.0.0.1' &&
        preg_match('/^127[.]0[.]0[.]1:[0-9]{2,5}$/D',$_SERVER['HTTP_HOST']??'')===1;
}
function privateDir(): string {
    $path=dirname(__DIR__,4).'/private-data/umi-wallet';
    if (PHP_SAPI==='cli'||isLocal()) {
        $path=getenv('UMI_PASS_DIR') ?: $path;
    }
    return $path;
}
function loadSettings(): array {
    date_default_timezone_set('Asia/Tokyo');
    umask(0077);
    $dir=privateDir();
    $root=realpath($_SERVER['DOCUMENT_ROOT']??'') ?: '';
    if (!is_dir($dir)||is_link($dir)||!is_file("$dir/settings.json")||is_file("$dir/paused")||
        (PHP_SAPI!=='cli' && $root!=='' && str_starts_with(realpath($dir).'/', $root.'/'))) throw new RuntimeException('private storage');
    $c=json_decode(file_get_contents("$dir/settings.json"),true,32,JSON_THROW_ON_ERROR);
    if (!in_array($c['mode'],['live','test','demo'],true) || strlen(base64_decode($c['key'],true))!==32) throw new RuntimeException('settings');
    if (PHP_SAPI!=='cli') {
        if ($c['mode']!=='live' && !isLocal()) throw new RuntimeException('disabled');
        if ($c['mode']==='live' && (PHP_SAPI==='cli-server'||($_SERVER['HTTPS']??'')!=='on'||($_SERVER['HTTP_HOST']??'')!=='miura-diving.com')) throw new RuntimeException('https');
    }
    if ($c['mode']==='live') {
        $links=$c['links']??[];
        if (!is_file("$dir/verified.json") || !is_int($c['activeFrom']??null) || $c['activeFrom']<=0 ||
            !is_file("$dir/passes.sqlite") || is_link("$dir/passes.sqlite") || ($c['enabled']??false)!==true || count($links)!==3||count(array_unique($links))!==3||
            !str_starts_with($c['secret']??'','whsec_') || strlen($c['secret'])<24 ||
            empty($c['adminHash']) || !password_get_info($c['adminHash'])['algo'] ||
            !filter_var($c['owner']??'',FILTER_VALIDATE_EMAIL) || !filter_var($c['from']??'',FILTER_VALIDATE_EMAIL)) throw new RuntimeException('not configured');
        foreach(PRICE as $n=>$_) if (!preg_match('/^plink_[a-zA-Z0-9]+$/D',$links[$n]??'')) throw new RuntimeException('mapping');
    }
    return $c;
}
final class Store {
    public PDO $db;
    private string $key;
    public function __construct(public readonly array $c, string $file, bool $install=false) {
        $this->key=base64_decode($c['key'],true);
        if (!$install&&!is_file($file)) throw new RuntimeException('not installed');
        $this->db=new PDO('sqlite:'.$file,null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
        $this->db->exec('PRAGMA busy_timeout=6000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON;');
        if ($install) $this->schema();
        if (!hash_equals($this->tag('storage:'.$c['mode']), (string)$this->value('SELECT key_id FROM meta'))) throw new RuntimeException('wrong installation');
    }
    private function schema(): void {
        $this->db->exec(<<<'SQL'
CREATE TABLE meta(key_id TEXT NOT NULL);
CREATE TABLE members(id TEXT PRIMARY KEY,mail TEXT NOT NULL,person TEXT NOT NULL,line_id TEXT,line_hash TEXT UNIQUE);
CREATE TABLE passes(id TEXT PRIMARY KEY,member TEXT NOT NULL REFERENCES members,plan INTEGER NOT NULL CHECK(plan IN (3,6,12)),
 source TEXT NOT NULL,receipt TEXT UNIQUE NOT NULL,intent TEXT UNIQUE,bought TEXT NOT NULL,expires TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,hold INTEGER NOT NULL DEFAULT 0);
CREATE INDEX owner_pass ON passes(member,expires);
CREATE TABLE uses(id INTEGER PRIMARY KEY,pass TEXT NOT NULL REFERENCES passes,member TEXT NOT NULL REFERENCES members,
 day TEXT NOT NULL,kind TEXT NOT NULL,at INTEGER NOT NULL,void INTEGER);
CREATE UNIQUE INDEX one_day ON uses(member,day) WHERE void IS NULL;
CREATE INDEX bypass ON uses(pass,void);
CREATE TABLE reviews(id TEXT PRIMARY KEY,intent TEXT UNIQUE,receipt TEXT UNIQUE,session TEXT NOT NULL,plan INTEGER NOT NULL,
 bought TEXT NOT NULL,mail TEXT NOT NULL,person TEXT NOT NULL,alerted INTEGER);
CREATE TABLE events(id TEXT PRIMARY KEY,received INTEGER NOT NULL);
CREATE TABLE holds(intent TEXT PRIMARY KEY,reason TEXT NOT NULL,at INTEGER NOT NULL);
CREATE TABLE log(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,pass TEXT,ref TEXT);
CREATE TABLE outbox(id TEXT PRIMARY KEY,pass TEXT NOT NULL REFERENCES passes,kind TEXT NOT NULL,stamp INTEGER NOT NULL,
 retry INTEGER NOT NULL,tries INTEGER DEFAULT 0,done INTEGER,line_sent INTEGER DEFAULT 0,mail_sent INTEGER DEFAULT 0);
CREATE INDEX queue ON outbox(done,retry);
CREATE TABLE limits(k TEXT PRIMARY KEY,n INTEGER NOT NULL,until INTEGER NOT NULL);
SQL);
        $this->run('INSERT INTO meta VALUES(?)',[$this->tag('storage:'.$this->c['mode'])]);
    }
    public function run(string $sql,array $args=[]): \PDOStatement {
        $stmt=$this->db->prepare($sql);
        $stmt->execute($args);
        return $stmt;
    }
    public function value(string $sql,array $args=[]): mixed {return $this->run($sql,$args)->fetchColumn();}
    public function row(string $sql,array $args=[]): ?array {return $this->run($sql,$args)->fetch() ?: null;}
    public function tx(callable $act): mixed {
        $this->db->exec('BEGIN IMMEDIATE');
        try { $v=$act();$this->db->exec('COMMIT');return $v; }
        catch(Throwable $e){$this->db->exec('ROLLBACK');throw $e;}
    }
    public function tag(string $s): string {return hash_hmac('sha256',$s,$this->key);}
    public function seal(string $s): string {
        $nonce=random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        return base64_encode($nonce.sodium_crypto_secretbox($s,$nonce,$this->key));
    }
    public function open(string $s): string {
        $b=base64_decode($s,true);
        $text=sodium_crypto_secretbox_open(substr($b,24),substr($b,0,24),$this->key);
        if ($text===false) throw new RuntimeException('storage');
        return $text;
    }
    public function log(string $actor,string $action,?string $pass=null,?string $ref=null): void {
        $this->run('INSERT INTO log(at,actor,action,pass,ref) VALUES(?,?,?,?,?)',[time(),$actor,$action,$pass,$ref]);
    }
    public function throttle(string $kind,string $who,int $n,int $seconds): void {
        $k=$this->tag($kind.':'.$who);
        $allowed=$this->tx(function()use($k,$n,$seconds){
            $this->run('DELETE FROM limits WHERE until<=?',[time()]);
            $this->run('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1',[$k,time()+$seconds]);
            return (int)$this->value('SELECT n FROM limits WHERE k=?',[$k])<=$n;
        });
        check($allowed,'試行回数の上限です。少し待ってからお試しください。',429);
    }
}
function store(): Store {
    $c=loadSettings();
    return new Store($c,privateDir().'/passes.sqlite');
}
