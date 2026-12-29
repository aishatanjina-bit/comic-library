"""Paint a front-cover picture for every comic: python3 paint_covers.py series.json icons.json outdir [ids...]
Landscapes, still lifes and two-plate prints. No lettering: titles are set as live type by the page.
Silhouettes come from game-icons.net (CC BY 3.0); everything else is computed."""
import sys, json, os, math, zlib, colorsys
import numpy as np, cv2
from multiprocessing import Pool
W, H = 560, 784
S = json.load(open(sys.argv[1])); IC = json.load(open(sys.argv[2])); OUT = sys.argv[3]
def plan():
    out, by, here = {}, {}, os.path.dirname(os.path.abspath(__file__))
    for l in open(here + '/covers.txt'):
        w = l.split()
        if not w or w[0] == '#': continue
        if w[0] == '=': out.update(zip(w[1::2], w[2::2]))
        else: by[w[0]] = w[1:]
    n = {}
    for s in S:
        if s['reads']: continue
        i = n.get(s['dept'], 0); n[s['dept']] = i + 1; out[s['id']] = by[s['dept']][i]
    return out
PLAN = plan()
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
lum = lambda c: float(c[0] * .3 + c[1] * .59 + c[2] * .11)
mix = lambda a, b, t: a * (1 - t) + b * t
def tolum(c, l):
    c = np.clip(np.array(c, np.float32), .01, 1); k = l / max(.02, lum(c)); d = c * k; m = d.max()
    return np.clip(mix(d / max(1, m), np.ones(3, np.float32), max(0, 1 - 1 / m) if m > 1 else 0), 0, 1).astype(np.float32)
class P:
    def __init__(s, sid): s.r = np.random.default_rng(zlib.crc32(sid.encode())); s.Y, s.X = np.mgrid[0:H, 0:W].astype(np.float32)
    def fb(s, sx, sy=None, oc=5, h=H, w=W, gain=.5):
        sy = sy or sx; o = np.zeros((h, w), np.float32); a = 1; t = 0
        for _ in range(oc):
            gw, gh = max(2, int(w / sx) + 3), max(2, int(h / sy) + 3); g = s.r.random((gh, gw), np.float32)
            big = cv2.resize(g, (int(gw * sx) + 1, int(gh * sy) + 1), interpolation=cv2.INTER_CUBIC); ox = s.r.integers(0, max(1, big.shape[1] - w)); oy = s.r.integers(0, max(1, big.shape[0] - h)); o += big[oy:oy + h, ox:ox + w] * a; t += a; a *= gain; sx = max(1.5, sx / 2); sy = max(1.5, sy / 2)
        return o / t
    def line(s, scale, oc=6, gain=.52): # one-dimensional profile, 0..1
        o = np.zeros(W, np.float32); a = 1; t = 0
        for _ in range(oc): n = int(W / scale) + 4; g = s.r.random(n, np.float32); x = np.arange(W) / scale + s.r.random(); i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); o += a * (g[i] * (1 - f) + g[i + 1] * f); t += a; a *= gain; scale = max(2, scale / 2)
        return o / t
def over(im, a, c): return im * (1 - a[..., None]) + c * a[..., None]
def blur(a, k): return cv2.GaussianBlur(a, (0, 0), k)
def glow(p, im, x, y, r, c, k=1): return im + np.exp(-((p.X - x) ** 2 + (p.Y - y) ** 2) / (r * r))[..., None] * c * k
SKY = {'day': ((.24, .42, .60), (.55, .70, .78), (.90, .90, .84)), 'dusk': ((.16, .16, .33), (.62, .34, .36), (1.0, .74, .42)), 'night': ((.022, .040, .10), (.06, .115, .21), (.20, .30, .40)), 'storm': ((.11, .135, .165), (.27, .315, .345), (.56, .60, .60)), 'snow': ((.44, .50, .57), (.67, .72, .77), (.90, .92, .93))}
def mask(name, size):
    m = cv2.imdecode(np.frombuffer(bytes.fromhex(IC[name]), np.uint8), 0).astype(np.float32) / 255; ys, xs = np.where(m > .1); m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; k = size / m.shape[0]
    if m.shape[1] * k > W * .92: k = W * .92 / m.shape[1]
    return cv2.resize(m, (max(2, int(m.shape[1] * k)), max(2, int(m.shape[0] * k))), interpolation=cv2.INTER_AREA)
def place(m, cx, base):
    o = np.zeros((H, W), np.float32); h, w = m.shape; x0, y0 = int(cx - w / 2), int(base - h); a, b, c, d = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if c > a and d > b: o[b:d, a:c] = m[b - y0:d - y0, a - x0:c - x0]
    return o
def filled(m): # outline filled in, so a figure reads as one dark shape
    b = (m > .4).astype(np.uint8); cs, _ = cv2.findContours(cv2.copyMakeBorder(cv2.morphologyEx(b, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), 1, 1, 1, 1, cv2.BORDER_CONSTANT), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); o = np.zeros((m.shape[0] + 2, m.shape[1] + 2), np.uint8); cv2.drawContours(o, cs, -1, 255, -1); return np.maximum(m, blur(o[1:-1, 1:-1].astype(np.float32) / 255, .8) * .82)
