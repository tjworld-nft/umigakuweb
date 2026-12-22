<?php
// クララの新春短編。公開日時はSNS予約と同じ日本時間。時刻の入力は受け付けない。
declare(strict_types=1);
ini_set('display_errors', '0');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, noarchive');
header('Cross-Origin-Resource-Policy: same-origin');

function stopFilm(int $status): never {
    http_response_code($status);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    stopFilm(405);
}

$episodes = [
    1 => ['2026-12-19T07:30:00+09:00', '元日まで、', 'ないしょ。', 16],
    2 => ['2026-12-22T07:30:00+09:00', '目、', '合っちゃった。', 17],
    3 => ['2026-12-25T07:30:00+09:00', 'からっぽの', '泡。', 17],
    4 => ['2026-12-29T07:30:00+09:00', 'ひとつ、って', '言ったよね？', 15],
    5 => ['2026-12-31T07:30:00+09:00', '小さくする', 'はずだったのに。', 18],
    6 => ['2027-01-01T08:30:00+09:00', 'あ、もう', '言っていいんだ。', 23],
];
$end = strtotime('2027-01-12T00:00:00+09:00');
$now = microtime(true);
$next = $end;
$current = 0;
foreach ($episodes as $id => $episode) {
    $start = strtotime($episode[0]);
    if ($start > $now) {
        $next = $start;
        break;
    }
    if ($now < $end) $current = $id;
}

// 指定時刻前の素材は公開ディレクトリにも置かない。出力対象はこの18ファイルだけ。
$dir = dirname(__DIR__, 3) . '/private-data/clara-films-2027/';
$types = ['mp4' => 'video/mp4', 'webp' => 'image/webp', 'vtt' => 'text/vtt; charset=utf-8'];
if (!isset($_GET['file'])) {
    header('Content-Type: application/json; charset=utf-8');
    $result = ['number' => $current, 'nextMs' => max(0, (int)ceil(($next - $now) * 1000))];
    if ($current) {
        foreach ($types as $ext => $_) {
            if (!is_readable($dir . $current . '.' . $ext)) stopFilm(503);
        }
        [, $result['first'], $result['second'], $result['seconds']] = $episodes[$current];
        // 公開済みの旧作だけを返す。欠けた回があっても最新話は再生できるようにする。
        $result['previous'] = [];
        for ($id = 1; $id < $current; $id++) {
            foreach ($types as $ext => $_) {
                if (!is_readable($dir . $id . '.' . $ext)) continue 2;
            }
            [, $first, $second, $seconds] = $episodes[$id];
            $result['previous'][] = ['number' => $id, 'title' => $first . $second, 'seconds' => $seconds];
        }
    }
    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

$file = $_GET['file'];
if (!is_string($file) || !preg_match('/\A([1-6])\.(mp4|webp|vtt)\z/', $file, $match)
    || (int)$match[1] > $current || !is_readable($dir . $file)) stopFilm(404);

// XServerではPHPにRangeが届かないため、解禁後の初回だけ固定のMP4を用意し、
// 以降の範囲取得とシークは静的配信に任せる。転送途中のファイルは公開しない。
if ($match[2] === 'mp4') {
    $name = 'clara-2027-' . $match[1] . '.mp4';
    $target = __DIR__ . '/' . $name;
    if (!is_file($target)) {
        $temp = tempnam($dir, 'publishing-');
        if (!$temp) stopFilm(503);
        try {
            if (realpath(dirname($temp)) !== realpath($dir) || !copy($dir . $file, $temp)
                || filesize($temp) !== filesize($dir . $file) || !chmod($temp, 0644)
                || !rename($temp, $target)) {
                throw new RuntimeException('Video unavailable');
            }
        } catch (Throwable $e) {
            if (is_file($temp)) unlink($temp);
            stopFilm(503);
        }
    }
    header('Location: /video/home/' . $name, true, 307);
    exit;
}

header('Content-Type: ' . $types[$match[2]]);
header('Cache-Control: private, max-age=' . min(3600, (int)($end - $now)));
if ($method === 'GET') readfile($dir . $file);
