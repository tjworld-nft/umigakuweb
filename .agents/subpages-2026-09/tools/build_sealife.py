#!/usr/bin/env python3
"""海の生き物図鑑の「1種1ページ」を作る。

  python3 .agents/subpages-2026-09/tools/build_sealife.py            # 全種を作る（写真のWebPも、無いものだけ作る）
  python3 .agents/subpages-2026-09/tools/build_sealife.py ao-umiushi # 1種だけ
  python3 .agents/subpages-2026-09/tools/sealife_blog.py             # （先に）ブログの記事の控えを新しくする

- 生き物の記録は sea-life/creatures.json。写真を見て書いた見どころと代替文は sealife-photos.json。
- 出力：sea-life/<id>/index.html、写真は image/fish/web/<元の名前>.webp（幅1200・q80）。
- 一覧 sea-life/index.html の「名前から探す」の静的なリンク一覧（<!-- sealife:index:start/end --> の間）も書き換える。
- ヘッダー・フッター・相談の帯は build.py の部品をそのまま使う（ほかの下層ページと同じ骨組み）。
- ブログの「出てきた日」は tools/sealife-mentions.json（sealife_blog.py が作る控え）から毎回照合する。
- 何度回しても同じ結果になる（日付は MODIFIED の固定値。今日の日付や乱数を使わない）。
"""
import html
from urllib.parse import quote
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as B  # noqa: E402
import fuda  # noqa: E402

from PIL import Image, ImageOps  # noqa: E402

SITE = B.SITE
BASE = B.BASE
LINE = B.LINE
MODIFIED = '2026-12-22'
# 1種だけ中身を直したときの日付（全部の種の日付を動かさない。sitemap.xml の lastmod も同じ日に）
MODIFIED_ONE = {'ibobekkoutamagai': '2026-12-26'}
SL_CSS_V = '20261222'
FISH = os.path.join(SITE, 'image', 'fish')
WEB = os.path.join(FISH, 'web')
MENTIONS = os.path.join(HERE, 'sealife-mentions.json')  # 種ごとの照合結果だけ（本文なし・リポジトリに入れてよい）
import sealife_blog  # noqa: E402
BLOG_CACHE = sealife_blog.CACHE  # 本文入りの控え（git の外）
MAX_BLOG = 8   # 見せるのは最初の SHOW_BLOG 本、残りは「ほかに◯本」の中
SHOW_BLOG = 3
# 写真の同定が確かめられていない種は、吉田さんの確認までページを作らない（一覧の索引・mentions にも出さない。JS の図鑑はそのまま）
EXCLUDE = ['murasakiisoginchaku']
# 図鑑の中にあるが、build.py が作るまとめのページ（種ではない）。消さない・この id を creatures.json に作らない
NOT_SPECIES = ['umiushi', 'doku', 'mitame']
# 「ウミウシを色と形で探す」(/sea-life/umiushi/) へのリンクを出す種（分類ウミウシ＋このページに載せたアメフラシ）
UMIUSHI_FINDER_EXTRA = ['amefurashi']
# 「毒のある生き物・ない生き物」(/sea-life/doku/) に載せた種（そのページへのリンクを出す）
DOKU_IDS = ['minokasago', 'oniokoze', 'gonzui', 'akaei', 'hirataei', 'yuureikurage', 'koibo-umiushi', 'hotateumihebi', 'utsubo', 'nekozame']
# 「見た目とあだ名で探す」(/sea-life/mitame/) に載せた種（そのページへのリンクを出す）
MITAME_IDS = ['kagokakidai', 'kawahagi', 'mukademino-umiushi', 'gonzui', 'korodaiyg', 'tunodashi', 'murehatatatedai', 'ishidai', 'shimaushinoshita', 'zebragani', 'otohimeebi', 'aoyagara', 'tatsunootoshigo', 'kiankou', 'yuureikurage', 'kaeruankou', 'ibobekkoutamagai', 'amefurashi', 'umisuzume', 'nekozame', 'kokeginpo', 'kamisoriuo', 'houbou', 'semihoubou', 'hotateumihebi', 'hanaanago']

# 「大人になると、どう変わる？」の節（2026-12-15）。文と出どころの正本は sealife-grow.json（公の図鑑・博物館で確かめたことだけ）
GROW = json.load(open(os.path.join(HERE, 'sealife-grow.json'), encoding='utf-8'))
GROW_MODIFIED = '2026-12-15'
# 「どこにある？何日でかえる？」の節（2027-01-01）。文と出どころの正本は sealife-egg.json
EGG = json.load(open(os.path.join(HERE, 'sealife-egg.json'), encoding='utf-8'))

# 写真の順番が変わっても他の写真の代替文を使わないよう、実ファイル名で引く。
with open(os.path.join(HERE, 'sealife-photos.json'), encoding='utf-8') as f:
    PHOTO_NOTES = json.load(f)

esc = B.esc
KATA = r'[゠-ヿㇰ-ㇿｦ-ﾟ]'  # カタカナ（長音「ー」と中黒も含む）


# ---------------------------------------------------------------- 写真
def web_name(file):
    return os.path.splitext(file)[0] + '.webp'


