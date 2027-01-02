"""Makes the Russian shapes of Sofia Sans the usual ones. The font draws Bulgarian letters unless the text says that it is Russian, and signs in the world are drawn on canvases, which cannot say so.
python tools/fonts/russian.py src/assets/fonts/sofia-sans-condensed-cyrillic-*.woff2   (needs fonttools and brotli; running it twice changes nothing)"""
import glob
import sys
from fontTools.ttLib import TTFont

for path in [p for a in sys.argv[1:] for p in glob.glob(a)]:
    font = TTFont(path); gsub = font['GSUB'].table; cyrl = next(s.Script for s in gsub.ScriptList.ScriptRecord if s.ScriptTag == 'cyrl')
    russian = next(r.LangSys for r in cyrl.LangSysRecord if r.LangSysTag == 'RUS '); swap = {}
    for i in russian.FeatureIndex:
        record = gsub.FeatureList.FeatureRecord[i]
        if record.FeatureTag == 'locl':
            for k in record.Feature.LookupListIndex:
                for sub in gsub.LookupList.Lookup[k].SubTable: swap.update(getattr(sub, 'ExtSubTable', sub).mapping)
    n = 0
    for table in font['cmap'].tables:
        for code, glyph in table.cmap.items():
            if glyph in swap: table.cmap[code] = swap[glyph]; n += 1
    font.flavor = 'woff2'; font.save(path); print(path, len(swap), 'shapes,', n, 'letters changed')
