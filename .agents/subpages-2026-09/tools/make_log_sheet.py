#!/usr/bin/env python3
"""無料のログ用紙（A4縦・1枚に2本分）を作る。2026-12-18
HTML を組んで、ヘッドレス Chrome で PDF に印刷する（日本語フォントは Chrome が埋め込む）。
できたPDFは files/logbook/miura-log-sheet-a4.pdf。
見本の画像（/logbook/ に載せる小さな絵）も作る：image/logbook/log-sheet-preview.webp（PyMuPDF と Pillow が要る）。
使い方: python3 make_log_sheet.py
欄の並びは /logbook/ の「何を書く？」の表と合わせる。ロゴ（PADI などほかの会社の印）は入れない。"""
import os, subprocess, tempfile, shutil

SITE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT_PDF = os.path.join(SITE, 'files', 'logbook', 'miura-log-sheet-a4.pdf')
OUT_IMG = os.path.join(SITE, 'image', 'logbook', 'log-sheet-preview.webp')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

# 日本語フォント：Noto Sans JP（OFL・PDFに埋め込める）。ヒラギノは Chrome が絵（Type3）にしてしまうので使わない。
FONT_CANDIDATES = [
    os.path.expanduser('~/Documents/海学 重器材セット提案/見積書の道具/NotoSansJP-400.ttf'),
    os.path.expanduser('~/Movies/umigaku-winter-20260927/public/fonts/NotoSansJP.ttf'),
]
FONT = next((f for f in FONT_CANDIDATES if os.path.exists(f)), None)
FONT_BOLD = os.path.expanduser('~/Documents/海学 重器材セット提案/見積書の道具/NotoSansJP-500.ttf')
if not os.path.exists(FONT_BOLD):
    FONT_BOLD = FONT

LINE = '#0F766E'  # 枠の線だけ1色（白黒で印刷しても読める濃さ）

def dive():
    return f'''
<section class="dive">
  <div class="r r1"><span class="f w14">No. <i class="u u6"></i></span><span class="f">日付 <i class="u u7"></i> 年 <i class="u u3"></i> 月 <i class="u u3"></i> 日（ <i class="u u2"></i> ）</span></div>
  <div class="r"><span class="f grow">場所 <i class="u grow"></i></span></div>
  <div class="g2">
    <div>
      <div class="r"><span class="f grow">入った時刻 <i class="u u4"></i> ： <i class="u u4"></i></span></div>
      <div class="r"><span class="f grow">上がった時刻 <i class="u u4"></i> ： <i class="u u4"></i></span></div>
      <div class="r"><span class="f grow">前の1本からの休み <i class="u u5"></i> 分</span></div>
    </div>
    <div>
      <div class="r"><span class="f grow">最大の深さ <i class="u grow"></i> m</span></div>
      <div class="r"><span class="f grow">潜水時間 <i class="u grow"></i> 分</span></div>
      <div class="r"><span class="f">水温 <i class="u u5"></i> ℃</span><span class="f grow">透明度 <i class="u grow"></i> m</span></div>
    </div>
  </div>
  <div class="r"><span class="f grow">残圧 はじめ <i class="u grow"></i> bar　→　終わり <i class="u grow"></i> bar</span></div>
  <div class="r"><span class="f">ウエイト <i class="u u5"></i> kg</span><span class="f grow">スーツ　□ ウエット（ <i class="u u4"></i> mm）　□ ドライ</span></div>
  <div class="r"><span class="f">天気　晴れ ・ くもり ・ 雨（丸をつける）</span><span class="f grow">エントリー　□ ビーチ　□ ボート</span></div>
  <div class="blk"><div class="lab">見た生き物</div><i class="ln"></i><i class="ln"></i></div>
  <div class="blk"><div class="lab">メモ（うまくいったこと・次にやりたいこと）</div><i class="ln"></i></div>
  <div class="g2 last">
    <div class="r"><span class="f grow">通算の潜水時間 <i class="u grow"></i> 分</span></div>
    <div class="r"><span class="f grow">サイン<span class="sub">（バディ／インストラクター）</span> <i class="u grow"></i></span></div>
  </div>
</section>'''