def make_webp(file):
    """原寸JPG → 幅1200のWebP。すでにあって元より新しければ作らない。大きさ(w,h)を返す。"""
    src = os.path.join(FISH, file)
    dst = os.path.join(WEB, web_name(file))
    # 元の写真（原寸JPG）を持たない軽い作業コピーでは、すでにある WebP をそのまま使う
    if os.path.exists(dst) and not os.path.exists(src):
        with Image.open(dst) as im:
            return im.size
    if not (os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src)):
        os.makedirs(WEB, exist_ok=True)
        im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
        if im.width > 1200:
            im = im.resize((1200, round(im.height * 1200 / im.width)), Image.LANCZOS)
        im.save(dst, 'WEBP', quality=80, method=6)
    with Image.open(dst) as im:
        return im.size


# 縦の写真から作った小さい写真9枚は、横倒しだったのを 2027-01-03 に作り直した（サーバーが7日覚えるので番号を付ける）。
# 小さい写真を作るときは、先に ImageOps.exif_transpose で向きを直す。
THUMB_V = {n + '.webp': '?v=2' for n in (
    'otohimeebi', 'kamisoriuo', 'garasuhaze', 'shirayuki-umiushi', 'torafukebori',
    'komon-umiushi', 'kuromoumiushi', 'jibogaumiushi', 'bobusanumiushi')}


def thumb(file):
    w = web_name(file)
    return '/image/fish/thumbs/' + w + THUMB_V.get(w, '')


# ---------------------------------------------------------------- ブログの照合
def name_patterns(c):
    """名前の表記ゆれ。「（幼魚）」を外した名前でも探す。「〜の仲間」「〜のなかま」「〜の幼魚」は名前を含むので拾える。
    前後がカタカナの所は数えない（「ウツボ」が「トラウツボ」に、「スズメダイ」が「ソラスズメダイ」に当たらないように）。"""
    name = c['name_ja']
    base = re.sub(r'（[^）]*）', '', name).strip()
    pats = []
    if base.endswith('の卵'):  # アオリイカの卵：名前そのもの、または同じ文に「アオリイカ」と「卵」
        sp = base[:-2]
        pats.append(re.compile(re.escape(base)))
        pats.append(re.compile(rf'(?<!{KATA}){re.escape(sp)}(?!{KATA})[^。！？]*?卵|卵[^。！？]*?(?<!{KATA}){re.escape(sp)}(?!{KATA})'))
        return pats
    for n in dict.fromkeys([name, base]):
        pats.append(re.compile(rf'(?<!{KATA}){re.escape(n)}(?!{KATA})'))
    return pats


def blog_hits(c, posts):
    hits = []
    pats = name_patterns(c)
    for url, p in posts.items():
        txt = p.get('text', '')
        m = None
        for pat in pats:
            m = pat.search(txt)
            if m:
                break
        if not m:
            continue
        a, b = max(0, m.start() - 8), min(len(txt), m.end() + 22)
        snip = txt[a:b].strip()
        snip = ('…' if a > 0 else '') + snip + ('…' if b < len(txt) else '')
        hits.append({'url': url, 'title': p['title'], 'date': p['date'], 'snip': snip, 'word': m.group(0)})
    hits.sort(key=lambda h: (h['date'], h['url']), reverse=True)
    return hits


# ---------------------------------------------------------------- ページの部品
def place_tag(c):
    # ヒーローのタグ（どこの海か）。表の「見られる所」は json のまま
    return '三浦・宮川湾' if '宮川湾' in c['spot'] else '三浦・ビーチ'


def is_binomial(s):
    # 英名の欄に旧学名（「属名 種小名」）が入っている種がある。その場合は英名として出さない
    return bool(re.fullmatch(r'[A-Z][a-z]+ [a-z]+', s or ''))


def one_line(c):
    # ひとことで答える1行（2026-12-08 SEO毎日の1手）。「〇〇 大きさ」などの小さな疑問に、図鑑の記録だけで答える。
    name, size = c['name_ja'], c['size']
    if size.startswith('卵嚢:'):
        size_txt = f'ひとかたまり（卵嚢）が{size.split(":", 1)[1].strip()}'
    else:
        if name.endswith('（幼魚）'):
            size = size.replace('（幼魚）', '')
        note = ''
        m = re.match(r'(.+?)（(浅場では.+)）$', size)
        if m:
            size, note = m.group(1), f'{m.group(2)}。'
        size_txt = f'大きさは{size}'
    place = '宮川湾' if '宮川湾' in c['spot'] else '三浦のビーチ'
    ss = c['season']
    when = '一年を通して' if set(ss) >= {'春', '夏', '秋', '冬'} else '・'.join(ss) + 'に'
    lead = f'{name}は、{size_txt}' if size.startswith('卵嚢:') else f'{name}の{size_txt}'
    if size.startswith('卵嚢:'):
        note = ''
    return f'{lead}。{note}図鑑の記録では、{place}の水深{c["depth"]}で、{when}見られます。'


def search_copy(c, focus, hero_alt):
    name = c['name_ja']
    title = f'{name}｜{focus}｜三浦 海の学校の生き物図鑑'
    # 記録の目安と、実際の写真に写っている個体の特徴を区別する。
    facts = one_line(c)
    if not focus:
        return f'{name}の大きさと見られる季節｜三浦 海の学校の生き物図鑑', facts
    detail = f'写真は{hero_alt}。'
    return title, facts + detail if len(facts + detail) <= 130 else facts


