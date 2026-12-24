#!/usr/bin/env python3
"""busy.py 2027-01-10 2027-01-12 …   予約が入っている日を入れかえて、しおりとフォームの7ページを作り直す。
引数は「きょうから先の、予約が入っている日」全部。無い日は消える（予約が無くなれば、札にまた出る）。1日も無い時は none。
日付だけを受けとる。お客様の名前・コース・人数は書かない（公開のリポジトリ）。"""
import datetime
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
F = os.path.join(os.path.dirname(HERE), 'busy-days.txt')
if len(sys.argv) < 2:
    raise SystemExit(__doc__)
days = sorted({datetime.date.fromisoformat(a).isoformat() for a in sys.argv[1:] if a != 'none'})
old = open(F, encoding='utf-8').read().splitlines()
head = [x for x in old if x.startswith('#')]
if [x for x in old if x and not x.startswith('#')] == days:
    raise SystemExit('変わりなし')
open(F, 'w', encoding='utf-8').write('\n'.join(head + days) + '\n')
subprocess.run([sys.executable, os.path.join(HERE, 'build.py'), 'license', 'trial-diving', 'advanced', 'specialty', 'refresh', 'fun-diving', 'contact'], check=True, stdout=subprocess.DEVNULL)
print('入れかえた：' + (' '.join(days) or 'なし'))
