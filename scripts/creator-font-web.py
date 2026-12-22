"""Web copies of the Content Creator fonts (public/creator/fonts, SIL OFL 1.1).

The server draws with the .ttf files (next/og reads nothing else); browsers get the same outlines as
.woff2, and the font picker gets `<id>-name.woff2` with only the letters it shows (a few KB each).

    pip install fonttools brotli && python3 scripts/creator-font-web.py
"""
import glob, os
from fontTools import subset
from fontTools.ttLib import TTFont

SHOWN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 &ŽžŘřŠš'
for path in sorted(glob.glob('public/creator/fonts/*.ttf')):
    base = path[:-4]
    f = TTFont(path)
    f.flavor = 'woff2'
    f.save(base + '.woff2')
    f = TTFont(path)
    o = subset.Options(layout_features=[], hinting=False, name_IDs=[0, 1, 2, 13, 14])
    s = subset.Subsetter(o)
    s.populate(text=SHOWN)
    s.subset(f)
    f.flavor = 'woff2'
    f.save(base + '-name.woff2')
    print(os.path.basename(base), os.path.getsize(path) // 1024, os.path.getsize(base + '.woff2') // 1024, os.path.getsize(base + '-name.woff2') // 1024, 'KB')