def _fill_of(c, all_c, n_same):
    idx = {x['id']: i for i, x in enumerate(all_c)}
    me = idx[c['id']]
    if n_same >= 4:
        return []
    return sorted((x for x in all_c if x['category'] != c['category'] and x['spot'] == c['spot']),
                  key=lambda x: (abs(idx[x['id']] - me), idx[x['id']]))[:6 - n_same]


def related(c, all_c):
    """同じ分類の中で輪になるように選ぶ（json の並びで前後3種ずつ・最大6種）。
    どのページも同じ分類の中から同じ数だけ張られる（2026-11-12：張られ方の片寄りをなくす）。
    同じ分類が4種に満たなければ、同じ見られる所の生き物で埋める。"""
    idx = {x['id']: i for i, x in enumerate(all_c)}
    me = idx[c['id']]
    group = [x for x in all_c if x['category'] == c['category']]
    n = len(group)
    pos = next(i for i, x in enumerate(group) if x['id'] == c['id'])
    same = []
    if n - 1 <= 6:
        same = [group[(pos + k) % n] for k in range(1, n)]
    else:
        for k in (1, -1, 2, -2, 3, -3):
            same.append(group[(pos + k) % n])
    fill = _fill_of(c, all_c, len(same))
    # 小さな分類の種から張られたら、こちらからも張り返す（小さな分類の種が張られずに浮かないように）
    have = {x['id'] for x in same + fill} | {c['id']}
    for x in all_c:
        if x['id'] in have or x['category'] == c['category']:
            continue
        n_x = sum(1 for y in all_c if y['category'] == x['category']) - 1
        if any(y['id'] == c['id'] for y in _fill_of(x, all_c, min(n_x, 6))):
            fill.append(x)
            have.add(x['id'])
    return same, fill


def card(x):
    f = x['photos'][0]['file']
    return f'''          <a class="card sl-card" href="/sea-life/{x['id']}/">
            <span class="card__img"><img src="{thumb(f)}" alt="{esc(x['name_ja'])}の写真" width="480" height="360" loading="lazy" decoding="async"></span>
            <span class="tag">{esc(x['category'])}</span>
            <h3>{esc(x['name_ja'])}<small lang="la">{esc(x['name_sci'])}</small></h3>
          </a>'''


def grow_section(c, all_c):
    g = GROW.get(c['id'])
    if not g:
        return ''

    def top(v):
        return max(v) if isinstance(v, list) else v

    def label(k):
        v = k['size_cm']
        return '〜'.join(str(x) for x in v) + 'cm' if isinstance(v, list) else f'{k.get("size_note", "")}約{v}cm'
    y, a = g['young'], g['adult']
    bars = ''
    if y.get('size_cm') and a.get('size_cm'):
        big = top(a['size_cm'])
        row = '\n'.join(
            f'          <li><b>{esc(k["label"])}</b><span class="sl-bar" aria-hidden="true"><i style="width:{max(2, round(top(k["size_cm"]) / big * 100))}%"></i></span><span>{label(k)}</span></li>'
            for k in (y, a))
        bars = f'''        <ul class="sl-bars">
{row}
        </ul>
'''
    why = f'        <p class="sl-grow__why">{esc(g["why"])}</p>\n' if g.get('why') else ''
    src = '・'.join(f'<a href="{esc(x["url"])}" target="_blank" rel="noopener">{esc(x["name"])}</a>' for x in g['src'])
    names = {x['id']: x['name_ja'] for x in all_c}
    others = ''.join(f'<a href="/sea-life/{i}/#grow">{esc(re.sub("（幼魚）", "", names[i]))}</a>' for i in GROW if i != c['id'])
    return f'''
    <!-- ============================================================
         GROW — 大人になると、どう変わる？（tools/sealife-grow.json）
         ============================================================ -->
    <section id="grow" class="sec sec--soft" aria-labelledby="grow-title">
      <div class="h-wrap">
        <div class="sec-head">
          <span class="h-label">Grow up <small>子どもと大人</small></span>
          <h2 id="grow-title" class="h-title">{g['q_html'] if g.get('q_html') else esc(g['q'])}</h2>
        </div>
        <div class="grid grid--2">
          <div class="card sl-tip"><span class="tag">{esc(y['label'])}</span><p>{esc(y['text'])}</p></div>
          <div class="card sl-tip"><span class="tag">{esc(a['label'])}</span><p>{esc(a['text'])}</p></div>
        </div>
{bars}{why}        <p class="sl-note">大人の姿の出どころ：{src}（2026年12月に確認）</p>
        <p class="sl-grow__more"><b>ほかの魚の、子どもと大人：</b>{others}</p>
      </div>
    </section>
'''


