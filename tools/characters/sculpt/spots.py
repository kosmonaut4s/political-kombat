"""Step 2c: camera positions for close-ups of hands and face, derived from the body landmarks.

Usage: spots.py <id>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from lib import WORK

name = sys.argv[1]
b = {k: np.array(v["p"]) for k, v in json.load(open(f"{WORK}/{name}_body.json")).items()}
hands = []
for s, side in (("l", "LEFT_"), ("r", "RIGHT_")):
    c = 0.35 * b[side + "WRIST"] + 0.65 * (b[side + "INDEX"] + b[side + "PINKY"]) / 2
    hands.append(dict(name=s, c=c.tolist(), size=0.3, az=list(range(0, 360, 30)), el=[-45, -10, 25, 60], px=360))
ear = (b["LEFT_EAR"] + b["RIGHT_EAR"]) / 2
x = b["LEFT_EAR"] - b["RIGHT_EAR"]
f = np.cross(x, [0, 1, 0])
yaw = np.degrees(np.arctan2(f[0], f[2]))
eye = (b["LEFT_EYE"] + b["RIGHT_EYE"]) / 2 - ear
pitch = np.degrees(np.arctan2(eye[1], np.hypot(eye[0], eye[2]))) - 12
c = ear * 0.6 + b["NOSE"] * 0.4
face = [dict(name="face", c=c.tolist(), size=0.42, az=[yaw + a for a in (-40, -28, -16, -8, 0, 8, 16, 28, 40)], el=[pitch + e for e in (-14, 0, 14, 28)], px=640)]
json.dump(hands, open(f"{WORK}/{name}_hands_spots.json", "w"))
json.dump(face, open(f"{WORK}/{name}_face_spots.json", "w"))
print(name, "head yaw", round(yaw, 1), "pitch", round(pitch, 1))