HTML = f'''<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>ダイビングのログ用紙</title>
<style>
@font-face {{ font-family: "LogJP"; src: url("file://{FONT}"); font-weight: 400; }}
@font-face {{ font-family: "LogJP"; src: url("file://{FONT_BOLD}"); font-weight: 700; }}
@page {{ size: A4 portrait; margin: 8mm 10mm 7mm; }}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{ font-family: "LogJP", sans-serif; color: #111; font-size: 12pt; }}
.dive {{ border: 1.4pt solid {LINE}; border-radius: 3mm; height: 132mm; padding: 2mm 4mm 1mm; display: flex; flex-direction: column; }}
.dive + .dive {{ margin-top: 4mm; }}
.r {{ display: flex; align-items: flex-end; gap: 4mm; height: 9.6mm; border-bottom: .6pt solid #9DB8B5; padding-bottom: 1.2mm; white-space: nowrap; }}
.f {{ display: flex; align-items: flex-end; gap: 1mm; }}
.grow {{ flex: 1 1 auto; }}
.w14 {{ width: 32mm; flex: none; }}
.u {{ display: inline-block; border-bottom: .9pt solid #333; height: 5mm; }}
.u2 {{ width: 7mm; }} .u3 {{ width: 9mm; }} .u4 {{ width: 10mm; }} .u5 {{ width: 13mm; }} .u6 {{ width: 18mm; }} .u7 {{ width: 18mm; }}
.u.grow {{ min-width: 8mm; }}
.g2 {{ display: grid; grid-template-columns: 1fr 1fr; column-gap: 6mm; }}
.blk {{ padding: 1.4mm 0 1mm; }}
.lab {{ font-weight: 700; font-size: 12pt; }}
.ln {{ display: block; height: 8.6mm; border-bottom: .8pt dashed #777; }}
.r1 {{ font-weight: 700; }}
.last {{ grid-template-columns: 2fr 3fr; }}
.last .r {{ border-bottom: 0; }}
.sub {{ font-size: 9pt; color: #444; font-weight: 400; }}
.foot {{ text-align: center; font-size: 8pt; color: #444; margin-top: 2mm; }}
</style></head><body>
{dive()}
{dive()}
<p class="foot">三浦 海の学校｜miura-diving.com/logbook/｜個人で使う分は自由に印刷できます</p>
</body></html>'''

def main():
    assert FONT, 'Noto Sans JP が見つからない（FONT_CANDIDATES を直す）'
    os.makedirs(os.path.dirname(OUT_PDF), exist_ok=True)
    tmp = tempfile.mkdtemp()
    try:
        src = os.path.join(tmp, 'sheet.html')
        with open(src, 'w', encoding='utf-8') as f:
            f.write(HTML)
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
                        f'--user-data-dir={tmp}/prof', f'--print-to-pdf={OUT_PDF}', 'file://' + src],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', OUT_PDF, os.path.getsize(OUT_PDF), 'bytes')
    try:
        import fitz
        from PIL import Image
        doc = fitz.open(OUT_PDF)
        assert doc.page_count == 1, f'ページ数が {doc.page_count}（1枚のはず）'
        fonts = {f[3] for f in doc[0].get_fonts()}
        types = {f[2] for f in doc[0].get_fonts()}
        print('fonts', fonts, types)
        assert 'Type3' not in types, 'フォントが絵（Type3）になっている'
        pix = doc[0].get_pixmap(dpi=110)
        im = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
        im.thumbnail((640, 905))
        os.makedirs(os.path.dirname(OUT_IMG), exist_ok=True)
        im.save(OUT_IMG, 'WEBP', quality=82)
        print('wrote', OUT_IMG, im.size)
    except ImportError:
        print('見本の画像は作っていません（PyMuPDF か Pillow がない）')

if __name__ == '__main__':
    main()