def egg_calendar(k):
    """産む時期・かえる時期の帯の図（SVG）。横の位置は「最初の月からの月数」（下旬の始まり＝2/3）。"""
    n = k['last'] - k['first'] + 1
    w = 332 / n

    def x(v):
        return round(4 + v * w, 1)
    o = [f'<svg viewBox="0 0 340 196" role="img" aria-label="{esc(k["alt"])}" style="display:block;width:100%;height:auto;max-width:460px" font-size="17.5" fill="#23424C">']
    for i in range(n):
        o.append(f'<text x="{x(i + .5)}" y="16" text-anchor="middle" font-weight="700">{k["first"] + i}月</text>')
        if i:
            o.append(f'<path d="M{x(i)} 24V190" stroke="#D5E5EA"/>')
    y = 42
    for name, a, b, c, d in k['rows']:
        o.append(f'<text x="4" y="{y}" font-weight="700">{esc(name)}</text>')
        o.append(f'<rect x="{x(a)}" y="{y + 7}" width="{round(x(b) - x(a), 1)}" height="16" rx="8" fill="#BFE3E0"/>')
        o.append(f'<rect x="{x(c)}" y="{y + 7}" width="{round(x(d) - x(c), 1)}" height="16" rx="8" fill="#0F766E"/>')
        y += 54
    o.append(f'<text x="4" y="{y}" font-weight="700">三浦で見た日</text>')
    for label, v, side in k['dots']:
        o.append(f'<circle cx="{x(v)}" cy="{y + 22}" r="7" fill="#D12F6A"/>')
        o.append(f'<text x="{round(x(v) + (12 if side == "start" else -12), 1)}" y="{y + 27}" text-anchor="{side}">{esc(label)}</text>')
    return ''.join(o) + '</svg>'


def egg_section(c):
    g = EGG.get(c['id'])
    if not g:
        return ''
    cards = '\n'.join(f'          <div class="card sl-tip"><span class="tag">{esc(t)}</span><p>{esc(p)}</p></div>' for t, p in g['cards'])
    k, ph = g['calendar'], g['photo']
    src = '・'.join(f'<a href="{esc(u)}" target="_blank" rel="noopener">{esc(n)}</a>' for n, u in g['src'])
    return f'''
    <!-- ============================================================
         EGG — どこにある？何日でかえる？（tools/sealife-egg.json）
         ============================================================ -->
    <section id="egg" class="sec sec--soft" aria-labelledby="egg-title">
      <div class="h-wrap">
        <div class="sec-head">
          <span class="h-label">Eggs <small>卵のこと</small></span>
          <h2 id="egg-title" class="h-title">{g['title_html']}</h2>
        </div>
        <div class="grid grid--3">
{cards}
        </div>
        <div class="grid grid--2 mt-1">
          <div class="card">
            <h3>{esc(k['title'])}</h3>
            {egg_calendar(k)}
            <p class="sl-note">{esc(k['note'])}</p>
          </div>
          <figure class="sl-photo"><img src="{ph['src']}" alt="{esc(ph['alt'])}" width="{ph['w']}" height="{ph['h']}" loading="lazy" decoding="async"><figcaption>{esc(ph['cap'])}</figcaption></figure>
        </div>
        <p class="sl-grow__why">{g['after_html']}</p>
        <p class="sl-note">出どころ：{src}（{esc(g['checked'])}に確認）</p>
      </div>
    </section>
'''


MONTHS = {'春': [3, 4, 5], '夏': [6, 7, 8], '秋': [9, 10, 11], '冬': [12, 1, 2]}


def card_days(c, msg):
    """途中の「行けそうな日に、丸を。」の札（fuda.py）。季節は creatures.json の season。
    いまの季節に見られない種は、札の中に「いまは、ほかの生き物の季節です。」が出る（js/shiori-fuda.js）"""
    s = c['season']
    when = '一年中' if len(s) == 4 else '・'.join(s)
    d = {'to': 'fun', 'name': esc(c['name_ja']), 'q': f'{esc(c["name_ja"])}が見られるのは、<span class="nw">{when}。</span>',
         's': '図鑑の記録です。会えるかは、その日の海しだい。',
         'line': ['会えそうな日をLINEで聞く', msg], 'more': [['カードがまだの方・はじめての方', '#go']]}
    if len(s) < 4:
        d['months'] = [m for k in s for m in MONTHS[k]]
    return fuda.fuda(d)


