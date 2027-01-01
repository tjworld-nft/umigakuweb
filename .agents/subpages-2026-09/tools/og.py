#!/usr/bin/env python3
"""下層ページのOGP画像（1200x630 JPG）。写真＋左からの暗いグラデーション＋見出し。AIは使わずPILだけ。
使い方: python3 og.py <key> ...   （引数なしなら全部）"""
import os, sys
from PIL import Image, ImageOps, ImageDraw, ImageFont, ImageFilter

SITE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
F = '/System/Library/Fonts/'
W8 = F + 'ヒラギノ角ゴシック W8.ttc'
W6 = F + 'ヒラギノ角ゴシック W6.ttc'
W4 = F + 'ヒラギノ角ゴシック W4.ttc'

# key: (背景, 焦点x(0-1), 焦点y, ラベル, 見出し行, 補足[, 拡大])
# 拡大（省略可・1より大）：写真を少し大きくしてから切り抜く。被写体がまん中にいて文字と重なるとき、焦点xを小さくして右へ寄せる
JOBS = {
    'license': ('image/sub/license-hero-1600.webp', .55, .45, 'PADI Cカード取得講習｜城ヶ島・宮川湾',
                ['神奈川・三浦で、', 'ダイビングライセンスを取る。'], 'オープンウォーター 総額¥64,900（レンタル器材込み）・実技は最短2日'),
    'fun-diving': ('image/sub/fun-hero-1600.webp', .6, .45, 'Cカードをお持ちの方へ｜城ヶ島・宮川湾',
                   ['三浦の海を、', 'もっと潜ろう。'], 'ビーチ2本¥13,200／ボート2本¥19,800〜・少人数制のファンダイビング'),
    'trial-diving': ('image/sub/trial-hero-1600.webp', .5, .5, 'ライセンス不要・10歳から｜城ヶ島',
                     ['はじめての海は、', '体験ダイビングから。'], '¥19,800（レンタル器材込み）・半日・泳げなくても大丈夫'),
    'marine-activity': ('image/sub/snorkel-hero-1600.webp', .55, .5, 'ダイビングの前に、海に顔をつけるところから',
                        ['三浦で、', 'スノーケリング。'], '大人¥7,700／子ども¥5,500（器材・ライフジャケット込み）'),
    'instructor': ('image/sub/instructor-hero-1600.webp', .6, .45, 'PADI COURSE DIRECTOR',
                   ['教えるのは、', 'インストラクターを育てる人。'], '三浦 海の学校 代表 吉田 哲司｜1997年から講習ひとすじ'),
    'beginner-guide': ('image/sub/beginner-hero-1600.webp', .6, .5, 'ダイビング初心者ガイド',
                       ['体験とライセンス、', 'どっちから？'], '費用・日数・持ち物・泳げない不安まで、申し込む前に知りたいこと'),
    'contact': ('image/sub/contact-hero-1600.webp', .65, .45, '予約・お問い合わせ',
                ['まずは、LINEで', '聞いてみる。'], '空き日程・コース選び・泳げない不安——質問だけでも大丈夫です'),
    'sea-life': ('image/sub/nudi-pink-960.webp', .5, .5, '城ヶ島・宮川湾で出会える生き物',
                 ['三浦の海の', '生き物図鑑'], 'ウミウシ・魚・エビ・カニ——実際に撮った写真で'),
    'tokyo-diving-license': ('image/sub/tokyo-hero-1600.webp', .6, .5, '東京から日帰りで｜品川から京急で約70分',
                             ['東京から、', 'ダイビングライセンスを。'], 'PADIオープンウォーター 総額¥64,900・三崎口駅から無料送迎'),
    'yokohama-diving-license': ('image/sub/yokohama-hero-1600.webp', .6, .5, '横浜から京急で約55分',
                                ['横浜から、', 'ダイビングライセンスを。'], 'PADIオープンウォーター 総額¥64,900・三崎口駅から無料送迎'),
    'kanagawa-diving-license': ('image/sub/kanagawa-hero-1600.webp', .62, .5, '神奈川でスクールを選ぶ前に',
                                ['神奈川で、', 'ダイビングライセンスを取るなら。'], '少人数制・総額表示・PADIコースディレクターの講習'),
    'yokosuka-diving': ('image/sub/yokosuka-hero-1600.webp', .6, .5, '横須賀から京急で近い三浦の海',
                        ['横須賀から、', '三浦の海へ。'], '体験・ライセンス・ファンダイビング｜京急久里浜から約11分'),
    'mydry': ('image/mydry/mydry-og-src-1600.webp', .6, .4, 'ドライスーツのご注文特典｜12月31日のご注文まで',
              ['冬の海を、', '自分の一着で。'], 'マイドライ割：ドライスーツを作ると、ドライSP講習が半額（¥13,750）'),
    'kajinohama': ('image/sub/trial-hero-1600.webp', .55, .5, '城ヶ島・梶の浜ビーチ',
                   ['階段から入る、', '城ヶ島のビーチ。'], 'ビーチダイビング講習・体験ダイビングのポイント紹介'),
    'advanced': ('image/sub/advanced-hero-1600.webp', .6, .45, 'PADIアドバンスド・オープンウォーター｜城ヶ島・宮川湾',
                 ['神奈川・三浦で、', 'アドバンスを取る。'], '2日・5ダイブで最大30mへ｜総額¥70,800（レンタル器材・乗船料込み）'),
    'refresh': ('image/sub/refresh-hero-1600.webp', .6, .45, 'ブランクダイバーの方へ｜城ヶ島',
                ['何年ぶりでも、', 'また海へ。'], 'リフレッシュダイビング ¥19,800｜器材の確認から、浅場でスキルを思い出して海へ'),
    'specialty': ('image/sub/specialty-hero-1600.webp', .62, .45, 'PADIスペシャルティ・コース｜城ヶ島・宮川湾',
                  ['好きな海を、', 'もっと深く。'], 'ドライスーツ・中性浮力・ナイト・ディープほか12コース｜レスキュー・プロまで'),
    'miyagawa-bay': ('image/sub/miyagawa-hero-1600.webp', .6, .45, '宮川湾のボートダイビングポイント｜神奈川・三浦',
                     ['港から5分の、', '生き物の海。'], 'カサゴ根・トビ根の手描きマップ｜ボート2本¥19,800（乗船料込み）'),
    'fuyu-skill': ('image/fuyu-skill/fuyu-skill-og-src-1600.webp', .55, .5, 'スペシャルティの冬の特典｜新規受付は12月27日（日）まで',
                   ['一年でいちばん青い海で、', 'ひとつずつ上手くなる。'], '冬スキル割：5つ受けたら、6つ目の講習料から最大¥27,500引き（税込）'),
    'gear': ('image/gear/gear-hero-a-1600.webp', .62, .4, '',
             ['ダイビング器材は、', '続けたくなってから。'], '選び方と購入相談｜取り扱い8社｜神奈川・三浦'),
    'c-card': ('image/sub/ccard-hero-1600.webp', .5, .4, 'ダイビングライセンス（Cカード）の基本',
               ['Cカード', 'とは？'], '国の免許ではない「認定証」｜有効期限なし・再発行・何歳から'),
    'sea-conditions': ('image/sub/seacond-hero-1600.webp', .6, .45, '城ヶ島・宮川湾｜月別の目安',
                       ['三浦の海は、', '何度？'], '月別の水温・透明度・着るもの'),
    'padi': ('image/sub/padi-hero-1600.webp', .72, .45, 'PADIのしくみ｜コースの順番とランク',
             ['PADIとは？', 'コースの順番を、1枚の図で。'], '体験からプロまで・年齢と深さの条件｜PADIコースディレクターの講習'),
    'glossary': ('image/sub/miyagawa-hero-1600.webp', .72, .45, 'はじめての人のための69語｜図つき',
                 ['講習の前に知っておく、', 'ダイビング用語集。'], '中性浮力・耳抜き・残圧・安全停止・BCD・ドライスーツ…場面の順にやさしく'),
    'kaisuken': ('image/kaisuken/kaisuken-og-src-1600.webp', .5, .5, 'ファンダイビングの回数券｜期限1年',
                 ['次の海を、', '先に持っておく。'], '海の回数券：ビーチ2本が、1回 ¥12,000 から'),
    'diving-depth': ('image/sub/fun-hero-1600.webp', .55, .4, '深さの基礎知識｜水圧・色・空気',
                     ['ダイビングは、', '何メートルまで潜れる？'], '18m・30m・40m｜深さで変わることを1枚の図で'),
    'tokyo-bay': ('image/tokyo-bay/hero-1080.webp', .55, .5, '海の読みもの｜東京湾と相模湾',
                  ['東京湾の深さは、', '何メートル？'], '湾の中は約20m・出口の谷は約800m・相模湾の沖は約1,600m'),
    'sagami-bay': ('image/sagami-bay/map-wide-1200.webp', .5, .42, '海の読みもの｜範囲の地図と深さ',
                   ['相模湾は、', 'どこからどこまで？'], '城ヶ島と真鶴岬の線より北｜平均 約480m・最深 約1,300m'),
    'flying-after-diving': ('image/sub/seacond-hero-1600.webp', .1, .45, '旅行の前に知っておくこと｜DANの指針',
                            ['ダイビングのあと、', '飛行機は何時間あける？'], '1本なら最低12時間・何本も何日もなら最低18時間', 1.5),
    'logbook': ('image/sub/ccard-hero-1600.webp', .2, .4, 'Cカードを取ったら｜書き方と無料の用紙',
                ['ダイビングのログ、', '何を書く？'], '書く欄と記入例・A4で印刷できるログ用紙（無料）', 1.45),
    'glasses-contacts': ('image/sub/refresh-hero-1600.webp', .3, .45, '目が悪い方へ｜度付きマスク・コンタクト',
                         ['メガネ・コンタクトでも、', 'ダイビングはできる？'], '度付きレンズのマスク・コンタクトのまま・裸眼の3つの方法'),
    'pool-lesson': ('image/pool-lesson/04-mask.webp', 0, .3, 'はじめての講習｜1日目の午前',
                    ['プール講習では、', '何をする？'], '海の前に練習する7つのことを、絵で順番に', 1.35),
    'gear-names': ('image/gear/gear-hero-c-1600.webp', .5, .55, 'はじめての方へ｜絵で見る11この一覧',
                   ['ダイビングの器材、', '名前と役割。'], 'レギュレーター・オクトパス・BCD・残圧計…絵の番号を押して見る'),
    'umiushi': ('image/fish/web/ao-umiushi.webp', .6, .5, '三浦の海の生き物図鑑',
                ['ウミウシを、', '色と形で探す。'], 'うさぎみたい・青・緑・白・図鑑の写真19種'),
    'sea-life-doku': ('image/fish/web/minokasago.webp', .3, .5, '三浦の海の生き物図鑑',
                      ['毒のある生き物、', 'ない生き物。'], '毒はどこ？ まちがえやすいのは？ 図鑑の写真10種で'),
    'sea-life-mitame': ('image/fish/web/kagokakidai.webp', 0, 0, '三浦の海の生き物図鑑',
                        ['海の生き物を、', '見た目で探す。'], '黄色と黒のしま・おちょぼ口・海ムカデ', 1.47),
}


