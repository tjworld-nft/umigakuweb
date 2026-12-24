"""fuda.py  読みもの・図鑑のページの途中に置く「行けそうな日に、丸を。」の小さな札（2026-12-25）

原稿には、次の1かたまりを書く。build.py・build_sealife.py が HTML にする。
  <!--FUDA {"to": "license", "q": "この海のふちに、潜ってみたい方へ。", "s": "総額…", "line": ["LINEで聞く", "送る文"], "more": [["体験から", "/trial-diving/"]]} FUDA-->
・to   … license / trial / refresh / fun（行き先のしおり。紙の色と絵も決まる）
・q    … ページの話につながる1行　・s … 添える事実（料金は、そのページにもともとある物だけ）
・line … LINEで聞く文字のリンク（押すと文がコピーされる）　・more … ほかの行き先
・画面に出すのは、line と more のうち、はじめの1つだけ（行き先と同じリンクは出さない）
・months … 生き物の季節（月の数字）。いまの季節でない時は、札の中に一言そえる
・buddy … true なら、バディ割を付けたしおりが開く
日にちは js/shiori-fuda.js が /js/shiori-days.json（休み・祝日・予約の入った日）を読んで入れる。
JSON は days() が js/shiori.js の CLOSED・HOLIDAY と busy-days.txt から書く＝日付を直す所は、いままでどおり2か所だけ。
JS が無くても「行けそうな日をえらぶ」のボタンで進める。
"""
import html
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
V = '2026122501'  # css/shiori-fuda.css・js/shiori-fuda.js を変えたら上げる（7日ためこまれる）
LINE = 'https://lin.ee/kK3d5p2'
TO = {  # 行き先：アドレス・札の形（weekend＝土日の2日）・何日先から・絵の大きさ・名前
    'license': ('/license/', 'weekend', 7, 720, 558, 'ライセンス講習'),
    'trial': ('/trial-diving/', 'single', 3, 720, 684, '体験ダイビング'),
    'refresh': ('/refresh/', 'single', 3, 720, 540, 'リフレッシュ'),
    'fun': ('/fun-diving/', 'single', 3, 720, 540, 'ファンダイビング'),
}


def size(k):
    p = os.path.join(SITE, 'image', 'shiori', f'cover-{k}.webp')
    try:
        from PIL import Image
        return Image.open(p).size
    except Exception:
        return TO[k][3], TO[k][4]


def esc(s):
    return html.escape(s, quote=True)


def soft(t):
    """Safari・Firefox は言葉の切れ目で折れないので、切れ目に <wbr> を入れる（CSS は keep-all）。タグの中はさわらない"""
    def one(x):
        x = re.sub(r'(?<=[、。・）」！？])(?=[^、。・）」！？])', '<wbr>', x)
        x = re.sub(r'(?<=[ぁ-ん])(?<![^ぁ-ん][おご])(?<!^[おご])(?=[一-龥々ァ-ヶA-Za-z0-9¥「（])', '<wbr>', x)
        x = re.sub(r'(?<=[一-龥][ぁ-ん])<wbr>(?=[方物合込組])', '', x)   # 生き物・取り方・申し込み
        return re.sub(r'(<wbr>)+', '<wbr>', x)
    return ''.join(x if x.startswith('<') else one(x) for x in re.split(r'(<[^>]+>)', t) if x)


