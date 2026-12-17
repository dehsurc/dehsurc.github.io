"""BEV panels of the qualitative viewer, read straight from the vector PDFs of the paper's figure sources.

Every stroke and fill keeps its own geometry, so hiding one class (e.g. FP) never cuts the lines it crossed.
Camera images are left as written by build_qual.py.  Needs PyMuPDF.
usage: python3 tools/build_qual_vec.py <paper>/figs/qualitative assets/qual
"""
import sys, os, json, re
import pymupdf
sys.path.insert(0, os.path.dirname(__file__))
SRC, OUT = sys.argv[1], sys.argv[2]
SCENES = [('10034_28', 'v63', (0, 30.164672, 17.6, 51.8482048)), ('10121_23', 'v63', (0, 51.8482048, 17.6, 30.164672)),
          ('10071_02', 'supp_v71', (0, 150, 0, 150)), ('10023_09', 'supp_v71', (0, 151, 0, 151)),
          ('10131_06', 'supp_v71', (0, 150, 0, 150)), ('10008_16', 'supp_v71', (0, 5, 0, 5)),
          ('10084_13', 'supp_v71', (0, 151, 0, 151)), ('10061_01', 'supp_v71', (0, 151, 0, 151))]
METHODS = ['gt', 'toporeach', 'copo', 'topofg', 'topopoint', 'topologic', 'topomlp', 'toponet']
CAMS = ['front_left', 'side_left', 'rear_left', 'front_center', 'front_right', 'side_right', 'rear_right']
PAL = {'lane': (150, 150, 150), 'gt': (34, 139, 34), 'tp': (36, 80, 200), 'fp': (230, 30, 30), 'fn': (255, 127, 14)}
f1 = lambda v: ('%.2f' % v).rstrip('0').rstrip('.')

def cls(rgb):
    c = [v * 255 for v in rgb]
    k, d = min(((k, sum((a - b) ** 2 for a, b in zip(c, p))) for k, p in PAL.items()), key=lambda t: t[1])
    return k if d < 90 ** 2 else None

def path_d(items, ox, oy, close):
    out, cur = [], None
    P = lambda p: f'{f1(p.x - ox)} {f1(p.y - oy)}'
    for it in items:
        if it[0] == 'l':
            if cur is None or abs(cur.x - it[1].x) > 1e-3 or abs(cur.y - it[1].y) > 1e-3: out.append('M' + P(it[1]))
            out.append('L' + P(it[2])); cur = it[2]
        elif it[0] == 'c':
            if cur is None or abs(cur.x - it[1].x) > 1e-3 or abs(cur.y - it[1].y) > 1e-3: out.append('M' + P(it[1]))
            out.append('C' + ' '.join(P(q) for q in it[2:5])); cur = it[4]
        elif it[0] == 're':
            r = it[1]; out.append(f'M{f1(r.x0 - ox)} {f1(r.y0 - oy)}h{f1(r.width)}v{f1(r.height)}h{f1(-r.width)}Z'); cur = None
        elif it[0] == 'qu':
            q = it[1]; out.append('M' + P(q.ul) + 'L' + P(q.ur) + 'L' + P(q.lr) + 'L' + P(q.ll) + 'Z'); cur = None
    if close and out and out[-1][-1] != 'Z': out.append('Z')
    return ''.join(out)

index = []
for sc, sub, (tl, tb, tr, tt) in SCENES:
    pages = {m: pymupdf.open(os.path.join(SRC, sub, f'{sc}_{m}.pdf'))[0] for m in METHODS}
    W0, H0 = pages['gt'].rect.width, pages['gt'].rect.height
    clip = pymupdf.Rect(tl, tt, W0 - tr, H0 - tb)               # trim as in the paper's figure .tex (PDF y runs down here)
    draws = {m: [d for d in p.get_drawings() if d['rect'].intersects(clip)] for m, p in pages.items()}
    bb = pymupdf.Rect()
    for ds in draws.values():
        for d in ds: bb |= (d['rect'] & clip)
    pad = 8; bb = pymupdf.Rect(bb.x0 - pad, bb.y0 - pad, bb.x1 + pad, bb.y1 + pad) & clip
    ox, oy = bb.x0, bb.y0
    bev = {}
    for m, ds in draws.items():
        L = {}
        for d in ds:
            rgb = d.get('color') if d['type'] == 's' else d.get('fill')
            if not rgb: continue
            k = cls(rgb)
            if not k: continue
            dd = path_d(d['items'], ox, oy, d.get('closePath'))
            if not dd: continue
            if d['type'] == 's':
                dash = re.findall(r'[\d.]+', (d.get('dashes') or '').split(']')[0])
                cap = (d.get('lineCap') or (1,))[0]
                a = f'<path d="{dd}" fill="none" stroke-width="{f1(d["width"])}"' + (f' stroke-dasharray="{" ".join(dash)}"' if dash and any(float(x) for x in dash) else '') + (' stroke-linecap="round"' if cap == 1 else ' stroke-linecap="square"' if cap == 2 else '') + '/>'
            else:
                a = f'<path d="{dd}" stroke="none"/>'
            L[k] = L.get(k, '') + a
        bev[m] = L
    data = {'id': sc, 'w': round(bb.width, 2), 'h': round(bb.height, 2), 'vec': 1, 'bev': bev}
    open(os.path.join(OUT, f'{sc}.js'), 'w').write('(window.QUAL=window.QUAL||{})[%s]=%s;\n' % (json.dumps(sc), json.dumps(data, separators=(',', ':'))))
    index.append({'id': sc, 'main': sub == 'v63', 'w': data['w'], 'h': data['h']})
    print(sc, data['w'], data['h'], {m: {k: v.count('<path') for k, v in b.items()} for m, b in list(bev.items())[:2]}, os.path.getsize(os.path.join(OUT, f'{sc}.js')) // 1024, 'KB', flush=True)
open(os.path.join(OUT, 'index.js'), 'w').write('window.QUAL_INDEX=%s;\n' % json.dumps({'scenes': index, 'methods': METHODS, 'cams': CAMS,
    'source': 'Paper figure sources figs/qualitative (v63 main, supp_v71 supplement), tools/build_qual_vec.py'}))