def sky(p, tm, tint, sun):
    a, b, c = (np.array(q, np.float32) for q in SKY[tm]); th = tint - lum(tint); k = {'day': .30, 'dusk': .34, 'night': .42, 'storm': .3, 'snow': .25}[tm]; a, b, c = (np.clip(q + th * k * (.5 + lum(q)), .01, 1) for q in (a, b, c)); sx, sy = sun; t = np.clip(p.Y / (H * .66), 0, 1)[..., None]
    im = np.where(t < .55, mix(a, b, t / .55), mix(b, c, np.clip((t - .55) / .45, 0, 1))); n = p.fb(230, 74, 6); d = np.roll(n, (int(5 * np.sign(sy - 300) or 5), 6), (0, 1)) - n
    cl = np.clip((n - {'day': .5, 'dusk': .47, 'night': .52, 'storm': .36, 'snow': .42}[tm]) * 4.6, 0, 1) * np.clip(1.25 - p.Y / (H * .75), 0, 1); lit = np.clip(.5 + d * 9, 0, 1)
    top = {'day': c * 1.08, 'dusk': mix(c, np.array([1, .55, .42]), .4), 'night': b * 2.0, 'storm': b * 1.35, 'snow': c}[tm]; und = {'day': mix(b, a, .3), 'dusk': a * 1.5, 'night': a * 1.6, 'storm': a * .9, 'snow': b}[tm]; im = over(im, cl * .85, mix(und, top, lit[..., None]))
    if tm == 'night':
        st = (p.r.random((H, W)) > .9988).astype(np.float32) * p.r.random((H, W)).astype(np.float32); st = blur(st, .8) * 5 + blur(st, .5) * 2; im = im + (st * (1 - cl) * np.clip(1 - p.Y / (H * .6), 0, 1))[..., None] * np.array([1, .95, .85])
        R = p.r.uniform(26, 58); d2 = np.sqrt((p.X - sx) ** 2 + (p.Y - sy) ** 2); disc = np.clip(R - d2, 0, 1); cr = p.fb(26, 26, 4); moon = np.array([1, .95, .82]) * (.72 + .42 * cr[..., None]) * (1 - .3 * np.clip((p.X - sx) / R, 0, 1))[..., None]; im = glow(p, im, sx, sy, R * 3.4, c * 1.2, .55); im = over(im, disc * (1 - cl * .55), moon)
    elif tm in ('dusk', 'day'):
        im = glow(p, im, sx, sy, 250, c, .42 if tm == 'dusk' else .14); im = glow(p, im, sx, sy, 66, np.array([1, .86, .6]), .75 if tm == 'dusk' else .25)
        if tm == 'dusk': im = over(im, np.clip(25 - np.sqrt((p.X - sx) ** 2 + (p.Y - sy) ** 2), 0, 1) * .95, np.array([1.25, 1.08, .78]))
    return im.astype(np.float32), a, b, c
def conifers(p, m, prof, n, h0, h1):
    for _ in range(n):
        x = p.r.uniform(-10, W + 10); h = p.r.uniform(h0, h1); y = float(prof[int(np.clip(x, 0, W - 1))]) + 4; cv2.line(m, (int(x * 8), int(y * 8)), (int(x * 8), int((y - h) * 8)), 1., max(1, int(h * .025)), cv2.LINE_AA, 3); k = int(max(7, h / 6))
        for i in range(k):
            t = i / k; yy = y - h * (.12 + .88 * t); w = h * .24 * (1 - t) ** .85 * p.r.uniform(.7, 1.15) + .6
            for s in (-1, 1): q = np.array([[x, yy - h / k * 1.0], [x + s * w, yy + h * .05 * p.r.uniform(.6, 1.5)], [x + s * w * .5, yy + h * .012], [x, yy + h * .02]]) * 8; cv2.fillPoly(m, [q.astype(np.int32)], 1., cv2.LINE_AA, 3)
def branchy(p, m, x, y, h, lean=0, leaf=0.):
    def go(x, y, a, l, w, d):
        x2, y2 = x + math.sin(a) * l, y - math.cos(a) * l; cv2.line(m, (int(x * 8), int(y * 8)), (int(x2 * 8), int(y2 * 8)), 1., max(1, int(w)), cv2.LINE_AA, 3)
        if leaf and d < 4:
            for _ in range(5): cv2.circle(m, (int((x2 + p.r.normal() * l * .45) * 8), int((y2 + p.r.normal() * l * .4) * 8)), int(p.r.uniform(.12, .3) * l * 8 * leaf), float(p.r.uniform(.75, 1)), -1, cv2.LINE_AA, 3)
        if d <= 0 or l < 3: return
        for _ in range(2 if p.r.random() < .75 else 3): go(x2, y2, a + p.r.normal() * .36 + (p.r.random() - .5) * .5, l * p.r.uniform(.66, .86), w * .68, d - 1)
    go(x, y, lean, h * .3, h * .055, 7)
def grass(p, m, y0, n, h): # blades in front
    for _ in range(n): x = p.r.uniform(-5, W + 5); hh = h * p.r.uniform(.4, 1); y = y0 + p.r.uniform(0, 30); b = p.r.normal() * hh * .3; pts = np.array([[x, y], [x + b * .3, y - hh * .55], [x + b, y - hh]]) * 8; cv2.polylines(m, [pts.astype(np.int32)], False, 1., 1 + int(p.r.random() < .3), cv2.LINE_AA, 3)
def ridge(p, im, prof, near, far, deep=150, tex=.16, sun=None):
    d = p.Y - prof[None, :]; a = np.clip(d + .5, 0, 1); n = p.fb(60, 26, 5) - .5; g = np.gradient(blur(prof[None, :].astype(np.float32), 5)[0]); s = (np.clip(-g if sun and sun[0] < W / 2 else g, -.6, .6) * .28)[None, :]
    col = mix(near, far, np.clip(d / deep, 0, 1)[..., None] * .85) * (1 + n[..., None] * tex * 2.2 + (s * np.exp(-np.clip(d, 0, None) / 60))[..., None]); return over(im, a, col)
