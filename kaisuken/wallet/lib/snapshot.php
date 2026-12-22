<?php
declare(strict_types=1);
namespace OceanPass;
require_once __DIR__.'/base.php';

// Cron holds worker.lock. The recovery secret stays outside the server.
function snapshot(Store $s): void {
    if (PHP_SAPI!=='cli') throw new \RuntimeException('cli');
    $base=privateDir();
    $dir=$base.'/snapshots';
    if (is_link($dir) || (!is_dir($dir)&&!mkdir($dir,0700))) throw new \RuntimeException('directory');
    $target=$dir.'/'.day().'.sealed';
    if (is_file($target)) return;
    $public=base64_decode(trim(file_get_contents($base.'/recovery.pub')),true);
    if (!$public || strlen($public)!==SODIUM_CRYPTO_BOX_PUBLICKEYBYTES) throw new \RuntimeException('public key');
    $tmp=$dir.'/'.randomKey().'.tmp';
    $partial=$tmp.'.sealed';
    try {
        // Use SQLite's online backup even on hosts without VACUUM INTO.
        if (method_exists(\SQLite3::class,'backup')) {
            $source=$base.'/passes.sqlite';
            if (is_link($source)||!is_file($source)||file_exists($tmp)) throw new \RuntimeException('source');
            $reader=new \SQLite3($source,SQLITE3_OPEN_READONLY);
            try {
                $reader->busyTimeout(6000);
                $dest=new \SQLite3($tmp,SQLITE3_OPEN_READWRITE|SQLITE3_OPEN_CREATE);
                try {
                    if (!$reader->backup($dest)) throw new \RuntimeException('backup');
                } finally { $dest->close(); }
            } finally { $reader->close(); }
        } else {
            $s->db->exec('VACUUM INTO '.$s->db->quote($tmp));
        }
        if (!is_file($tmp) || !filesize($tmp) || filesize($tmp)>32*1024*1024) throw new \RuntimeException('size');
        $copy=new Store($s->c,$tmp);
        if ($copy->value('PRAGMA integrity_check')!=='ok') throw new \RuntimeException('integrity');
        unset($copy);
        $data=file_get_contents($tmp);
        if (!$data || strlen($data)!==filesize($tmp)) throw new \RuntimeException('read');
        $package="UMI-1\n".base64_decode($s->c['key'],true).$data;
        $sealed=sodium_crypto_box_seal($package,$public);
        sodium_memzero($package);
        if (file_put_contents($partial,$sealed,LOCK_EX)!==strlen($sealed) || !rename($partial,$target)) throw new \RuntimeException('save');
    } finally {
        foreach ([$tmp,$partial] as $path) if (is_file($path)) unlink($path);
    }
}
