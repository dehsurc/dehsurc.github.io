"""Convert one PowerPoint slide (DrawingML) to SVG, keeping every shape's name.

Each shape becomes <g data-name="..." data-id="..."> so the page can find,
toggle and animate it. Supports what the paper figures use: groups, preset
rect / roundRect / ellipse / straight connectors, custom geometry paths,
solid fills with alpha, line width / dash / caps / arrow ends, pictures,
and text runs (size, bold, italic, colour, sub/superscript).

usage: python pptx2svg.py figure.pptx out.svg [--slide 1] [--font "Figtree"]
"""
import argparse, base64, html, math, re, zipfile
from xml.etree import ElementTree as ET

NS = {'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
      'p': 'http://schemas.openxmlformats.org/presentationml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
A = '{%s}' % NS['a']; P = '{%s}' % NS['p']; R = '{%s}' % NS['r']
EMU_PT = 12700  # 1 pt
EMU_PX = 9525   # 1 px at 96 dpi


def f(v):
    return ('%.2f' % v).rstrip('0').rstrip('.')


def colour(el):
    """(hex, alpha) from a fill-like element holding srgbClr/schemeClr."""
    if el is None:
        return None
    c = el.find(A + 'srgbClr')
    if c is None:
        c = el.find(A + 'schemeClr')
        if c is None:
            return None
        hexv = {'bg1': 'FFFFFF', 'tx1': '000000', 'lt1': 'FFFFFF', 'dk1': '000000'}.get(c.get('val'), '000000')
    else:
        hexv = c.get('val')
    al = c.find(A + 'alpha')
    return '#' + hexv.lower(), (int(al.get('val')) / 100000 if al is not None else 1.0)


class Conv:
    def __init__(self, z, slide, font):
        self.z, self.font = z, font
        self.rels = {}
        rp = re.sub(r'slides/(slide\d+)\.xml', r'slides/_rels/\1.xml.rels', slide)
        if rp in z.namelist():
            for r in ET.fromstring(z.read(rp)):
                self.rels[r.get('Id')] = 'ppt/' + r.get('Target').replace('../', '')
        self.root = ET.fromstring(z.read(slide))
        self.defs = []
        self.markers = {}

    # ---------- geometry ----------
    def xfrm(self, sppr):
        x = sppr.find(A + 'xfrm') if sppr is not None else None
        if x is None:
            return None
        off, ext = x.find(A + 'off'), x.find(A + 'ext')
        d = dict(x=int(off.get('x')), y=int(off.get('y')), w=int(ext.get('cx')), h=int(ext.get('cy')),
                 rot=int(x.get('rot', 0)) / 60000, fh=x.get('flipH') == '1', fv=x.get('flipV') == '1')
        co, ce = x.find(A + 'chOff'), x.find(A + 'chExt')
        if co is not None:
            d.update(cx=int(co.get('x')), cy=int(co.get('y')), cw=int(ce.get('cx')), ch=int(ce.get('cy')))
        return d

    def transform(self, t):
        parts = []
        cx, cy = t['x'] + t['w'] / 2, t['y'] + t['h'] / 2
        if t['rot']:
            parts.append('rotate(%s %s %s)' % (f(t['rot']), f(cx), f(cy)))
        if t['fh'] or t['fv']:
            sx, sy = (-1 if t['fh'] else 1), (-1 if t['fv'] else 1)
            parts.append('translate(%s %s) scale(%d %d) translate(%s %s)' % (f(cx), f(cy), sx, sy, f(-cx), f(-cy)))
        return ' '.join(parts)

    def geom(self, sppr, t):
        pg = sppr.find(A + 'prstGeom')
        x, y, w, h = t['x'], t['y'], t['w'], t['h']
        if pg is not None:
            k = pg.get('prst')
            if k in ('rect',):
                return 'rect', dict(x=x, y=y, width=w, height=h)
            if k == 'roundRect':
                gd = pg.find('.//' + A + 'gd')
                adj = int(gd.get('fmla').split()[1]) if gd is not None else 16667
                r = min(w, h) * adj / 100000
                return 'rect', dict(x=x, y=y, width=w, height=h, rx=r, ry=r)
            if k == 'ellipse':
                return 'ellipse', dict(cx=x + w / 2, cy=y + h / 2, rx=w / 2, ry=h / 2)
            if k in ('line', 'straightConnector1'):
                return 'line', dict(x1=x, y1=y, x2=x + w, y2=y + h)
            if k in ('triangle',):
                return 'path', dict(d='M%s %sL%s %sL%s %sZ' % (f(x + w / 2), f(y), f(x + w), f(y + h), f(x), f(y + h)))
            return 'rect', dict(x=x, y=y, width=w, height=h, **{'data-prst': k})
        cg = sppr.find(A + 'custGeom')
        if cg is not None:
            ds, nofill = [], False
            for pth in cg.iter(A + 'path'):
                pw, ph = int(pth.get('w', w) or w), int(pth.get('h', h) or h)
                sx, sy = (w / pw if pw else 1), (h / ph if ph else 1)
                nofill = nofill or pth.get('fill') == 'none'
                for c in pth:
                    pts = [(x + int(q.get('x')) * sx, y + int(q.get('y')) * sy) for q in c.iter(A + 'pt')]
                    tag = c.tag[len(A):]
                    if tag == 'moveTo': ds.append('M%s %s' % tuple(map(f, pts[0])))
                    elif tag == 'lnTo': ds.append('L%s %s' % tuple(map(f, pts[0])))
                    elif tag == 'cubicBezTo': ds.append('C' + ' '.join('%s %s' % (f(a), f(b)) for a, b in pts))
                    elif tag == 'quadBezTo': ds.append('Q' + ' '.join('%s %s' % (f(a), f(b)) for a, b in pts))
                    elif tag == 'close': ds.append('Z')
            return 'path', dict(d=''.join(ds), **({'data-open': '1'} if nofill else {}))
        return 'rect', dict(x=x, y=y, width=w, height=h)

    # ---------- style ----------
    def marker(self, col, kind):
        key = (col, kind)
        if key not in self.markers:
            mid = 'm%d' % len(self.markers)
            self.markers[key] = mid
            shape = '<path d="M0 0L10 5L0 10z" fill="%s"/>' % col if kind != 'oval' else '<circle cx="5" cy="5" r="4" fill="%s"/>' % col
            self.defs.append('<marker id="%s" viewBox="0 0 10 10" refX="%s" refY="5" markerWidth="3" markerHeight="3" orient="auto-start-reverse">%s</marker>'
                             % (mid, 5 if kind == 'oval' else 8, shape))
        return 'url(#%s)' % self.markers[key]

    def style(self, sppr, kind):
        s = {}
        if sppr.find(A + 'noFill') is not None or kind == 'line':
            s['fill'] = 'none'
        else:
            c = colour(sppr.find(A + 'solidFill'))
            s['fill'] = c[0] if c else 'none'
            if c and c[1] < 1: s['fill-opacity'] = f(c[1])
        ln = sppr.find(A + 'ln')
        if ln is None or ln.find(A + 'noFill') is not None:
            s['stroke'] = 'none'
        else:
            c = colour(ln.find(A + 'solidFill'))
            if c is None:
                s['stroke'] = 'none'
            else:
                w = int(ln.get('w', 9525))
                s['stroke'], s['stroke-width'] = c[0], f(w)
                if c[1] < 1: s['stroke-opacity'] = f(c[1])
                cap = ln.get('cap')
                s['stroke-linecap'] = {'rnd': 'round', 'sq': 'square'}.get(cap, 'butt')
                if ln.find(A + 'round') is not None: s['stroke-linejoin'] = 'round'
                cd = ln.find(A + 'custDash')
                if cd is not None:
                    arr = []
                    for d in cd.findall(A + 'ds'):
                        arr += [int(d.get('d')) / 100000 * w, int(d.get('sp')) / 100000 * w]
                    s['stroke-dasharray'] = ' '.join(f(v) for v in arr)
                pd = ln.find(A + 'prstDash')
                if pd is not None and pd.get('val') != 'solid':
                    k = {'dash': (4, 3), 'sysDash': (3, 1), 'dot': (1, 2), 'sysDot': (1, 1), 'lgDash': (8, 3)}.get(pd.get('val'), (4, 3))
                    s['stroke-dasharray'] = '%s %s' % (f(k[0] * w), f(k[1] * w))
                for end, attr in (('headEnd', 'marker-start'), ('tailEnd', 'marker-end')):
                    e = ln.find(A + end)
                    if e is not None and e.get('type', 'none') != 'none':
                        s[attr] = self.marker(c[0], e.get('type'))
        if kind == 'path' and s.get('fill') != 'none':
            pass
        return s

    # ---------- text ----------
    def text(self, sp, t):
        tb = sp.find(P + 'txBody')
        if tb is None or not ''.join(x.text or '' for x in tb.iter(A + 't')).strip():
            return ''
        bp = tb.find(A + 'bodyPr')
        ins = lambda k, d: int(bp.get(k, d)) if bp is not None else d
        l, r_, top, bot = ins('lIns', 91440), ins('rIns', 91440), ins('tIns', 45720), ins('bIns', 45720)
        anchor = bp.get('anchor', 't') if bp is not None else 't'
        lines = []
        for p in tb.findall(A + 'p'):
            ppr = p.find(A + 'pPr')
            algn = ppr.get('algn', 'l') if ppr is not None else 'l'
            runs = []
            for rr in p:
                if rr.tag == A + 'r':
                    rp = rr.find(A + 'rPr'); tx = rr.find(A + 't').text or ''
                    sz = int(rp.get('sz', 1800)) / 100 if rp is not None else 18
                    c = colour(rp.find(A + 'solidFill')) if rp is not None else None
                    runs.append(dict(t=tx, sz=sz, b=rp is not None and rp.get('b') == '1', i=rp is not None and rp.get('i') == '1',
                                     col=c[0] if c else '#000000', base=int(rp.get('baseline', 0)) if rp is not None else 0,
                                     face=(rp.find(A + 'latin').get('typeface') if rp is not None and rp.find(A + 'latin') is not None else '')))
                elif rr.tag == A + 'br':
                    lines.append((algn, runs)); runs = []
            lines.append((algn, runs))
        lines = [(a, rs) for a, rs in lines if rs]
        if not lines:
            return ''
        lh = [max(r['sz'] for r in rs) * 1.2 * EMU_PT for _, rs in lines]
        total = sum(lh)
        x0, x1 = t['x'] + l, t['x'] + t['w'] - r_
        y0, y1 = t['y'] + top, t['y'] + t['h'] - bot
        y = {'t': y0, 'ctr': (y0 + y1 - total) / 2, 'b': y1 - total}.get(anchor, y0)
        out = []
        for (algn, rs), h in zip(lines, lh):
            ta = {'l': 'start', 'ctr': 'middle', 'r': 'end'}.get(algn, 'start')
            xx = {'start': x0, 'middle': (x0 + x1) / 2, 'end': x1}[ta]
            base = y + h * 0.78
            spans = []
            for r in rs:
                sz = r['sz'] * (0.66 if r['base'] else 1)
                st = 'font-size:%spx;fill:%s' % (f(sz * 4 / 3), r['col'])
                if r['b'] or 'Semibold' in r['face'] or 'Bold' in r['face']: st += ';font-weight:%d' % (700 if r['b'] and 'Semibold' not in r['face'] else 600)
                if r['i']: st += ';font-style:italic'
                bs = ' baseline-shift="%s"' % ('-25%' if r['base'] < 0 else '33%') if r['base'] else ''
                spans.append('<tspan style="%s"%s>%s</tspan>' % (st, bs, html.escape(r['t'])))
            # Browsers clamp huge font sizes, so text is drawn in px and scaled up to EMU.
            out.append('<text transform="translate(%s %s) scale(%d)" text-anchor="%s" xml:space="preserve">%s</text>' % (f(xx), f(base), EMU_PX, ta, ''.join(spans)))
            y += h
        return ''.join(out)

    # ---------- shapes ----------
    def shape(self, el, depth=0):
        tag = el.tag[len(P):]
        nv = el.find('.//' + P + 'cNvPr')
        name, sid = (nv.get('name'), nv.get('id')) if nv is not None else ('', '')
        attrs = 'data-name="%s" data-id="%s"' % (html.escape(name, quote=True), sid)
        if tag == 'grpSp':
            t = self.xfrm(el.find(P + 'grpSpPr'))
            inner = ''.join(self.shape(c, depth + 1) for c in el if c.tag[len(P):] in ('sp', 'grpSp', 'pic', 'cxnSp'))
            tr = ''
            if t and t.get('cw'):
                sx, sy = t['w'] / t['cw'] if t['cw'] else 1, t['h'] / t['ch'] if t['ch'] else 1
                tr = ' transform="translate(%s %s) scale(%s %s) translate(%s %s)"' % (f(t['x']), f(t['y']), repr(sx), repr(sy), f(-t['cx']), f(-t['cy']))
            return '<g %s%s>%s</g>' % (attrs, tr, inner)
        sppr = el.find(P + 'spPr')
        t = self.xfrm(sppr)
        if t is None:
            return ''
        trn = self.transform(t)
        tr = ' transform="%s"' % trn if trn else ''
        if tag == 'pic':
            emb = el.find('.//' + A + 'blip').get(R + 'embed')
            path = self.rels.get(emb)
            data = self.z.read(path)
            mime = 'image/png' if path.lower().endswith('png') else 'image/jpeg'
            href = 'data:%s;base64,%s' % (mime, base64.b64encode(data).decode())
            return '<g %s%s><image x="%s" y="%s" width="%s" height="%s" preserveAspectRatio="none" href="%s"/></g>' % (
                attrs, tr, f(t['x']), f(t['y']), f(t['w']), f(t['h']), href)
        kind, g = self.geom(sppr, t)
        st = self.style(sppr, kind)
        if g.pop('data-open', None):
            st['fill'] = 'none'
        a = ' '.join('%s="%s"' % (k, f(v) if isinstance(v, (int, float)) else html.escape(str(v), quote=True)) for k, v in g.items())
        a += ' ' + ' '.join('%s="%s"' % kv for kv in st.items())
        body = '<%s %s/>' % (kind, a) if not (st.get('fill') == 'none' and st.get('stroke') == 'none') else ''
        txt = self.text(el, t) if tag == 'sp' else ''
        if not body and not txt:
            return ''
        return '<g %s%s>%s%s</g>' % (attrs, tr, body, txt)

    def items(self):
        """Top-level shapes as dicts: element, name, id, bbox (EMU), fill, stroke, text, svg."""
        tree = self.root.find('.//' + P + 'spTree')
        out = []
        for c in tree:
            if c.tag[len(P):] not in ('sp', 'grpSp', 'pic', 'cxnSp'):
                continue
            nv = c.find('.//' + P + 'cNvPr')
            sppr = c.find(P + 'spPr') if c.find(P + 'spPr') is not None else c.find(P + 'grpSpPr')
            t = self.xfrm(sppr) or dict(x=0, y=0, w=0, h=0)
            fl = colour(sppr.find(A + 'solidFill')) if sppr is not None else None
            ln = sppr.find(A + 'ln') if sppr is not None else None
            sk = colour(ln.find(A + 'solidFill')) if ln is not None else None
            out.append(dict(el=c, name=nv.get('name'), id=nv.get('id'), bbox=(t['x'], t['y'], t['w'], t['h']),
                            fill=fl[0] if fl else None, stroke=sk[0] if sk else None,
                            text=''.join(x.text or '' for x in c.iter(A + 't')), svg=self.shape(c)))
        return out

    def run(self, size, items=None):
        if items is None:
            items = self.items()
        inner = ''.join(i['svg'] for i in items)
        W, H = size
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" font-family="%s">'
                '<defs>%s</defs>%s</svg>') % (W, H, html.escape(self.font, quote=True), ''.join(self.defs), inner)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pptx'); ap.add_argument('out')
    ap.add_argument('--slide', type=int, default=1)
    ap.add_argument('--font', default="Figtree, 'Segoe UI', system-ui, sans-serif")
    a = ap.parse_args()
    z = zipfile.ZipFile(a.pptx)
    pr = ET.fromstring(z.read('ppt/presentation.xml')).find(P + 'sldSz')
    svg = Conv(z, 'ppt/slides/slide%d.xml' % a.slide, a.font).run((int(pr.get('cx')), int(pr.get('cy'))))
    open(a.out, 'w').write(svg)
    print(a.out, len(svg) // 1024, 'KB')


if __name__ == '__main__':
    main()