def water(p, im, y0, sun, c, tm, rough=1.):
    Hh = H - y0; yy = np.arange(Hh, dtype=np.float32); src = np.clip(y0 - 1 - yy * (y0 * .92 / Hh), 0, y0 - 1); n = p.fb(150, 9, 5, H, W); k = (yy / Hh)[:, None]; mx = p.X[:Hh] + (n[y0:] - .5) * (18 + 90 * k) * rough; my = np.clip(src[:, None] + (np.roll(n, 31, 1)[y0:] - .5) * (30 + 110 * k) * rough, 0, y0 - 1); ref = cv2.remap(im.astype(np.float32), mx.astype(np.float32), my.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    deepc = np.clip(c[0] * .75, 0, 1); o = mix(ref * .82, deepc, .2 + .38 * k[..., None]); w2 = p.fb(70, 5, 4)[y0:]; o = o * (1 + (w2 - .5)[..., None] * (.5 + .7 * k[..., None])); gl = np.exp(-((p.X[:Hh] - sun[0]) / (26 + 120 * k)) ** 2) * np.clip((p.fb(34, 3.2, 3)[y0:] - .55) * 8, 0, 1); o = o + gl[..., None] * c[2] * {'dusk': .95, 'night': .6, 'day': .4, 'storm': .16, 'snow': .2}[tm]; im = im.copy(); im[y0:] = o; return over(im, np.exp(-((p.Y - y0) / 7) ** 2) * .5, c[2])
def city(p, im, base, c, tm, depth=4, warm=(1., .74, .36), hmax=.42):
    for L in range(depth):
        t = L / max(1, depth - 1); m = np.zeros((H, W), np.float32); win = np.zeros((H, W), np.float32); x = -10; col = mix(mix(c[1], c[2], .5) * .8, c[0] * .35, t ** .8); s = .5 + .75 * t
        while x < W:
            w = int(p.r.uniform(26, 74) * s); h = int(H * hmax * p.r.uniform(.35, 1) * (1.02 - .38 * t)); y = base - h; m[max(0, y):base, max(0, x):max(0, x + w)] = 1
            if p.r.random() < .4: q = int(w * .3); m[max(0, y - int(h * .1)):base, max(0, x + q):max(0, x + w - q)] = 1
            if p.r.random() < .3: cv2.line(m, (x + w // 2, y), (x + w // 2, y - int(h * .22)), 1., 1, cv2.LINE_AA)
            px, py = max(4, int(5.5 * s)), max(6, int(8.5 * s)); on = {'night': .36, 'dusk': .26, 'storm': .24, 'snow': .2, 'day': .06}[tm]
            for yy in range(y + 5, base - 4, py):
                for xx in range(x + 3, x + w - 4, px):
                    if p.r.random() < on: win[max(0, yy):yy + max(2, py - 5), max(0, xx):max(0, xx + max(2, px - 3))] = p.r.uniform(.4, 1)
            x += w + int(p.r.integers(0, 4))
        a = m * (.97); im = over(im, a, col * (1 + (p.fb(40, 60, 3)[..., None] - .5) * .5)); win *= m; wc = np.array(warm, np.float32) * (.5 + .7 * t); im = im + (win * .95 + blur(win, 6) * .8)[..., None] * wc; fog = np.clip((p.Y - (base - H * .3)) / (H * .3), 0, 1) ** 2 * (p.Y < base) * (.55 * (1 - t) + .08); im = over(im, fog * (.6 + .7 * p.fb(200, 60, 3)), mix(c[2], c[1], .3))
    return im
def street(p, im, base, c, tm, cols): # wet road, signs and lights out of focus
    n = 16
    for i in range(n):
        side = -1 if i % 2 else 1; t = p.r.random(); x = W / 2 + side * (60 + 230 * t); y = base - 40 - p.r.random() * 260 * (.35 + t); col = cols[p.r.integers(len(cols))]; w, h = (8 + 18 * t), (22 + 60 * t) * p.r.uniform(.5, 1.1); a = np.zeros((H, W), np.float32); cv2.rectangle(a, (int(x - w), int(y - h)), (int(x + w), int(y + h)), 1., -1); st = np.ones_like(a)
        for q in range(int(y - h) + 5, int(y + h) - 3, max(8, int(w * .9))): cv2.rectangle(st, (int(x - w * .55), q), (int(x + w * .55), q + max(3, int(w * .45))), .35, -1)
        im = im * (1 - a[..., None] * .75) + (a * st * .8 + blur(a, 16) * .8)[..., None] * col
    for i in range(26): x, y, r = p.r.uniform(0, W), base - abs(p.r.normal()) * 130, p.r.uniform(4, 17); d = np.sqrt((p.X - x) ** 2 + (p.Y - y) ** 2); im = im + (np.clip(r - d, 0, 1.5) / 1.5 * (.55 + .45 * np.clip(d / r, 0, 1)))[..., None] * cols[p.r.integers(len(cols))] * p.r.uniform(.12, .4)
    return im
def interior(p, tm, tint, wide=False):
    c = [np.array(q, np.float32) for q in SKY[tm if tm != 'snow' else 'day']]; wall = tolum(mix(tint, np.array([.5, .36, .26]), .45), .085); im = np.ones((H, W, 3), np.float32) * wall * (.7 + .6 * p.fb(120, 120, 5)[..., None]); fl = int(H * .76); x0, x1, y0, y1 = (W * .2, W * .8, H * .32, H * .7) if wide else (W * .3, W * .7, H * .30, H * .72); win = np.zeros((H, W), np.float32); cx = (x0 + x1) / 2; r = (x1 - x0) / 2; cv2.rectangle(win, (int(x0), int(y0 + r * .6)), (int(x1), int(y1)), 1., -1); cv2.ellipse(win, (int(cx), int(y0 + r * .6)), (int(r), int(r * .75)), 0, 180, 360, 1., -1, cv2.LINE_AA); frame = win.copy()
    for k in range(1, 4): x = int(x0 + (x1 - x0) * k / 4); cv2.line(win, (x, 0), (x, H), 0., 5 if k == 2 else 3, cv2.LINE_AA)
    for k in range(1, 5): y = int(y0 + (y1 - y0) * k / 5); cv2.line(win, (0, y), (W, y), 0., 3, cv2.LINE_AA)
    s, *_ = sky(p, tm, tint, (cx + 50, H * .42)); s = blur(s, 2.2) * (1.25 if tm != 'night' else 2.1); trim = np.clip(blur(frame, 7) * 2, 0, 1) - frame; im = im * (1 + np.clip(trim, 0, 1)[..., None] * 1.6); im = im * (1 - win[..., None]) + s * win[..., None]; lit = blur(frame, 60)[..., None]; col = mix(c[2], c[1], .3) * (1. if tm != 'night' else 1.7); im = im + lit * col * .16
    # boards, and the window's light lying on them
    d = np.clip((p.Y - fl) / (H - fl), 0, 1); pers = (p.X - cx) / (.35 + d * 1.1); br = .7 + .5 * ((np.floor(pers / 34) * 12.9898) % 1.7 / 1.7); seam = np.clip(np.abs((pers / 34) % 1 - .5) * 2, 0, 1) > .96; f = np.ones_like(im) * tolum(np.array([.42, .25, .14]), .11) * (br * (.75 + .5 * p.fb(20, 120, 4)) * (1 - seam * .6))[..., None]; u = pers; lp = (np.abs(u) < (x1 - x0) * .75) * np.clip(1 - np.abs(d - .42) / .42, 0, 1) ** .4; bars = 1 - .7 * (np.abs(((u + 1000) / ((x1 - x0) * .375)) % 1 - .5) > .46); f = f + (blur((lp * bars).astype(np.float32), 5))[..., None] * col * .34; im = np.where((p.Y >= fl)[..., None], f, im); sh = np.clip(1 - np.abs(p.X - cx - (p.Y - H * .4) * .22) / (r * 1.3 + (p.Y - H * .3) * .3), 0, 1) * np.clip((p.Y - H * .3) / 200, 0, 1); im = im + (sh * .10 * (.6 + .8 * p.fb(90, 160, 4)))[..., None] * col; return im, fl, col, (cx, H * .45)
def subject(p, im, ic, cx, base, size, dark, rimc, sun, rim=.9, solid=True, shadow=True, ground=None):
    m = mask(ic, size); m = filled(m) if solid else m; a = place(m, cx, base); dx, dy = (sun[0] - cx), (sun[1] - base + size / 2); l = math.hypot(dx, dy) + 1e-3; e = np.clip(a - np.roll(blur(a, 1.2), (int(-3.2 * dy / l), int(-3.2 * dx / l)), (0, 1)), 0, 1) * a
    if shadow:
        s = cv2.resize(m, (m.shape[1], max(2, int(m.shape[0] * .32))))[::-1]; o = np.zeros((H, W), np.float32); x0 = int(cx - m.shape[1] / 2); h = s.shape[0]; b0 = int(base) - 2; b1 = min(H, b0 + h); xa, xb = max(0, x0), min(W, x0 + s.shape[1]); o[b0:b1, xa:xb] = s[:b1 - b0, xa - x0:xb - x0]; im = im * (1 - blur(o, 4)[..., None] * .55)
    body = dark * (1.25 - .5 * np.clip((p.Y - (base - size)) / size, 0, 1))[..., None] * (.8 + .45 * p.fb(24, 24, 4)[..., None]); im = over(im, np.clip(a, 0, 1), body); return im + (blur(e, .7) * rim)[..., None] * rimc
def landscape(p, ic, place_, tm, tint, ink):
    sx = W * p.r.choice([p.r.uniform(.2, .38), p.r.uniform(.62, .8)]); sy = {'day': .2, 'dusk': .60, 'night': p.r.uniform(.34, .46), 'storm': .4, 'snow': .3}[tm] * H; sun = (sx, sy); im, a, b, c = sky(p, tm, tint, sun); C = (a, b, c); near = np.clip(a * .30 + tint * .035, .008, .3); side = -1 if sx > W / 2 else 1; cx = W * (.5 + side * p.r.uniform(.04, .16)); fly = ic in ('kite', 'envelope', 'zeppelin', 'air-balloon', 'rocket', 'paper-plane', 'wyvern', 'swallow', 'falling-star'); afloat = ic in ('sailboat', 'shooner-sailboat', 'boat-fishing', 'fishing-boat', 'paper-boat', 'paddle-steamer', 'bathtub', 'drakkar', 'sperm-whale', 'whale-tail', 'open-book'); size = H * p.r.uniform(.2, .26); base = H * .86; rim = c * {'dusk': 1.1, 'night': 1.0, 'day': .7, 'storm': .55, 'snow': .35}[tm]; mist = mix(c, b, .25)
    fog = lambda im, y, h, k: over(im, np.clip(np.exp(-((p.Y - y) / h) ** 2) * k * (.35 + 1.1 * p.fb(260, 60, 5)), 0, .95), mist)
    if place_ in ('room', 'library', 'palace', 'train'):
        im, fl, col, sun = interior(p, tm, tint, place_ == 'palace')
        if place_ == 'library':
            for s in (-1, 1):
                for r_ in range(7):
                    y = int(H * (.06 + .11 * r_)); x = 0 if s < 0 else int(W * .74)
                    while x < (W * .26 if s < 0 else W): w = int(p.r.uniform(6, 15)); h = int(H * p.r.uniform(.07, .095)); q = tolum(p.r.random(3) * .6 + tint * .5, p.r.uniform(.03, .10)); im[int(y + H * .1 - h):int(y + H * .1), x:min(W, x + w - 1)] = q; x += w
                    im[int(y + H * .1):int(y + H * .108), slice(0, int(W * .26)) if s < 0 else slice(int(W * .74), W)] = tolum(np.array([.4, .22, .12]), .09)
        if ic == 'window': return im, col, sun
        return subject(p, im, ic, W * .5 + side * 40, H * .885, H * .27, np.array([.018, .014, .014]), col, sun, .8), col, sun
    if place_ in ('sea', 'river', 'lighthouse'):
        y0 = int(H * (.63 if place_ == 'sea' else .66)); 
        if place_ == 'river':
            for i, (yy, am) in enumerate([(.58, .14), (.63, .08)]): pr = H * yy - p.line(230 - 60 * i) * H * am + H * am * .4; im = ridge(p, im, pr, mix(mist, near, .35 + .3 * i), mist, 90, sun=sun); im = fog(im, y0 - 12, 26, .5)
            m = np.zeros((H, W), np.float32); pr = np.full(W, y0 + 2, np.float32); conifers(p, m, pr, 26, 14, 46); im = over(im, m * .85 * (np.abs(p.X - W * .5) > 60), mix(near, mist, .3))
        elif p.r.random() < .6: pr = y0 + 4 - np.clip(p.line(200) - .45, 0, 1) * H * .16; im = ridge(p, im, pr, mix(mist, near, .3), mist, 60, sun=sun)
        im = fog(im, y0, 34, .55); im = water(p, im, y0, sun, C, tm, 1.7 if tm == 'storm' else 1.)
        if afloat: b_ = H * .795; im = subject(p, im, ic, cx, b_, size * (1.1 if ic not in ('paper-boat', 'bathtub') else .8), near * .6, rim, sun, .8); w = np.exp(-((p.Y - b_ - 2) / 5) ** 2 - ((p.X - cx) / (size * .62)) ** 2) * np.clip(p.fb(40, 4, 3) * 1.6 - .3, 0, 1); im = over(im, w * .6, mix(c, b, .3))
        elif fly: im = subject(p, im, ic, cx, H * .385 + size * .7, size * .7, near * .7, rim, sun, .8, shadow=False)
        else:
            pr = H * .80 + (np.abs(np.arange(W) - cx) / W) ** 1.5 * H * .5 - p.line(60) * 26 + 10; im = ridge(p, im, pr.astype(np.float32), near * .8, near * 1.5, 120, .3, sun); im = subject(p, im, ic, cx, pr[int(np.clip(cx, 0, W - 1))] + 8, size * (1.35 if ic == 'lighthouse' else .95 if ic != 'walk' else .62), near * .55, rim, sun, .9, shadow=False)
            if ic == 'lighthouse': im = glow(p, im, cx, H * .8 - size * 1.18, 46, np.array([1, .84, .5]), 1.0)
            if ic == 'paper-lantern':
                for _ in range(16): x, yy = p.r.uniform(20, W - 20), H * p.r.uniform(.68, .97); s = (yy / H - .6) * 34; im = glow(p, im, x, yy, s * 1.9, np.array([1, .55, .2]), .8); im = glow(p, im, x, yy, s * .6, np.array([1, .85, .55]), .9)
    elif place_ in ('city', 'tokyo', 'paris', 'market', 'station'):
        g = int(H * .80); im = city(p, im, g, C, tm, 4, hmax=.3 if place_ == 'paris' else .42)
        cols = [np.array(q, np.float32) for q in ([(1, .3, .35), (.2, .85, .95), (1, .7, .25), (.85, .3, .9)] if place_ == 'tokyo' else [(1, .72, .35), (1, .55, .25), (.95, .85, .6)])]
        if tm != 'day': im = street(p, im, g, C, tm, cols) if place_ in ('tokyo', 'market') or p.r.random() < .5 else im
        im = water(p, im, g, sun, C, tm, .55); im[g:] *= .8
        if fly: im = subject(p, im, ic, cx, H * .385 + size * .72, size * .72, near * .8, rim, sun, .9, shadow=False)
        else:
            im = fog(im, g, 30, .35); big = {'walk': .9, 'radio-tower': 2.1, 'steam-locomotive': 1.25, 'telescope': .9, 'fruit-tree': 1.3, 'asian-lantern': .9}.get(ic, 1.)
            if ic in ('telescope', 'fruit-tree', 'radio-tower', 'feline', 'asian-lantern'): pr = np.full(W, H * .875, np.float32) + p.line(140) * 6; im = ridge(p, im, pr, near * .6, near * .9, 80, .3, sun)
            im = subject(p, im, ic, cx, H * .88, size * big, near * .5, rim, sun, 1.); 
            if ic == 'asian-lantern': im = glow(p, im, cx, H * .88 - size * .45, 90, np.array([1, .5, .2]), .8)
            if ic == 'steam-locomotive': im = glow(p, im, cx - size * .5, H * .80, 40, np.array([1, .85, .55]), .8)
    elif place_ == 'cave':
        im = np.ones_like(im) * mix(c * 1.5, np.array([.5, .75, .85]), .5); im = glow(p, im, W * .5, H * .5, 150, c, .5); 
        for k, sc in enumerate((.36, .5, .68)): d = np.sqrt(((p.X - W * .5) / (W * sc)) ** 2 + ((p.Y - H * .54) / (H * sc * .8)) ** 2) + (p.fb(80, 110, 6) - .5) * .7; im = over(im, np.clip((d - .95) * 14, 0, 1), mix(mist * .7, near * .7, (k + .6) / 2.8) * (.5 + p.fb(26, 40, 5)[..., None]))
        im = subject(p, im, ic, W * .5, H * .87, size * .9, near * .4, rim, (W * .5, H * .45), 1.1)
    elif place_ == 'sky':
        for i in range(4): n = p.fb(150 + 60 * i, 60, 6); y = H * (.62 + .1 * i); aa = np.clip((p.Y - y + (n - .5) * 170) / 26, 0, 1); d = np.roll(n, (7, 5 * side), (0, 1)) - n; im = over(im, aa * .92, mix(mix(b, a, .35), c * 1.04, np.clip(.5 + d * 8 - i * .06, 0, 1)[..., None]))
        im = subject(p, im, ic, cx, H * .66, size * 1.1, mix(near, tint, .12), rim, sun, .9, shadow=False)
    else: # mountains, woods, open country
        hs = {'mountain': (.40, .30), 'castle': (.34, .32)}.get(place_, (.13, .52)); ys = [hs[1], hs[1] + .12, hs[1] + .22]
        for i in range(3):
            am = H * hs[0] * (1 - i * .27); q = p.line(200 - 40 * i, 7, .55 if place_ in ('mountain', 'castle') else .4); q = np.abs(q - .5) * -2 + 1 if place_ in ('mountain', 'castle') and i < 2 else q; pr = H * ys[i] + (1 - q) * am * .8; pr = pr.astype(np.float32); cn = mix(mist, near, .22 + .24 * i)
            if tm == 'snow' or (place_ == 'mountain' and i == 0 and tm != 'storm'): im = ridge(p, im, pr, mix(cn, np.array([.93, .95, .98]) * max(.35, lum(c)), .5), mist, 160, .55, sun)
            else: im = ridge(p, im, pr, cn, mist, 170, .22, sun)
            if i and place_ in ('mountain', 'castle', 'forest', 'village', 'field'): m = np.zeros((H, W), np.float32); conifers(p, m, pr, 46, 10 + 10 * i, 24 + 22 * i); im = over(im, m * .9, cn * .8)
            im = fog(im, H * (ys[i] + .16), 44, .75)
        gy = H * .82; pr = (gy + (p.line(260, 4) - .5) * 46).astype(np.float32); gcol = near * 1.1 if tm != 'snow' else mix(c, b, .5) * .92
        if tm == 'day': gcol = np.clip(tolum(mix(np.array([.30, .36, .16]), tint, .22), .17), 0, 1)
        if place_ in ('forest', 'jungle', 'garden'):
            for L in range(3):
                m = np.zeros((H, W), np.float32); t = L / 2
                if place_ == 'forest':
                    for _ in range(11 - L * 3):
                        x = p.r.uniform(0, W)
                        if L == 2 and abs(x - cx) < 115: x = cx + (150 if x > cx else -150)
                        w = p.r.uniform(5, 9) * (1 + L * 1.3); q = np.array([[x - w, H], [x - w * .55, -5], [x + w * .5, -5], [x + w, H]]) * 8; cv2.fillPoly(m, [q.astype(np.int32)], 1., cv2.LINE_AA, 3)
                        for _ in range(9): yy = p.r.uniform(0, H * .6); s = p.r.choice([-1, 1]); l = p.r.uniform(20, 70) * (.6 + t); cv2.line(m, (int(x), int(yy)), (int(x + s * l), int(yy + p.r.uniform(-30, 24))), 1., 1 + int(L > 0), cv2.LINE_AA)
                else:
                    for k in range(3 - (L == 2)): x = (W * (.0 + 1.0 * k) if L == 2 else p.r.uniform(0, W)); branchy(p, m, x, H * .84, H * (.3 + .2 * L), 0, 1. if place_ == 'garden' or place_ == 'jungle' else 0)
                im = over(im, m * .95, mix(mist, near, .3 + .33 * L) * (.8 + .4 * p.fb(14, 60, 4)[..., None])); im = fog(im, H * .78, 90, .5 * (1 - t))
            ang = (p.X - sx) * .9 + (p.Y - sy) * .35; rays = np.clip(p.fb(40, 900, 3)[0][np.clip(((p.X - sx) / (1 + (p.Y + 60) / 300) + W / 2), 0, W - 1).astype(int)] * 2.4 - 1.1, 0, 1) * np.clip(1 - p.Y / (H * .9), 0, 1); im = im + (blur(rays.astype(np.float32), 5) * (.32 if tm != 'night' else .14))[..., None] * c
        if place_ in ('village',):
            for k in range(6):
                x = W * (.08 + .17 * k) + p.r.uniform(-10, 10); w = p.r.uniform(24, 38); y = float(pr[int(np.clip(x, 0, W - 1))]) - 10 - 26 * (k % 2); q = [[x - w, y + 30], [x - w, y - w * .5], [x - w * 1.2, y - w * .5], [x, y - w * 1.35], [x + w * 1.2, y - w * .5], [x + w, y - w * .5], [x + w, y + 30]]; m = np.zeros((H, W), np.float32); cv2.fillPoly(m, [(np.array(q) * 8).astype(np.int32)], 1., cv2.LINE_AA, 3); im = over(im, m, mix(near, mist, .18 * (k % 2) + .1))
                if tm != 'day':
                    for d in (-.45, .3): lw = np.zeros((H, W), np.float32); cv2.rectangle(lw, (int(x + w * d - 3), int(y - w * .25)), (int(x + w * d + 4), int(y - w * .25 + 10)), 1., -1); im = im + (lw + blur(lw, 9) * 2)[..., None] * np.array([1, .66, .28])
        if place_ == 'castle':
            m = np.zeros((H, W), np.float32); X = W * (.5 - side * .22); Y = float(H * .64)
            for dx, w, h in [(-70, 20, 120), (-34, 26, 170), (0, 34, 215), (40, 24, 150), (72, 18, 105)]: q = np.array([[X + dx - w / 2, Y + 60], [X + dx - w / 2, Y - h], [X + dx + w / 2, Y - h], [X + dx + w / 2, Y + 60]]) * 8; cv2.fillPoly(m, [q.astype(np.int32)], 1., cv2.LINE_AA, 3); q = np.array([[X + dx - w * .68, Y - h], [X + dx, Y - h - w * 2.1], [X + dx + w * .68, Y - h]]) * 8; cv2.fillPoly(m, [q.astype(np.int32)], 1., cv2.LINE_AA, 3)
            cv2.rectangle(m, (int(X - 78), int(Y - 60)), (int(X + 80), int(Y + 60)), 1., -1); im = over(im, m * .97 * np.clip((Y + 34 - p.Y) / 80, 0, 1), mix(near, mist, .28) * (.8 + .4 * p.fb(16, 40, 4)[..., None])); lw = np.zeros((H, W), np.float32)
            for _ in range(13): x, y = int(X + p.r.uniform(-66, 66)), int(Y - p.r.uniform(-20, 90)); lw[y:y + 7, x:x + 3] = 1
            im = im + (lw * m + blur(lw * m, 6) * 1.5)[..., None] * np.array([1, .7, .32]) * (tm != 'day'); im = fog(im, H * .69, 40, .8)
        im = ridge(p, im, pr, gcol, gcol * (.45 if tm != 'snow' else .8), 170, .5, sun)
        if place_ in ('field', 'savanna', 'garden', 'village', 'jungle', 'forest') and tm != 'snow': m = np.zeros((H, W), np.float32); grass(p, m, H * .845, 520, 26); im = over(im, m * .75, mix(gcol, c, .16)); 
        if place_ == 'savanna':
            m = np.zeros((H, W), np.float32); x = W * (.5 - side * .3); y = H * .83; branchy(p, m, x, y, 120, side * .15); 
            for q in range(9): cv2.ellipse(m, (int(x + p.r.normal() * 48), int(y - 100 + p.r.normal() * 9)), (int(p.r.uniform(26, 56)), int(p.r.uniform(6, 11))), 0, 0, 360, 1., -1, cv2.LINE_AA)
            im = over(im, m * .95, near * .8)
        b_ = float(pr[int(np.clip(cx, 0, W - 1))]) + 12; big = {'walk': .62, 'hut': 1.0, 'house': 1.05, 'pagoda': 1.9, 'volcano': 1.5, 'radio-tower': 2.0, 'baobab': 1.8, 'fruit-tree': 1.9, 'dead-wood': 2.0, 'scarecrow': 1.25, 'cloaked-figure-on-horseback': 1.1, 'magic-gate': 1.35, 'graveyard': .8}.get(ic, 1.)
        im = subject(p, im, ic, cx, H * .375 + size, size, near * .8, rim, sun, .9, shadow=False) if fly else subject(p, im, ic, cx, b_, size * big, near * .55 if tm != 'day' else near * .8, rim, sun, .95)
        if ic in ('hut', 'house', 'lantern-flame', 'magic-gate'): im = glow(p, im, cx, b_ - size * big * .3, 60, np.array([1, .62, .28]) if ic != 'magic-gate' else np.array([1, .5, .2]), .75)
        if tm != 'snow': m = np.zeros((H, W), np.float32); grass(p, m, H * 1.03, 300, 66); im = over(im, blur(m, 1.1) * .9, near * .5)
    if tm == 'storm':
        n = np.zeros((H, W), np.float32)
        for _ in range(520): x, y, l = p.r.uniform(-40, W), p.r.uniform(-20, H), p.r.uniform(14, 52); cv2.line(n, (int(x), int(y)), (int(x + l * .22), int(y + l)), float(p.r.uniform(.15, .6)), 1, cv2.LINE_AA)
        im = over(im, n * .38, mix(c, np.ones(3), .3))
    if tm == 'snow':
        n = np.zeros((H, W), np.float32)
        for _ in range(420): cv2.circle(n, (int(p.r.uniform(0, W) * 8), int(p.r.uniform(0, H) * 8)), int(p.r.uniform(.7, 3.6) * 8), float(p.r.uniform(.35, 1)), -1, cv2.LINE_AA, 3)
        im = over(im, blur(n, .9) * .8, np.ones(3) * .97)
    return im, rim, sun
def still(p, ic, tint, ink): # one object, one lamp
    lt = lum(tint) > .5; bg = tolum(tint, .42 if lt else .13); fl = H * .74; lx = W * p.r.choice([.28, .72]); d = np.sqrt(((p.X - W * .5) / (W * .62)) ** 2 + ((p.Y - H * .52) / (H * .42)) ** 2); im = bg * (np.clip(1.55 - d * .95, .12, 2)[..., None]) * (.86 + .3 * p.fb(150, 150, 6)[..., None]); wood = tolum(mix(np.array([.45, .27, .15]), tint, .25), .2 if lt else .12); t = np.clip((p.Y - fl) / (H - fl), 0, 1); fr = wood * (.55 + .9 * p.fb(260, 7, 5)[..., None]) * (1.5 - 1.0 * d[..., None].clip(0, 1.3)); im = over(im, np.clip((p.Y - fl) / 3, 0, 1), fr); im = im * (1 - np.exp(-((p.Y - fl) / 16) ** 2) * .35)[..., None]
    m = mask(ic, H * .40); w = m.shape[1]
    if w > W * .74: m = cv2.resize(m, (int(W * .74), int(m.shape[0] * W * .74 / w)), interpolation=cv2.INTER_AREA)
    base = H * .84; cx = W * .5; a = place(m, cx, base); f = place(filled(m), cx, base); s = 1 if lx < W / 2 else -1
    sh = np.zeros((H, W), np.float32); q = filled(m); M = np.float32([[1, -s * .55, cx - q.shape[1] / 2 + s * .55 * q.shape[0] * 1.0], [0, .26, base - q.shape[0] * .26 + 2]]); sh = cv2.warpAffine(q, M, (W, H)); im = im * (1 - np.clip(blur(sh, 9) * .55 + blur(sh, 3) * .35, 0, .85))[..., None]; im = im * (1 - np.exp(-((p.Y - base) / 7) ** 2 - ((p.X - cx) / (m.shape[1] * .5)) ** 2) * .7)[..., None]
    dt = cv2.distanceTransform((a > .5).astype(np.uint8), cv2.DIST_L2, 5); df = cv2.distanceTransform((f > .5).astype(np.uint8), cv2.DIST_L2, 5); h = np.sqrt(np.clip(df, 0, 70) / 70) * 46 + np.sqrt(np.clip(dt, 0, 11) / 11) * 7; h = blur(blur(h.astype(np.float32), 5) * f + h * (1 - f), 1.2) + p.fb(7, 7, 2) * .5; gx = np.gradient(h, axis=1); gy = np.gradient(h, axis=0); nz = 1 / np.sqrt(gx * gx + gy * gy + 1); nx, ny = -gx * nz, -gy * nz; L = np.array([-.55 * s, -.62, .56]); L = L / np.linalg.norm(L); dif = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1); hv = L + np.array([0, 0, 1]); hv /= np.linalg.norm(hv); sp = np.clip(nx * hv[0] + ny * hv[1] + nz * hv[2], 0, 1)
    kind = p.r.integers(3); alb = [np.array([.74, .50, .20]), tolum(ink if lum(ink) > .15 else np.array([.7, .65, .55]), .5), np.array([.62, .30, .20])][kind].astype(np.float32); if_dark = .32 + .68 * np.clip(dt / 2.2, 0, 1); col = alb * (.10 + 1.12 * dif[..., None]) * (.8 + .4 * p.fb(40, 40, 5)[..., None]) * if_dark[..., None] + (sp ** 46 * (.85 if kind != 1 else .4) + sp ** 9 * .16)[..., None] * np.array([1, .93, .8]) + bg * np.clip(-nx * s, 0, 1)[..., None] * .5 * nz[..., None]; col = col * (.55 + .45 * np.clip((base - p.Y) / 60, 0, 1))[..., None]; im = over(im, np.clip(blur(f, .7), 0, 1), col)
    if ic in ('old-lantern', 'candle-flame', 'candles', 'asian-lantern'): im = glow(p, im, cx, base - m.shape[0] * (.45 if 'lantern' in ic else .85), 74, np.array([1, .62, .24]), .8); im = glow(p, im, cx, base - m.shape[0] * .5, 250, np.array([1, .55, .22]), .12)
    return im, alb, (lx, 0)
def print_(p, ic, tint, ink, sid): # screenprint: paper, a second plate and the key plate
    back = tint.copy(); acc = colorsys.rgb_to_hsv(*np.clip(back, 0, 1)); d = p.r.choice([.08, -.08, .45, .55]); third = np.array(colorsys.hsv_to_rgb((acc[0] + d) % 1, np.clip(acc[1] * .8 + .12, .25, .75), .86 if lum(back) < .45 else .72), np.float32); third = mix(third, back, .22); third = lum(third) + (third - lum(third)) * .72; third = tolum(third, np.clip(lum(back) + (.2 if lum(back) < .45 else -.2), .12, .8)); fib = p.fb(5, 5, 3); wash = p.fb(190, 190, 6); im = np.ones((H, W, 3), np.float32) * back * (.93 + .10 * fib + .14 * (wash - .5))[..., None]; cx, cy = W * .5, H * .60; k = p.r.integers(8); d_ = np.sqrt((p.X - cx) ** 2 + (p.Y - cy) ** 2); an = np.arctan2(p.Y - cy, p.X - cx)
    if k == 0: pat = ((an / math.pi * 14) % 1 < .5) * (d_ > 60)
    elif k == 1: pat = d_ < W * .40
    elif k == 2: pat = (np.sin(d_ / 9.5) > .1) * (d_ < H * .9)
    elif k == 3: pat = p.Y > H * .60 + np.sin(p.X / 34) * 7
    elif k == 4: u = 15; q = np.clip((p.Y - H * .25) / (H * .7), 0, 1); pat = np.sqrt((((p.X + (np.floor(p.Y / u) % 2) * u / 2) % u) - u / 2) ** 2 + ((p.Y % u) - u / 2) ** 2) < u * .68 * q
    elif k == 5: y = p.Y; pat = (np.sin((y + 15 * np.sin(p.X / 41 + np.floor(y / 26) * 1.7)) / 26 * 2 * math.pi) > .35) * (y > H * .42)
    elif k == 6:
        m = np.zeros((H, W), np.float32)
        for _ in range(64): x, y, a, l = p.r.uniform(0, W), p.r.uniform(0, H), p.r.uniform(0, 6.3), p.r.uniform(26, 62); q = [[x, y]] + [[x + math.cos(a + s * .38 * math.sin(t * math.pi)) * l * t, y + math.sin(a + s * .38 * math.sin(t * math.pi)) * l * t] for s in (1, -1) for t in (np.linspace(.1, 1, 9) if s == 1 else np.linspace(1, .1, 9))]; cv2.fillPoly(m, [(np.array(q) * 8).astype(np.int32)], 1., cv2.LINE_AA, 3)
        pat = m > .5
    else: pat = np.abs(p.X - cx) / (W * .36) < np.sqrt(np.clip(1 - np.clip((H * .52 - p.Y) / (H * .20), 0, 1) ** 2, 0, 1)) * (p.Y > H * .32) * (p.Y < H * .93)
    plate = lambda a, s=.10: np.clip((blur(a.astype(np.float32), 1.0) - .5 + (p.fb(3, 3, 2) - .5) * .55) * 3.2 + .5, 0, 1) * np.clip(1.16 - s * 2.6 * np.clip(p.fb(22, 22, 5) - .5, 0, 1) - (p.r.random((H, W)) > .988) * .8, 0, 1)
    im = over(im, plate(pat) * .92, third * (.94 + .1 * fib)[..., None]); m = mask(ic, H * .46)
    if m.shape[1] > W * .78: m = cv2.resize(m, (int(W * .78), int(m.shape[0] * W * .78 / m.shape[1])), interpolation=cv2.INTER_AREA)
    key = place(m, cx, cy + m.shape[0] / 2); under = place(filled(m), cx, cy + m.shape[0] / 2); under = np.clip(under * 1.3, 0, 1); inkc = ink; fill = back if abs(lum(back) - lum(ink)) > .3 else tolum(back, .85 if lum(ink) < .4 else .08); im = over(im, plate(np.roll(cv2.dilate(under, np.ones((5, 5))), (3, -3), (0, 1))), fill * (.96 + .08 * fib)[..., None]); im = over(im, plate(np.roll(np.clip(key, 0, 1), (5, 6), (0, 1))) * .8, mix(third, inkc, .15)); im = over(im, plate(key) * .97, inkc * (.95 + .12 * fib)[..., None]); return im, ink, (0, 0)
def one(s):
    ic, mode, *rest = PLAN[s['id']].split(':'); p = P(s['id']); tint, ink = hexc(s['back']), hexc(s['ink'])
    if mode == 'L': pl, tm = (rest[0] if rest else s['scene']).split('.'); im, *_ = landscape(p, ic, pl, tm, tint, ink)
    elif mode == 'O': im, *_ = still(p, ic, tint, ink)
    else: im, *_ = print_(p, ic, tint, ink, s['id'])
    im = np.clip(im, 0, None); 
    if mode != 'P': im = im + blur(np.clip(im - .75, 0, 2), 12) * .5; im = 1 - np.exp(-im * 1.32) ** 1.0; im = np.clip(im * 1.10, 0, 1); im = im + (blur(p.r.normal(0, 1, (H, W)).astype(np.float32), .7) * .022)[..., None]; g = im.mean(2, keepdims=True); im = g + (im - g) * .96
    im = np.clip(im, 0, 1); cv2.imwrite(f"{OUT}/{s['id']}.webp", cv2.cvtColor((im * 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, 80]); z = im[int(H * .06):int(H * .36), 40:W - 40].reshape(-1, 3); q = im[int(H * .87):int(H * .97), 40:W - 40].reshape(-1, 3); return s['id'], mode, [round(lum(v), 3) for v in (z.mean(0), q.mean(0))]
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); cv2.setNumThreads(1); L = [s for s in S if len(sys.argv) < 5 or s['id'] in sys.argv[4:]]
    with Pool(2) as pool: R = list(pool.imap(one, L, 2))
    if len(sys.argv) < 5: json.dump({a: [b, *c] for a, b, c in R}, open(OUT + '/../meta.json', 'w'), separators=(',', ':'))
