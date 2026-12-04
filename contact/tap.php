<?php
/* ==========================================================================
   相談・予約につながるボタンが押された回数を数える（2026-12-04）
   --------------------------------------------------------------------------
   ・js/main.js・js/ask.js・js/contact.js が navigator.sendBeacon で送る。
   ・保存するのは「日付（日本時間）, ボタンの種類, ページのパス」の3つだけ。
     IPアドレス・ユーザーエージェント・Cookie は保存しない（読まない）。
   ・保存先は公開フォルダの外（../../private-data/umigaku-tap/）。月ごとの CSV。
     そこに書けないときは contact-guard.php と同じくサーバーの一時フォルダ。
   ・失敗しても 204 を返す（お客さんの操作を止めない）。
   ・読む道具：.agents/seo/tools/tap_report.py（git 外）
   ========================================================================== */

@ini_set('display_errors', '0');
@ini_set('expose_php', '0');
if (function_exists('header_remove')) @header_remove('X-Powered-By');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');

function tap_done($code = 204) {
    http_response_code($code);
    if ($code === 405) header('Allow: POST');
    exit;
}

// 決めた種類だけ。足すときは js 側と .agents/seo/tools/tap_report.py の説明もそろえる。
const TAP_KINDS = ['line', 'tel', 'appstore', 'form_open', 'form_sent', 'ask_open', 'ask_line', 'ask_form'];
const TAP_MAX_BYTES = 5242880; // 1か月 5MB まで

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') tap_done(405);

// 自分のサイトから送られたものだけ（Origin、無ければ Referer のホスト）
$allowedHosts = ['miura-diving.com'];
$hostHeader = $_SERVER['HTTP_HOST'] ?? '';
if (PHP_SAPI === 'cli-server' && preg_match('/^(127\.0\.0\.1|localhost)(:[0-9]+)?$/D', $hostHeader)) {
    $allowedHosts[] = preg_replace('/:[0-9]+$/', '', $hostHeader);
}
$source = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($source === '' || $source === 'null') $source = $_SERVER['HTTP_REFERER'] ?? '';
$sourceHost = strtolower((string)parse_url($source, PHP_URL_HOST));
if ($sourceHost === '' || !in_array($sourceHost, $allowedHosts, true)) tap_done(403);
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') tap_done(403);

// 明らかな bot は数えない（UA は判定に使うだけで保存しない）
$ua = $_SERVER['HTTP_USER_AGENT'] ?? '';
if ($ua === '' || preg_match('/bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|curl|wget|python|httpclient|facebookexternalhit|embedly|monitor/i', $ua)) {
    tap_done(204);
}

$kind = is_string($_POST['k'] ?? null) ? $_POST['k'] : '';
if (!in_array($kind, TAP_KINDS, true)) tap_done(204);

$path = is_string($_POST['p'] ?? null) ? $_POST['p'] : '/';
$path = preg_replace('/[?#].*$/s', '', $path);
if (!preg_match('#^/[A-Za-z0-9/_\-.]{0,79}$#D', $path) || strpos($path, '..') !== false) $path = '-';

function tap_dir() {
    $candidates = [];
    $env = getenv('UMIGAKU_TAP_DIR'); // ローカル検証用。リクエストからは設定できない。
    if ($env) $candidates[] = $env;
    $candidates[] = dirname(__DIR__, 2) . '/private-data/umigaku-tap';
    $candidates[] = rtrim(sys_get_temp_dir(), '/') . '/umigaku-tap-' . substr(hash('sha256', __DIR__), 0, 16);
    foreach ($candidates as $dir) {
        if ((is_dir($dir) || @mkdir($dir, 0700, true)) && is_writable($dir)) return $dir;
        if ($env) return null; // 検証中は別の場所へ書かない
    }
    return null;
}

$dir = tap_dir();
if ($dir === null) tap_done(204);

$now = new DateTime('now', new DateTimeZone('Asia/Tokyo'));
$file = $dir . '/tap-' . $now->format('Y-m') . '.csv';
$fp = @fopen($file, 'a');
if (!$fp) tap_done(204);
@chmod($file, 0600);
if (@flock($fp, LOCK_EX)) {
    clearstatcache(true, $file);
    if (@filesize($file) < TAP_MAX_BYTES) {
        @fwrite($fp, $now->format('Y-m-d') . ',' . $kind . ',' . $path . "\n");
        @fflush($fp);
    }
    @flock($fp, LOCK_UN);
}
@fclose($fp);
tap_done(204);
