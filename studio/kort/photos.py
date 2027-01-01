# Prepares the photographs (made by SefBlood with Nano Banana) for the window: cuts out, trims, shrinks. python3 photos.py <folder with the originals>
import cv2, numpy as np, sys, os
S, O = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src/photos')
N = dict(hand='60011c93', wide='3de40bb5', pocket='737397e7', rounded='de0dee6b', disc='ef00f227', boxy='f4795195', on='f565f64f', pill_down='b5cdd20e', off='5a6eb608', pill='ac83c4db', amber='b861dcd1', amber_down='23736956', pad='14d11d20', pad_down='3b7bc0c3', shelf='da401534', sleeve='a4c334cb', micro='0875e29f', cartridge='f3a72e7b', back='37fd5991', dock_on='54399ffa', room='1cfa0d4a', front='9e592b4c', dock='41996262')
rd = lambda n: cv2.imread(f'{S}/{N[n]}-image.jpg')
def save(n, im, q=86):
    cv2.imwrite(f'{O}/{n}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q]); print(n, im.shape, os.path.getsize(f'{O}/{n}.webp') // 1024, 'KB')
def fit(im, w): return cv2.resize(im, (w, round(im.shape[0] * w / im.shape[1])), interpolation=cv2.INTER_AREA) if im.shape[1] > w else im
def cut(im, mask, soft=1.2, pull=2):  # alpha from a mask, pulled in a little; edge colours come from inside, so no white rim
    m = cv2.erode(mask, np.ones((3, 3), np.uint8), iterations=pull); inner = cv2.erode(m, np.ones((3, 3), np.uint8), iterations=3)
    fill = cv2.inpaint(im, ((cv2.dilate(mask, np.ones((3, 3)), iterations=4) > 0) & (inner == 0)).astype(np.uint8) * 255, 4, cv2.INPAINT_TELEA)
    return np.dstack([fill, cv2.GaussianBlur(m, (0, 0), soft)])
def biggest(m):
    n, l, s, _ = cv2.connectedComponentsWithStats(m); k = 1 + np.argmax(s[1:, 4]); m = (l == k).astype(np.uint8) * 255
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); o = np.zeros_like(m); cv2.drawContours(o, c, -1, 255, -1); return o
def trim(im, p=4): y, x = np.where(im[..., 3] > 8); return im[max(0, y.min() - p):y.max() + p, max(0, x.min() - p):x.max() + p], (max(0, x.min() - p), max(0, y.min() - p))
def grab(im, dark=105):
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); b = im.astype(int); blue = b[..., 0] - b[..., 2]
    m = np.full(g.shape, cv2.GC_PR_BGD, np.uint8); m[g > 175] = cv2.GC_BGD; m[(blue > 9) & (g < dark)] = cv2.GC_PR_FGD; sure = cv2.erode(biggest(((blue > 9) & (g < dark)).astype(np.uint8) * 255), np.ones((9, 9))); m[sure > 0] = cv2.GC_FGD
    cv2.grabCut(im, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK); f = ((m == 1) | (m == 3)).astype(np.uint8) * 255
    f = cv2.morphologyEx(f, cv2.MORPH_OPEN, np.ones((9, 9))); return biggest(f)