def build_one(c, all_c, posts):
    cid = c['id']
    name = c['name_ja']
    path = f'sea-life/{cid}/'
    url = f'{BASE}/{path}'
    boat = '宮川湾' in c['spot']
    # 図鑑の「ビーチポイント」には過去の撮影地もある。今の案内先と撮影地を区別する。
    point = '/diving-point/miyagawa-bay/' if boat else '/diving-point/jogashima-kajinohama/'
    point_name = '宮川湾のボート' if boat else '城ヶ島・梶の浜のビーチ'
    plan = '宮川湾ボート2本・器材持参¥19,800' if boat else '城ヶ島ビーチ2本・器材持参¥13,200'
    rental = '宮川湾ボート2本は¥25,300（乗船料込み）' if boat else '城ヶ島ビーチ2本は¥18,700'
    notes = PHOTO_NOTES.get(cid, {})
    focus = notes.get('focus', '')
    photos = []
    for i, p in enumerate(c['photos'], start=1):
        w, h = make_webp(p['file'])
        fallback = f'{name}（{i}枚目）' if len(c['photos']) > 1 else name
        photos.append({'src': '/image/fish/web/' + web_name(p['file']), 'w': w, 'h': h,
                       'alt': notes.get('photos', {}).get(p['file'], fallback),
                       'credit': p.get('credit', '')})
    hero = photos[0]
    title, desc = search_copy(c, focus, hero['alt'])
    hits = blog_hits(c, posts)
    same, fill = related(c, all_c)
    topic = f'図鑑の「{name}」を見ました。'
    msg = topic + '三浦で見られる季節や場所について相談したいです。'

    # ---- 構造化データ
    images = []
    for i, ph in enumerate(photos, start=1):
        images.append({'@type': 'ImageObject', '@id': f'{url}#photo-{i}', 'contentUrl': BASE + ph['src'],
                       'url': BASE + ph['src'], 'name': f'{name}（{i}枚目）' if len(photos) > 1 else name,
                       'width': ph['w'], 'height': ph['h'], 'caption': ph['alt']})
    show_en = bool(c['name_en']) and c['name_en'] != c['name_sci'] and not is_binomial(c['name_en'])
    alt_names = [c['name_sci']] + ([c['name_en']] if show_en else [])
    graph = [
        {'@type': 'WebPage', '@id': url + '#webpage', 'url': url, 'name': title, 'description': desc,
         'isPartOf': {'@id': BASE + '/#website'}, 'inLanguage': 'ja', 'breadcrumb': {'@id': url + '#breadcrumb'},
         'dateModified': max(GROW_MODIFIED if cid in GROW else '', MODIFIED, MODIFIED_ONE.get(cid, ''), EGG.get(cid, {}).get('modified', '')), 'primaryImageOfPage': {'@id': url + '#photo-1'},
         'image': [{'@id': f'{url}#photo-{i}'} for i in range(1, len(photos) + 1)],
         'about': {'@type': 'Thing', 'name': name, 'alternateName': alt_names if len(alt_names) > 1 else alt_names[0]},
         'publisher': {'@id': BASE + '/#org'}},
        {'@type': 'BreadcrumbList', '@id': url + '#breadcrumb', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'ホーム', 'item': BASE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': '海の生き物図鑑', 'item': BASE + '/sea-life/'},
            {'@type': 'ListItem', 'position': 3, 'name': name, 'item': url}]},
    ] + images
    ld = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False, indent=2)

    m = {
        'path': path, 'title': title, 'desc': desc, 'from': 'sea-life-page', 'og': hero['src'],
        'ogAlt': hero['alt'], 'ogTitle': title,
        'ogType': 'article',
        '_ld': '\n'.join('  ' + l for l in ld.split('\n')),
        'extraHead': (f'  <link rel="preload" as="image" href="{hero["src"]}" fetchpriority="high">\n'
                      f'  <link rel="stylesheet" href="/css/sea-life.css?v={SL_CSS_V}">'),
        'ask': {'title': f'{esc(name)}に、<span class="nw">会いに行く日を相談。</span>',
                'lead': '会える場所や季節の目安、ビーチとボートのどちらがいいか。質問だけでも大丈夫です。',
                'msg': msg},
    }
    out = B.head(m)
    out = out.replace('<meta property="og:image:width" content="1200">', f'<meta property="og:image:width" content="{hero["w"]}">')
    out = out.replace('<meta property="og:image:height" content="630">', f'<meta property="og:image:height" content="{hero["h"]}">')
    out += '\n<body class="sub sl-page">\n  <a class="skip" href="#main">本文へスキップ</a>\n\n'
    out += '  <!-- アイコン（Font Awesome を読み込まず、使う分だけインラインで持つ） -->\n' + B.SPRITE + '\n'
    out += B.header('sea-life', '#contact').replace('{FROM}', m['from'])

    seasons = '・'.join(c['season'])
    # めずらしさ（creatures.json の rarity：1＝よく見る 〜 5＝めったに会えない。一覧のカードの星と同じ）
    r = c.get('rarity')
    rarity_row = (f'<tr><th scope="row">めずらしさ</th><td><span role="img" aria-label="5段階の{r}" style="color:#C98A00;letter-spacing:-1px">'
                  f'{"★" * r}{"☆" * (5 - r)}</span> <small>三浦の海での目安（★が多いほど、会える機会が少ない）</small></td></tr>'
                  if isinstance(r, int) and 1 <= r <= 5 else '')
    fam_row = f'<tr><th scope="row">科</th><td>{esc(c["family"])}</td></tr>' if c.get('family') else ''
    en_row = (f'<tr><th scope="row">英名</th><td>{esc(c["name_en"])}</td></tr>'
              if show_en else '')
    figs = []
    for i, ph in enumerate(photos[1:], start=1):  # 1枚目はヒーロー。ここは2枚目から
        lazy = ' loading="lazy"'
        cap = f'<figcaption>撮影：{esc(ph["credit"])}</figcaption>' if ph['credit'] else ''
        figs.append(f'          <figure class="sl-photo"><img src="{ph["src"]}" alt="{esc(ph["alt"])}" width="{ph["w"]}" height="{ph["h"]}"{lazy} decoding="async">{cap}</figure>')

    photos_block = (f'''          <div class="sl-photos">
{chr(10).join(figs)}
          </div>
''' if figs else '')
    caption = f'<figcaption>{esc(focus)}</figcaption>' if focus else ''
    body = f'''
  <main id="main">

    <!-- ============================================================
         HERO（sea-life/creatures.json から build_sealife.py が作る。手で直さない）
         ============================================================ -->
    <section class="sl-head" aria-labelledby="page-title" data-ask-topic="{esc(topic)}">
      <div class="sl-head__band">
        <div class="sl-head__in">
          <nav class="crumbs" aria-label="パンくずリスト">
            <ol><li><a href="/">ホーム</a></li><li><a href="/sea-life/">海の生き物図鑑</a></li><li aria-current="page">{esc(name)}</li></ol>
          </nav>
          <p class="sl-head__book">三浦の海の生き物図鑑</p>
          <h1 id="page-title"{' class="is-long"' if len(name) >= 10 else ''}>{esc(name)}<small lang="la" class="sl-sci">{esc(c['name_sci'])}</small></h1>
          <p class="sl-head__tags"><span>{esc(c['category'])}</span><span>{esc(place_tag(c))}</span></p>
        </div>
      </div>
      <div class="sl-head__body">
        <figure class="sl-head__photo"><img src="{hero['src']}" alt="{esc(hero['alt'])}" width="{hero['w']}" height="{hero['h']}" fetchpriority="high" decoding="async">{caption}</figure>
        <div class="sl-head__text">
          <p class="sl-head__lead" style="margin-bottom:.6rem"><b>ひとことで：</b>{esc(one_line(c))}</p>
          <p class="sl-head__lead">{esc(c['description'])}</p>
{'          <a class="sl-head__go" href="#grow">子どもと大人のちがい ↓</a>' + chr(10) if cid in GROW else ''}{'          <a class="sl-head__go" href="#egg">' + esc(EGG[cid]['go']) + '</a>' + chr(10) if cid in EGG else ''}          <a class="sl-head__go" href="#about">図鑑の記録と見つけ方 ↓</a>
          <a class="sl-head__go" href="#go">三浦で潜るコースと料金 ↓</a>
        </div>
      </div>
    </section>
{grow_section(c, all_c)}{egg_section(c)}
    <!-- ============================================================
         FACTS — 図鑑の記録（2枚目からの写真）
         ============================================================ -->
    <section id="about" class="sec" aria-labelledby="about-title">
      <div class="h-wrap">
        <div class="sl-about{' sl-about--photos' if len(photos) > 1 else ''}">
{photos_block}          <div class="sl-facts">
            <h2 id="about-title" class="h-title">{esc(name)}の<span class="nw">図鑑の記録</span></h2>
            <table class="tbl tbl--compact sl-tbl">
              <caption class="sr-only">{esc(name)}の分類・大きさ・水深・季節・見られる所</caption>
              <tbody>
                <tr><th scope="row">分類</th><td>{esc(c['category'])}</td></tr>
                {fam_row}
                <tr><th scope="row">学名</th><td><i lang="la">{esc(c['name_sci'])}</i></td></tr>
                {en_row}
                <tr><th scope="row">大きさ</th><td>{esc(c['size'])}</td></tr>
                <tr><th scope="row">水深</th><td>{esc(c['depth'])}</td></tr>
                <tr><th scope="row">季節</th><td>{esc(seasons)}</td></tr>
                {rarity_row}
                <tr><th scope="row">見られる所</th><td>{esc(c['spot'])}</td></tr>
              </tbody>
            </table>
            <p class="sl-note">三浦 海の学校のダイビングで撮った写真と、潜って見てきた記録です。会えるかどうかは、その日の海しだいです。</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ============================================================
         TIPS — 見つけ方のコツ・ログに書くなら
         ============================================================ -->
    <section id="tips" class="sec sec--soft" aria-labelledby="tips-title">
      <div class="h-wrap">
        <div class="sec-head">
          <span class="h-label">How to find <small>見つけ方</small></span>
          <h2 id="tips-title" class="h-title">{esc(name)}の、<span class="nw">見つけ方のコツは？</span></h2>
        </div>
        <div class="grid grid--2">
          <div class="card sl-tip">
            <span class="tag">見つけ方のコツ</span>
            <p>{esc(c['beginner_tips'])}</p>
          </div>
          <div class="card sl-tip">
            <span class="tag">ログに書くなら</span>
            <p>{esc(c['log_point'])}</p>
          </div>
        </div>
{card_days(c, msg)}      </div>
    </section>
'''
    if hits:
        def li(h):
            d = h['date']
            dlabel = f'{int(d[:4])}年{int(d[5:7])}月{int(d[8:10])}日' if re.match(r'\d{4}-\d\d-\d\d', d) else d
            return f'''          <li><a href="{esc(h['url'])}"><time datetime="{esc(d)}">{dlabel}</time><b>{esc(h['title'])}</b><small>{esc(h['snip'])}</small></a></li>'''
        shown = [li(h) for h in hits[:SHOW_BLOG]]
        rest = [li(h) for h in hits[SHOW_BLOG:MAX_BLOG]]
        rest_block = ''
        if rest:
            rest_block = f'''        <details class="sl-blog-more">
          <summary>ほかに{len(rest)}本</summary>
          <ul class="sl-blog">
{chr(10).join(rest)}
          </ul>
        </details>
'''
        more = (f'<p class="sl-more">ほかにも {len(hits) - MAX_BLOG} 本の記事に出てきます。'
                f'<a href="/blog/">ブログの一覧へ</a></p>' if len(hits) > MAX_BLOG else '')
        body += f'''
    <!-- ============================================================
         BLOG — 名前が出てくる記事（sealife-mentions.json の照合）
         ============================================================ -->
    <section id="blog" class="sec" aria-labelledby="blog-title">
      <div class="h-wrap">
        <div class="sec-head">
          <span class="h-label">Our log <small>名前が出てくる記事</small></span>
          <h2 id="blog-title" class="h-title">{esc(name)}の名前が出てくる、<span class="nw">三浦 海の学校のブログ</span></h2>
          <p class="h-lead">ダイビングの日の記録や海の話の中に、{esc(name)}が出てくる記事です。新しい順に並べています。</p>
        </div>
        <ul class="sl-blog">
{chr(10).join(shown)}
        </ul>
{rest_block}        {more}
      </div>
    </section>
'''
    rel_cards = [card(x) for x in same]
    fill_cards = [card(x) for x in fill]
    head_same = f'同じ{esc(c["category"])}の<span class="nw">生き物</span>' if same else ''
    body += f'''
    <!-- ============================================================
         SAME — 同じ分類の生き物
         ============================================================ -->
    <section id="same" class="sec sec--soft" aria-labelledby="same-title">
      <div class="h-wrap">
        <div class="sec-head">
          <span class="h-label">More <small>ほかの生き物</small></span>
          <h2 id="same-title" class="h-title">{head_same if same else '同じ場所で見られる<span class="nw">生き物</span>'}</h2>
        </div>
        <div class="grid grid--3 sl-cards">
{chr(10).join(rel_cards if same else fill_cards)}
        </div>
'''
    if same and fill:
        body += f'''        <h3 class="sl-sub">同じ所（{esc(c['spot'])}）で見られる生き物</h3>
        <div class="grid grid--3 sl-cards">
{chr(10).join(fill_cards)}
        </div>
'''
    if c['category'] == 'ウミウシ' or c['id'] in UMIUSHI_FINDER_EXTRA:
        body += '''        <p class="sl-back"><a class="link-arrow" href="/sea-life/umiushi/">ウミウシを色と形で探す</a></p>
'''
    if c['id'] in DOKU_IDS:
        body += '''        <p class="sl-back"><a class="link-arrow" href="/sea-life/doku/">三浦の海の、毒のある生き物・ない生き物</a></p>
'''
    if c['id'] in MITAME_IDS:
        body += '''        <p class="sl-back"><a class="link-arrow" href="/sea-life/mitame/">名前のわからない生き物を、見た目で探す</a></p>
'''
    body += f'''        <p class="sl-back"><a class="link-arrow" href="/sea-life/#sealife-index">図鑑の{len(all_c)}種の名前の一覧へ</a></p>
      </div>
    </section>

    <!-- ============================================================
         GO — この海で潜るには
         ============================================================ -->
    <section id="go" class="sec" aria-labelledby="go-title">
      <div class="h-wrap">
        <div class="sec-head">
          <span class="h-label">Diving <small>会いに行く</small></span>
          <h2 id="go-title" class="h-title">この海で、<span class="nw">潜るには？</span></h2>
          <p class="h-lead">{esc(name)}を探してみたい方は、潜った経験と希望の時期をお知らせください。出会える生き物は季節や海況によって変わります。</p>
          <p class="mt-1"><a class="link-arrow" href="{point}">{point_name}のポイントマップを見る</a></p>
        </div>
        <div class="grid grid--3">
          <a class="card" href="/license/">
            <span class="tag">自分で生き物を探せるようになりたい</span>
            <h3>ライセンス取得<small>実技最短2日・総額¥64,900</small></h3>
            <span class="go">初日のプールと海の講習を見る</span>
          </a>
          <a class="card" href="/refresh/">
            <span class="tag">久しぶりの海で基本を復習したい</span>
            <h3>リフレッシュ<small>基本の復習と海で1本・器材持参¥19,800</small></h3>
            <span class="go">復習する内容を見る</span>
          </a>
          <a class="card" href="/fun-diving/">
            <span class="tag">ライセンスを取ったばかりの方も</span>
            <h3>ファンダイビング<small>{plan}</small></h3>
            <span class="go">ビーチとボートの違いを見る</span>
          </a>
        </div>
        <p class="note mt-1">料金はすべて税込です。ライセンス講習は実技2日分のレンタル器材込み。フルレンタルの場合、リフレッシュは¥25,300、{rental}です。</p>
        <p class="sec-foot"><a class="link-arrow" href="/trial-diving/">一度試したい方は半日の体験ダイビングへ</a><a class="link-arrow" href="/sea-conditions/">月別の水温と透明度を見る</a></p>
      </div>
    </section>
'''
    out += body
    out += B.ask(m)
    out += '\n  </main>\n'
    out += B.footer(m)
    # 相談シートを介さないフォームでも、図鑑で見ていた種が分かるようにする。
    for suffix in ('', '-nav', '-bar'):
        base = '/contact/?from=' + m['from'] + suffix
        out = out.replace(base + '#form', base + '&amp;msg=' + quote(msg) + '#form')
    dst = os.path.join(SITE, path, 'index.html')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, 'w', encoding='utf-8') as f:
        f.write(fuda.assets(out))
    return {'id': cid, 'mentions': [{'url': h['url'], 'title': h['title'], 'date': h['date'], 'matched': h['word']} for h in hits],
            'blog': len(hits), 'photos': len(photos), 'related': len(same), 'fill': len(fill)}


