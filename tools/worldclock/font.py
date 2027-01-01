"""The figures of the hours as a font that Blender can read: `python tools/worldclock/font.py <folder>` makes digits.ttf out of Barlow Black (OFL), which the game brings along. Needs fonttools."""
import os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

f = TTFont(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../node_modules/@fontsource/barlow/files/barlow-latin-900-normal.woff')); s = subset.Subsetter(); s.populate(text='0123456789'); s.subset(f); f.flavor = None; f.save(os.path.join(sys.argv[1], 'digits.ttf'))