im = rd('dock'); b = im.astype(int); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); m = biggest(cv2.morphologyEx((((b[..., 0] - b[..., 2]) > 6) & (g < 160)).astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((7, 7)))); m[1160:] = 0
hull = cv2.convexHull(np.argwhere(m)[:, ::-1].astype(np.int32)); m = np.zeros_like(m); cv2.fillPoly(m, [hull], 255)
d, at = trim(cut(im, m, pull=3)); print('dock at', at, 'size', d.shape); save('dock', d, 88)
a = rd('dock_on')[800:1090, 760:1816].astype(float); h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - 162) / 128) ** 2); al = np.clip((1 - r) * 3.2, 0, 1); save('lamp', np.dstack([a, al * 255]).astype(np.uint8), 84)
for n in ('front', 'back'): c, at = trim(cut(rd(n), grab(rd(n)))); print(n, at, c.shape); save(n, c if n == 'front' else fit(c, 800), 86)
def shape(n, box, rad, w):
    im = rd(n); k = im.shape[1] / {2576: 2576, 2048: 1932, 2304: 2212}[im.shape[1]]; x0, y0, x1, y1 = (round(v * k) for v in box); rad = min(round(rad * k), (y1 - y0) // 2); m = np.zeros(im.shape[:2], np.uint8); cv2.rectangle(m, (x0 + rad, y0), (x1 - rad, y1), 255, -1)
    for x in (x0 + rad, x1 - rad): cv2.circle(m, (x, (y0 + y1) // 2), rad, 255, -1, cv2.LINE_AA)
    o = np.dstack([im, cv2.GaussianBlur(cv2.erode(m, np.ones((3, 3)), iterations=2), (0, 0), 1)])[y0:y1 + 1, x0:x1 + 1]; save(n, fit(o, w), 86)
for n in ('pill', 'pill_down'): shape(n, (326, 396, 2250, 1056), 330, 900)
for n in ('amber', 'amber_down'): shape(n, (350, 350, 1582, 1584), 616, 420)
for n in ('pad', 'pad_down'): shape(n, (283, 284, 1649, 1651), 683, 460)
for n in ('on', 'off'): shape(n, (612, 696, 1600, 964), 134, 380)
for n, w in (('boxy', 460), ('rounded', 460), ('disc', 460), ('pocket', 460), ('wide', 460)):
    im = rd(n); save(n, fit(im[240:1542, 187:2146], w), 80)  # shown with multiply on light paper: the white goes by itself
im = rd('cartridge'); save('cartridge', fit(im[583:1750, 146:1594], 760), 84); save('sleeve', fit(rd('sleeve')[292:2042, 281:1448], 620), 84); save('micro', fit(rd('micro')[260:1500, 406:1927], 620), 82)
save('hand', fit(rd('hand'), 2200), 84)
# the room has visible steps in its soft light: smooth the wall, then add fine grain
r = rd('room').astype(np.float32); s = cv2.GaussianBlur(r, (0, 0), 46); k = np.clip((1010 - np.arange(r.shape[0])) / 26, 0, 1)[:, None, None]; top = r.copy(); top[1014:] = top[1012]; s = cv2.GaussianBlur(top, (0, 0), 46); r = r * (1 - k) + s * k
rng = np.random.default_rng(1); r += rng.normal(0, 1.5, r.shape[:2])[..., None]; save('room', fit(np.clip(r, 0, 255).astype(np.uint8), 2200), 80)
# the shelf: the plank alone, and its shadow as darkness
im = rd('shelf'); poly = np.array([[200, 968], [238, 936], [300, 879], [2280, 878], [2336, 934], [2375, 966], [2375, 1050], [2368, 1056], [208, 1056], [200, 1048]]); m = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(m, [poly], 255, cv2.LINE_AA); p = np.dstack([im, cv2.GaussianBlur(m, (0, 0), 1)])[872:1062, 194:2382]; save('plank', fit(p, 1900), 84)
save('wall', fit(cv2.GaussianBlur(im[0:860], (0, 0), .8), 1600), 72)

# ---- second set, 17 to 27 ----
N.update(medal='3119ec22', phone='8aa8622c', rear2='bb3b69d7', drive='4cdbd4b1', die='5aab0d31', bad='0eea4d81', good='847a200d', book='6ea52e96', paper='8ca9d5d1', gift='f9e956c0', controller='b436c1d5', couch='6f9dbb3d')
def part(n, box, w, q=82, round_=False, white=False):  # box in the measures of the picture as it was shown: 1932, 1659, 2212 or 2576 wide
    im = rd(n); k = im.shape[1] / {2048: 1932, 1728: 1659, 2304: 2212, 2576: 2576}[im.shape[1]]; x0, y0, x1, y1 = (round(v * k) for v in box); o = im[y0:y1, x0:x1]
    if white: o = np.clip(o.astype(np.float32) * 255 / np.minimum(cv2.resize(np.array([[o[4, 4], o[4, -5]], [o[-5, 4], np.maximum(o[-5, -5], 234)]], np.float32), (o.shape[1], o.shape[0]), interpolation=cv2.INTER_LINEAR), 250) * 1.006, 0, 255).astype(np.uint8)  # the table becomes pure white, so multiply leaves only the thing and its shadow
    if round_: m = np.zeros(o.shape[:2], np.uint8); cv2.ellipse(m, (o.shape[1] // 2, o.shape[0] // 2), (o.shape[1] // 2 - 3, o.shape[0] // 2 - 3), 0, 0, 360, 255, -1, cv2.LINE_AA); o = np.dstack([o, cv2.GaussianBlur(m, (0, 0), 1)])
    save(n, fit(o, w), q)
part('medal', (417, 420, 1512, 1518), 300, round_=True); part('die', (368, 370, 1564, 1566), 300, round_=True)
part('phone', (420, 440, 1420, 1840), 520); part('rear2', (150, 615, 1510, 1725), 900, 84, white=True); part('drive', (200, 0, 2212, 1540), 760); part('book', (400, 320, 1810, 1480), 900, 84, white=True)
for n in ('good', 'bad'): part(n, (740, 320, 1540, 1440), 420)
part('paper', (231, 293, 1424, 1916), 900, 82); part('gift', (270, 280, 1950, 1440), 760, white=True); part('controller', (430, 190, 2150, 1290), 900, 84, white=True); part('couch', (0, 0, 2576, 1449), 1920, 78)