# ---------------------------------------------------------------- 一覧ページの静的なリンク一覧
def index_section(all_c):
    groups = {}
    for x in all_c:
        groups.setdefault(x['category'], []).append(x)
    parts = []
    for cat, xs in groups.items():
        links = []
        for x in xs:
            focus = PHOTO_NOTES.get(x['id'], {}).get('focus')
            cue = f'<small>{esc(focus)}</small>' if focus else ''
            links.append(f'            <li><a href="/sea-life/{x["id"]}/">{esc(x["name_ja"])}{cue}</a></li>')
        links = '\n'.join(links)
        parts.append(f'''        <details class="sl-index__group">
          <summary><h3>{esc(cat)}（{len(xs)}種）</h3></summary>
          <ul>
{links}
          </ul>
        </details>''')
    return f'''<!-- sealife:index:start（build_sealife.py が書き換える。手で直さない） -->
    <section id="sealife-index" class="sec sec--tight sl-index" aria-labelledby="sealife-index-title">
      <div class="h-wrap">
        <div class="sec-head">
          <span class="h-label">Index <small>名前の一覧</small></span>
          <h2 id="sealife-index-title" class="h-title">名前の一覧から探す<span class="nw">（{len(all_c)}種）</span></h2>
          <p class="h-lead">分類を開くと、名前と見どころが並びます。気になる生き物を選ぶと、写真や大きさ、三浦で見られる季節が分かります。</p>
        </div>
        <div class="sl-index__grid">
{chr(10).join(parts)}
        </div>
      </div>
    </section>
    <!-- sealife:index:end -->'''


