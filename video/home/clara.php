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
    }
    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

$file = $_GET['file'];
if (!is_string($file) || !preg_match('/\A([1-6])\.(mp4|webp|vtt)\z/', $file, $match)
    || (int)$match[1] > $current || !is_readable($dir . $file)) stopFilm(404);

$stream = fopen($dir . $file, 'rb');
if (!$stream) stopFilm(404);
$size = fstat($stream)['size'];
$start = 0;
$last = $size - 1;
// iPhoneの再生開始・シーク用に単一のバイト範囲に対応。
header('Accept-Ranges: bytes');
$range = $_SERVER['HTTP_RANGE'] ?? '';
if ($method === 'GET' && $range !== '') {
    if (!preg_match('/\Abytes=(\d*)-(\d*)\z/', $range, $parts) || $range === 'bytes=-') {
        header("Content-Range: bytes */$size");
        stopFilm(416);
    }
    if ($parts[1] === '') {
        $start = max(0, $size - (int)$parts[2]);
    } else {
        $start = (int)$parts[1];
        if ($parts[2] !== '') $last = min($last, (int)$parts[2]);
    }
    if ($start > $last) {
        header("Content-Range: bytes */$size");
        stopFilm(416);
    }
    http_response_code(206);
    header("Content-Range: bytes $start-$last/$size");
}
$length = $last - $start + 1;
header('Content-Type: ' . $types[$match[2]]);
header('Content-Length: ' . $length);
header('Cache-Control: private, max-age=' . min(3600, (int)($end - $now)));
if ($method === 'GET') {
    fseek($stream, $start);
    stream_copy_to_stream($stream, fopen('php://output', 'wb'), $length);
}
