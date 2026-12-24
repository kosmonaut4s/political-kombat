"""Step 2b (Python 3.11 with mediapipe 0.10.21): 2D landmarks in every picture, triangulated to 3D points.

Usage: landmarks.py <id> body|hands|face
"""
import json, os, sys
import numpy as np
import mediapipe as mp

WORK = os.environ["SCULPT_WORK"]


def triangulate(xy, w, cam, iters=30):
    """Robust least squares for orthographic views: xy in model units relative to the view centre."""
    A, b = [], []
    for (x, y), c in zip(xy, cam):
        o, r, u = c[:3], c[3:6], c[6:9]
        A += [r, u]; b += [x + r @ o, y + u @ o]
    A, b = np.array(A), np.array(b)
    k = np.repeat(w, 2)
    p = np.zeros(3)
    for _ in range(iters):
        p = np.linalg.lstsq(A * np.sqrt(k)[:, None], b * np.sqrt(k), rcond=None)[0]
        e = np.linalg.norm((A @ p - b).reshape(-1, 2), axis=1)
        k = np.repeat(w / (1 + (e / 0.02) ** 2) ** 2, 2)
    return p, float(np.sqrt(np.sum(k.reshape(-1, 2)[:, 0] * e ** 2) / np.sum(k.reshape(-1, 2)[:, 0]))), float((e < 0.03).mean())


def run(name, mode):
    d = np.load(f"{WORK}/{name}_{mode}.npz")
    img, cam, tag = d["img"], d["cam"], d["tag"]
    n = img.shape[1]
    to = lambda l, c: ((l.x - 0.5) * c[12], (0.5 - l.y) * c[12])
    if mode == "body":
        det = mp.solutions.pose.Pose(static_image_mode=True, model_complexity=2, min_detection_confidence=0.3)
        pts = [[] for _ in range(33)]
        for im, c in zip(img, cam):
            r = det.process(im)
            if not r.pose_landmarks: continue
            for i, l in enumerate(r.pose_landmarks.landmark):
                pts[i].append((to(l, c), max(l.visibility, 0.02) ** 2, c))
        res = {}
        for i, q in enumerate(pts):
            p, rms, inl = triangulate([a[0] for a in q], np.array([a[1] for a in q]), [a[2] for a in q])
            res[mp.solutions.pose.PoseLandmark(i).name] = dict(p=p.round(4).tolist(), rms=round(rms, 4), inliers=round(inl, 2), views=len(q))
        json.dump(res, open(f"{WORK}/{name}_body.json", "w"), indent=0)
        for k, v in res.items():
            if any(s in k for s in ("SHOULDER", "ELBOW", "WRIST", "HIP", "KNEE", "ANKLE", "HEEL", "FOOT", "NOSE")): print(name, k, v)

    if mode == "hands":
        det = mp.solutions.hands.Hands(static_image_mode=True, model_complexity=1, max_num_hands=1, min_detection_confidence=0.3)
        res = {}
        for side in ("l", "r"):
            pts = [[] for _ in range(21)]
            for im, c, t in zip(img, cam, tag):
                if t != side: continue
                r = det.process(im)
                if not r.multi_hand_landmarks: continue
                # mediapipe assumes a mirrored selfie picture, so its label is swapped
                h = r.multi_handedness[0].classification[0]
                k = (h.score if (h.label == "Right") == (side == "l") else 0.15 * h.score) ** 2
                for i, l in enumerate(r.multi_hand_landmarks[0].landmark): pts[i].append((to(l, c), k, c))
            res[side] = []
            for q in pts:
                if len(q) < 4: res[side].append(None); continue
                p, rms, inl = triangulate([a[0] for a in q], np.array([a[1] for a in q]), [a[2] for a in q])
                res[side].append(dict(p=p.round(4).tolist(), rms=round(rms, 4), inliers=round(inl, 2), views=len(q)))
            ok = [x for x in res[side] if x]
            print(name, side, "hand views", len(pts[0]), "rms", round(float(np.mean([x["rms"] for x in ok])), 4) if ok else None, "inliers", round(float(np.mean([x["inliers"] for x in ok])), 2) if ok else None)
        json.dump(res, open(f"{WORK}/{name}_hands.json", "w"), indent=0)
    if mode == "face":
        det = mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True, max_num_faces=1, min_detection_confidence=0.3)
        pts = [[] for _ in range(478)]
        seen = 0
        for im, c in zip(img, cam):
            r = det.process(im)
            if not r.multi_face_landmarks: continue
            seen += 1
            L = r.multi_face_landmarks[0].landmark
            z = np.array([l.z for l in L])
            for i, l in enumerate(L): pts[i].append((to(l, c), 1.0, c))
        res = []
        for q in pts:
            p, rms, inl = triangulate([a[0] for a in q], np.array([a[1] for a in q]), [a[2] for a in q])
            res.append([*p.round(5).tolist(), round(rms, 5), round(inl, 2)])
        json.dump(res, open(f"{WORK}/{name}_face.json", "w"))
        a = np.array(res)
        print(name, "face views", seen, "of", len(img), "median rms", np.median(a[:, 3]).round(5), "lids", a[[159, 145, 386, 374], 3], "lips", a[[13, 14, 61, 291], 3])


run(*sys.argv[1:3])