def cover(im, w, h, fx, fy, zoom=1):
    iw, ih = im.size
    s = max(w / iw, h / ih) * zoom
    im = im.resize((int(iw * s + .5), int(ih * s + .5)), Image.LANCZOS)
    iw, ih = im.size
    x = int(min(max(0, fx * iw - w / 2), iw - w)); y = int(min(max(0, fy * ih - h / 2), ih - h))
    return im.crop((x, y, x + w, y + h))


def make(key):
    src, fx, fy, label, lines, sub, *rest = JOBS[key]
    zoom = rest[0] if rest else 1
    W, H = 1200, 630
    im = cover(ImageOps.exif_transpose(Image.open(os.path.join(SITE, src))).convert('RGB'), W, H, fx, fy, zoom)
    # 左から暗く（文字の下地）
    grad = Image.new('L', (W, H))
    gd = ImageDraw.Draw(grad)
    for x in range(W):
        a = max(0, 1 - x / (W * .78)) ** 1.25
        gd.line([(x, 0), (x, H)], fill=int(225 * a))
    dark = Image.new('RGB', (W, H), (4, 38, 58))
    im = Image.composite(dark, im, grad)
    # 下端も少し
    grad2 = Image.new('L', (W, H)); g2 = ImageDraw.Draw(grad2)
    for y in range(H):
        g2.line([(0, y), (W, y)], fill=int(150 * max(0, (y - H * .55) / (H * .45)) ** 1.5))
    im = Image.composite(dark, im, grad2)
    d = ImageDraw.Draw(im)
    x = 72
    f_label = ImageFont.truetype(W6, 26)
    f_title = ImageFont.truetype(W8, 64 if max(len(l) for l in lines) <= 12 else 56)
    f_sub = ImageFont.truetype(W6, 25)
    f_brand = ImageFont.truetype(W8, 30)
    # ブランド
    d.text((x, 62), '三浦 海の学校', font=f_brand, fill=(255, 255, 255))
    d.line([(x, 112), (x + 60, 112)], fill=(159, 232, 225), width=4)
    # ラベル
    y = 250 - 40 * (len(lines) - 2)
    d.text((x, y - 58), label, font=f_label, fill=(159, 232, 225))
    for ln in lines:
        d.text((x + 2, y + 3), ln, font=f_title, fill=(0, 20, 30))
        d.text((x, y), ln, font=f_title, fill=(255, 255, 255))
        y += f_title.size + 18
    d.text((x, y + 18), sub, font=f_sub, fill=(233, 246, 250))
    d.text((x, H - 58), 'miura-diving.com', font=ImageFont.truetype(W4, 22), fill=(200, 225, 232))
    out = os.path.join(SITE, 'image', f'og-{key}.jpg')
    im.save(out, quality=86, optimize=True, progressive=True)
    print(out, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    for k in (sys.argv[1:] or JOBS):
        make(k)
