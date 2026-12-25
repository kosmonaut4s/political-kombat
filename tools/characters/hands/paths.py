"""Where everything lies: the kit the hand comes from, the folder for what comes in between, the files of the game."""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../../..')); SCULPT = os.path.normpath(os.path.join(HERE, '../sculpt'))
sys.path.append(SCULPT)
WORK = os.environ.get('HANDS_WORK', os.path.join(HERE, 'work')); KIT = os.environ.get('HANDS_KIT', os.path.join(WORK, 'kit')); os.makedirs(WORK, exist_ok=True)
work = lambda name: os.path.join(WORK, name)
kit = lambda name: os.path.join(KIT, name)