def update_index(all_c):
    p = os.path.join(SITE, 'sea-life', 'index.html')
    s = open(p, encoding='utf-8').read()
    sec = index_section(all_c)
    # いったん外して、ファン・体験の入口と読み物（section.about）の後ろ＝相談の帯の前に置く
    s = re.sub(r'\n*    <!-- sealife:index:start.*?<!-- sealife:index:end -->\n*', '\n\n', s, flags=re.S)
    mm = re.search(r'<section class="about".*?</section>\n', s, flags=re.S)
    assert mm, '一覧ページに差し込む位置（section.about）が見つかりません'
    s = s[:mm.end()] + '\n    ' + sec + '\n' + s[mm.end():]
    # JS の図鑑のモーダルの「くわしく見る」を、ページの無い種には出さない
    s = re.sub(r'var NO_PAGE = \[[^\]]*\]; // sealife:nopage', lambda _: 'var NO_PAGE = ' + json.dumps(EXCLUDE) + '; // sealife:nopage', s)
    link = '<link rel="stylesheet" href="/css/sea-life.css?v=' + SL_CSS_V + '">'
    s = re.sub(r'\n  <link rel="stylesheet" href="/css/sea-life\.css\?v=[^"]*">', '', s)
    s = re.sub(r'(<link rel="stylesheet" href="/css/page\.css\?v=[^"]*">)', lambda mm: mm.group(1) + '\n  ' + link, s, count=1)
    open(p, 'w', encoding='utf-8').write(s)