def fuda(d, pad='        '):
    path, kind, lead, _, _, name = TO[d['to']]
    w, h = size(d['to'])
    at = f' data-fuda-months="{",".join(map(str, d["months"]))}"' if d.get('months') else ''
    at += ' data-fuda-buddy' if d.get('buddy') else ''
    row = []
    if d.get('line'):
        row.append(f'<a class="fuda__l" href="{LINE}" target="_blank" rel="noopener noreferrer" data-line-msg="{esc(d["line"][1])}">{soft(d["line"][0])}</a>')
    row += [f'<a href="{u}">{soft(t)}</a>' for t, u in d.get('more', []) if u != path]   # 行き先と同じリンクは、下の「しおり」の1つだけ
    row = row[:1]   # 押す所を増やさない（日にち4つ＋しおり＋あと1つ）
    out = [f'<section class="fuda fuda--{d["to"]}" data-fuda="{kind}" data-fuda-lead="{lead}"{at} aria-label="{name}の、行けそうな日をえらぶ">',
           f'  <img class="fuda__img" src="/image/shiori/cover-{d["to"]}.webp" alt="" width="{w}" height="{h}" loading="lazy" decoding="async">',
           '  <div class="fuda__t">',
           f'    <p class="fuda__q">{soft(d["q"])}</p>']
    if d.get('s'):
        out.append(f'    <p class="fuda__s">{soft(d["s"])}</p>')
    if d.get('months'):
        out.append(f'    <p class="fuda__s" data-fuda-off hidden><b>いまは、<wbr>ほかの<wbr>生き物の<wbr>季節です。</b><wbr>{soft(d.get("name", "この生き物"))}に<wbr>会いたい方は、<wbr>「ほかの日」から。</p>')
    out += ['    <p class="fuda__h">行けそうな日に、<span class="nw">丸を。</span></p>',
            f'    <div class="fuda__days" data-fuda-days><a class="fuda__go" href="{path}">行けそうな日をえらぶ</a></div>',
            '    <p class="fuda__n">' + (f'<a href="{path}">{name}のしおり</a>' if not d.get('buddy') else f'{name}のしおり') + 'へ。<wbr><span class="nw">空きはお返事で。</span></p>']
    if row:
        out.append('    <p class="fuda__m">' + ''.join(row) + '</p>')
    out += ['  </div>', '</section>']
    return '\n'.join(pad + x for x in out) + '\n'


def expand(body):
    return re.sub(r'[ \t]*<!--FUDA\s*(\{.*?\})\s*FUDA-->[ \t]*\n', lambda m: fuda(json.loads(m.group(1))), body, flags=re.S)


def assets(out):
    """札のあるページにだけ、CSS と JS を足す"""
    if 'data-fuda=' not in out:
        return out
    a = f'  <link rel="stylesheet" href="/css/shiori-fuda.css?v={V}">\n'
    b = f'  <script src="/js/shiori-fuda.js?v={V}" defer></script>\n'
    assert out.count('</head>') == 1
    out = out.replace('</head>', a + '</head>')
    out, n = re.subn(r'(  <script src="/js/page\.js\?v=[^"]*" defer></script>\n)', lambda m: m.group(1) + b, out, count=1)
    assert n == 1, 'page.js の行が見つかりません'
    return out


def days():
    """休み・祝日（js/shiori.js が正）と、予約の入った日（busy-days.txt）を、札が読む1枚にまとめる"""
    s = open(os.path.join(SITE, 'js', 'shiori.js'), encoding='utf-8').read()
    c = re.search(r'var CLOSED = \[(.*?)\];', s, re.S).group(1)
    o = re.search(r'var HOLIDAY = \{(.*?)\};', s, re.S).group(1)
    closed = re.findall(r"from: '([\d-]{10})', to: '([\d-]{10})'", c)
    holi = re.findall(r"'([\d-]{10})': 1", o)
    assert holi, '祝日が読めません'
    busy = [x.strip() for x in open(os.path.join(HERE, '..', 'busy-days.txt'), encoding='utf-8') if re.fullmatch(r'\d{4}-\d{2}-\d{2}', x.strip())]
    t = json.dumps({'closed': closed, 'holiday': sorted(holi), 'busy': sorted(set(busy))}, separators=(',', ':')) + '\n'
    p = os.path.join(SITE, 'js', 'shiori-days.json')
    if not os.path.exists(p) or open(p, encoding='utf-8').read() != t:
        open(p, 'w', encoding='utf-8').write(t)
        print('wrote', p)


if __name__ == '__main__':
    days()
