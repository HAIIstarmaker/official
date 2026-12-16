"""把 圖片/圖片/ 裡的原圖轉成網頁用的小圖（WebP，尺寸不變），放進 圖片/小圖/。

用法（在 網頁版 資料夾裡）：python 圖片/轉小圖.py
- 地圖、檔名有 CG 的圖不轉，網頁直接用原圖（要跟 圖片清單.js 的 keepFull 一致）。
- 已經轉過、而且原圖沒改過的會跳過；原圖刪掉的，小圖也會跟著刪。
需要 Pillow：pip install pillow
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '圖片')
DST = os.path.join(HERE, '小圖')
EXTS = ('.png', '.jpg', '.jpeg')


def keep_full(rel):
    return rel.startswith('地圖/') or 'CG' in rel


def main():
    made = skipped = 0
    before = after = 0
    wanted = set()
    for root, _, files in os.walk(SRC):
        for name in files:
            if not name.lower().endswith(EXTS):
                continue
            src = os.path.join(root, name)
            rel = os.path.relpath(src, SRC).replace(os.sep, '/')
            if keep_full(rel):
                continue
            out = os.path.join(DST, rel + '.webp')  # 保留原副檔名，同名的 png、jpeg 才不會撞在一起
            wanted.add(os.path.normcase(out))
            if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src):
                skipped += 1
                continue
            os.makedirs(os.path.dirname(out), exist_ok=True)
            im = Image.open(src)
            im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
            im.save(out, 'WEBP', quality=82, method=4)
            before += os.path.getsize(src)
            after += os.path.getsize(out)
            made += 1
    removed = 0
    for root, _, files in os.walk(DST):
        for name in files:
            p = os.path.join(root, name)
            if os.path.normcase(p) not in wanted:
                os.remove(p)
                removed += 1
    print(f'轉了 {made} 張（{before / 1e6:.1f} MB → {after / 1e6:.1f} MB），跳過 {skipped} 張，刪掉 {removed} 張舊小圖')


if __name__ == '__main__':
    main()
