"""Qualitative results for the project page, from the paper's figure sources.

BEV panels (one vector PDF per method) are rendered with Ghostscript, split by colour
(lane / GT / TP / FP / FN) and traced into SVG paths; camera images are extracted from
their PDFs. Writes assets/qual/<scene>.js and assets/qual/<scene>_<cam>.webp.
usage: python3 tools/build_qual.py <paper>/figs/qualitative assets/qual
"""
import sys, os, json, subprocess, tempfile
import numpy as np, cv2, pypdf
from PIL import Image
SRC, OUT = sys.argv[1], sys.argv[2]
# scene, folder, BEV trim (left, bottom, right, top in pt) exactly as in the paper's figure .tex
SCENES = [('10034_28', 'v63', (0, 30.164672, 17.6, 51.8482048)), ('10121_23', 'v63', (0, 51.8482048, 17.6, 30.164672)),
          ('10071_02', 'supp_v71', (0, 150, 0, 150)), ('10023_09', 'supp_v71', (0, 151, 0, 151)),
          ('10131_06', 'supp_v71', (0, 150, 0, 150)), ('10008_16', 'supp_v71', (0, 5, 0, 5)),
          ('10084_13', 'supp_v71', (0, 151, 0, 151)), ('10061_01', 'supp_v71', (0, 151, 0, 151))]
METHODS = ['gt', 'toporeach', 'copo', 'topofg', 'topopoint', 'topologic', 'topomlp', 'toponet']
CAMS = ['front_left', 'side_left', 'rear_left', 'front_center', 'front_right', 'side_right', 'rear_right']
# colours of the paper figure: lane centerline, GT, TP, FP, FN
PAL = {'lane': (150, 150, 150), 'gt': (34, 139, 34), 'tp': (36, 80, 200), 'fp': (230, 30, 30), 'fn': (255, 127, 14)}
DPI = 220

def render(pdf):
    with tempfile.TemporaryDirectory() as d:
        png = os.path.join(d, 'x.png')
        subprocess.run(['gs', '-q', '-dNOPAUSE', '-dBATCH', '-sDEVICE=png16m', f'-r{DPI}', '-dTextAlphaBits=4', '-dGraphicsAlphaBits=4', f'-sOutputFile={png}', pdf], check=True)
        return np.array(Image.open(png).convert('RGB')).astype(float)

def classify(rgb):
    names = list(PAL); P = np.array([PAL[k] for k in names], float)
    white = (rgb.min(-1) > 235)
    d = ((rgb[..., None, :] - P[None, None]) ** 2).sum(-1)
    k = d.argmin(-1); far = d.min(-1) > 110 ** 2
    k[white | far] = -1
    return names, k

def trace(mask, up=2, eps=0.6):
    m = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.7)
    m = cv2.resize(m, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC) > 0.45
    cs, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        if cv2.contourArea(c) < 3 * up * up: continue
        c = cv2.approxPolyDP(c, eps * up, True).reshape(-1, 2) / up
        if len(c) >= 3: out.append('M' + 'L'.join('%.1f %.1f' % (x, y) for x, y in c) + 'Z')
    return ''.join(out)

os.makedirs(OUT, exist_ok=True)
index = []
for sc, sub, (tl, tb, tr, tt) in SCENES:
    imgs = {m: render(os.path.join(SRC, sub, f'{sc}_{m}.pdf')) for m in METHODS}
    k_ = DPI / 72
    imgs = {m: a[int(round(tt * k_)):a.shape[0] - int(round(tb * k_)), int(round(tl * k_)):a.shape[1] - int(round(tr * k_))] for m, a in imgs.items()}
    H, W = imgs['gt'].shape[:2]
    ink = np.zeros((H, W), bool)
    for a in imgs.values(): ink |= a.min(-1) < 235
    ys, xs = np.nonzero(ink); pad = 24
    x0, x1, y0, y1 = max(0, xs.min() - pad), min(W, xs.max() + pad), max(0, ys.min() - pad), min(H, ys.max() + pad)
    bev = {}
    counts = {}
    for m, a in imgs.items():
        a = a[y0:y1, x0:x1]
        names, k = classify(a)
        bev[m] = {n: trace(k == i) for i, n in enumerate(names) if (k == i).sum() > 30}
    # cameras
    for cam in CAMS:
        f = os.path.join(SRC, sub if sub != 'v63' else '', f'{sc}_{cam}.pdf')
        im = pypdf.PdfReader(f).pages[0].images[0].image.convert('RGB')
        im.thumbnail((1280, 1280)); im.save(os.path.join(OUT, f'{sc}_{cam}.webp'), quality=80, method=6)
        sm = im.copy(); sm.thumbnail((420, 420)); sm.save(os.path.join(OUT, f'{sc}_{cam}_s.webp'), quality=72, method=6)
    data = {'id': sc, 'w': int(x1 - x0), 'h': int(y1 - y0), 'bev': bev}
    open(os.path.join(OUT, f'{sc}.js'), 'w').write('(window.QUAL=window.QUAL||{})[%s]=%s;\n' % (json.dumps(sc), json.dumps(data, separators=(',', ':'))))
    index.append({'id': sc, 'main': sub == 'v63', 'w': data['w'], 'h': data['h']})
    print(sc, data['w'], data['h'], {m: sum(len(v) for v in b.values()) for m, b in bev.items()}, flush=True)
open(os.path.join(OUT, 'index.js'), 'w').write('window.QUAL_INDEX=%s;\n' % json.dumps({'scenes': index, 'methods': METHODS, 'cams': CAMS,
    'source': 'Paper figure sources figs/qualitative (v63 main, supp_v71 supplement), tools/build_qual.py'}))