def main():
    all_c = [c for c in json.load(open(os.path.join(SITE, 'sea-life', 'creatures.json'), encoding='utf-8'))
             if c['id'] not in EXCLUDE]
    posts = {}
    if os.path.exists(BLOG_CACHE):
        posts = json.load(open(BLOG_CACHE, encoding='utf-8')).get('posts', {})
    else:
        print('注意：ブログの控え', BLOG_CACHE, 'が無いので「出てくる記事」は空です（先に sealife_blog.py を）')
        sys.exit(1)
    ids = sys.argv[1:]
    res = [build_one(c, all_c, posts) for c in all_c if not ids or c['id'] in ids]
    if not ids:
        update_index(all_c)
        # creatures.json から消えた種のページは残さない（作った覚えのあるページだけ消す）
        live = {c['id'] for c in all_c}
        root = os.path.join(SITE, 'sea-life')
        for d in sorted(os.listdir(root)):
            f = os.path.join(root, d, 'index.html')
            if os.path.isdir(os.path.join(root, d)) and d not in live and d not in NOT_SPECIES and os.path.exists(f) \
                    and 'build_sealife.py が作る' in open(f, encoding='utf-8').read():
                os.remove(f)
                if not os.listdir(os.path.join(root, d)):
                    os.rmdir(os.path.join(root, d))
                print('消した（creatures.json に無い・EXCLUDE）', f)
    nb = sum(1 for r in res if r['blog'])
    print(f'作ったページ {len(res)}・ブログに出てくる種 {nb}・出てこない種 {len(res) - nb}・写真1枚の種 {sum(1 for r in res if r["photos"] == 1)}')
    if not ids:
        ment = {'note': 'build_sealife.py が書く。種ごとにブログで名前が出てくる記事（本文は ~/Documents/海学HP.php/.agents/seo/data/sealife/blog-cache.json・git の外）。',
                'posts_checked': len(posts), 'species': {r['id']: r['mentions'] for r in res}}
        json.dump(ment, open(MENTIONS, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        summ = [{k: v for k, v in r.items() if k != 'mentions'} for r in res]
        json.dump(summ, open(os.path.join(HERE, 'sealife-build-summary.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
