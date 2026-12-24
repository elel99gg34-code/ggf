"""Set dressing. usage: build_props.py <out.glb> <bake exe> [names]"""
import sys, os, math, tempfile
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H, '../guns'))
import kit
from kit import Kit, emit, add_ao
kit.MATS.update(dict(
    p_blue=((0.030, 0.105, 0.30), .38, .1), p_cream=((.55, .50, .38), .42, 0), p_green=((.05, .16, .10), .5, 0), p_yellow=((.60, .33, .03), .45, 0), p_red=((.42, .025, .018), .42, 0), p_white=((.60, .60, .57), .42, 0), p_grey=((.22, .225, .23), .5, .2),
    p_orange=((.62, .16, .02), .5, 0), pink=((.68, .22, .27), .35, 0), aqua=((.12, .42, .50), .35, 0), tyre=((.013, .013, .014), .85, 0), chrome=((.62, .62, .63), .14, 1), wood_l=((.36, .21, .10), .6, 0), wood_d=((.15, .085, .045), .65, 0), lens=((.50, .06, .04), .12, 0), lampg=((.75, .72, .62), .15, 0),
    glassd=((.012, .018, .020), .06, 0), rusty=((.17, .065, .025), .85, .2), galv=((.40, .41, .42), .42, .9), clearpl=((.42, .44, .44), .3, 0), screen=((.75, .85, .95), .3, 0), concrete=((.30, .29, .27), .9, 0), card=((.36, .23, .125), .85, 0), paper=((.62, .60, .55), .85, 0), black_g=((.010, .010, .011), .25, 0)))
kit.EDGE.update(dict(p_blue='p_blue', p_grey='p_grey'))
pi = math.pi


def wheel(k, x, y, z, r, w, hub='galv'):
    k.rev([(-w / 2, r * .62), (-w / 2, r * .9), (-w * .38, r), (w * .38, r), (w / 2, r * .9), (w / 2, r * .62)], 'tyre', x, z, y, 'x', 26, smooth=50)
    s = 1 if x > 0 else -1; k.rev([(-.1, r * .62), (0, r * .62), (w * .05, r * .5), (-w * .2, r * .42), (-w * .2, r * .22), (w * .12, r * .18), (w * .14, 0)] if s > 0 else [(-w * .14, 0), (-w * .12, r * .18), (w * .2, r * .22), (w * .2, r * .42), (-w * .05, r * .5), (0, r * .62), (.1, r * .62)], hub, x + s * w * .36, z, y, 'x', 22)


def truck():
    """1톤 트럭: cab-over, drop sides"""
    k = Kit('truck'); W = 172
    cab = k.prof([(118, 42, 6), (246, 42, 10), (252, 78, 8), (249, 108, 8), (226, 188, 16), (132, 196, 12), (118, 188, 8)], W, 'p_blue', 5, seg=4)
    # wheel arch, windows
    k.pin(-W, W, 196, 38, 41, 'p_blue', 30); k.cut(target=cab)
    k.prof([(242, 112, 5), (223.5, 180, 7), (223, 200), (262, 200), (262, 112)], W - 24, 'glassd', 0); k.cut(target=cab)
    k.prof([(238, 113, 4), (220, 179, 6), (218, 179), (236, 113)], W - 25, 'glassd', 1)
    for x in (-W / 2, W / 2):
        k.prof([(150, 114, 6), (232, 114, 6), (216, 174, 8), (150, 178, 6)], 8, 'glassd', 0, x=x); k.cut(target=cab)
    k.prof([(151, 115, 6), (231, 115, 6), (215, 173, 8), (151, 177, 6)], W - 6, 'glassd', 1)
    for x in (-W / 2 - .2, W / 2 + .2):
        k.box(x, 142, 118, 1, .8, 118, 'dark', 0); k.box(x, 157, 104, 2.4, 14, 3, 'dark', .6)
    k.box(0, 251, 70, W - 10, 5, 12, 'dark', 1.5); k.box(0, 250, 90, W - 24, 5, 14, 'dark', 1.5)
    for i in range(3): k.box(0, 252.6, 86 + i * 4, W - 74, 1.2, 1.4, 'galv', .3)
    for s in (-1, 1): k.box(s * 66, 251.5, 90, 24, 5, 12.5, 'lampg', 2); k.box(s * 66, 253, 72, 16, 3, 6, 'p_orange', 1); k.box(s * 98, 236, 142, 16, 5, 26, 'dark', 2); k.sweep([(s * 86, 236, 160), (s * 98, 240, 158), (s * 98, 238, 130), (s * 86, 236, 126)], 1.1, 'dark', 6)
    k.box(0, 254, 52, W + 2, 10, 20, 'p_grey', 3); k.box(0, 259.4, 52, 34, 1, 11, 'p_green', .4); k.box(0, 259.9, 52, 28, .6, 5, 'white', 0)
    # chassis and bed
    for s in (-1, 1): k.box(s * 36, 0, 52, 9, 420, 14, 'dark', 1)
    k.box(0, -52, 72, 172, 330, 7, 'p_grey', 1)
    for i in range(9): k.box(0, -200 + i * 37, 76.2, 162, 2, 1.6, 'wood_d', 0)
    k.box(0, -52, 76, 164, 322, 1.4, 'wood_d', 0)
    for s in (-1, 1):
        k.box(s * 85, -52, 95, 4, 330, 38, 'p_blue', 1)
        for i in range(10): k.box(s * 87.6, -204 + i * 34, 95, 2, 5, 34, 'p_blue', .8)
        for i in range(3): k.box(s * 88, -190 + i * 138, 77, 4, 9, 12, 'galv', .8)
    k.box(0, -216, 95, 172, 4, 38, 'p_blue', 1); k.box(0, 112, 122, 172, 5, 92, 'p_blue', 1.5)
    for i in range(5): k.box(-60 + i * 30, 115, 140, 3, 3, 50, 'dark', .5)
    for s in (-1, 1): k.box(s * 72, -216, 62, 24, 6, 10, 'lens', 1.5)
    k.box(0, -214, 50, 150, 8, 10, 'dark', 2)
    for s in (-1, 1): wheel(k, s * 72, 196, 34, 33, 20); wheel(k, s * 74, -120, 34, 33, 26); k.box(s * 80, -76, 60, 14, 4, 26, 'dark', 1); k.box(s * 80, -166, 58, 14, 2, 30, 'rubber', .5)
    k.box(60, 40, 46, 34, 60, 24, 'dark', 3); k.cyl(-10, 60, 13, 'galv', x=-58, z=46)
    return k


def vending():
    k = Kit('vending'); b = k.box(0, 0, 92, 100, 72, 180, 'p_red', 3, seg=3); k.box(0, 36, 118, 84, 14, 104, 'dark', 0); k.cut(target=b); k.box(0, 34, 42, 60, 14, 18, 'dark', 0); k.cut(target=b)
    k.box(0, 30, 118, 83, 1, 103, 'screen', 0); cs = ['p_red', 'p_blue', 'p_green', 'p_yellow', 'aqua', 'p_orange', 'pink', 'white']
    for r in range(4):
        k.box(0, 33, 72 + r * 25, 84, 8, 2, 'galv', .3); k.box(0, 36.4, 72 + r * 25, 84, 1, 4, 'white', .2)
        for c in range(8): k.rev([(0, 2.6), (.6, 3.2), (11, 3.2), (12.4, 2.5)], cs[(r * 3 + c * 5) % 8], -36 + c * 10.3, 33.5, 73 + r * 25, 'z', 12) if False else k.rev([(0, 2.6), (.6, 3.2), (11, 3.2), (12.4, 2.5)], cs[(r * 3 + c * 5) % 8], -36 + c * 10.3, 73.2 + r * 25, 33.5, 'z', 12)
    k.box(0, 36.8, 118, 84, .5, 104, 'clearpl', 0) if False else None
    k.box(36, 36.6, 58, 14, 1.6, 22, 'dark', .8); k.box(36, 37.6, 63, 8, 1, 3, 'screen', .2); k.box(0, 35, 42, 58, 1.5, 16, 'black_g', .6); k.box(-10, 0, 1, 90, 60, 6, 'dark', 0)
    k.box(0, 36.8, 176, 90, 1, 9, 'white', .4)
    return k


def acunit():
    """실외기"""
    k = Kit('acunit'); b = k.box(0, 0, 34, 84, 32, 60, 'p_cream', 2, seg=3); k.cyl(10, 40, 24, 'dark', x=-13, z=34, c=0, seg=30); k.cut(target=b); k.rev([(12, 0), (12.1, 24)], 'black', -13, 34, seg=30)
    for i in range(6): r = 4 + i * 4; k.sweep([(-13 + r * math.cos(a), 16.4, 34 + r * math.sin(a)) for a in [2 * pi * q / 28 for q in range(28)]], .35, 'galv', 5, closed=True, up=(0, 1, 0))
    for i in range(4): a = pi / 4 * i; k.box(-13, 16.8, 34, .8, .6, 48, 'galv', 0); k.last.rotation_euler = (0, 0, 0)
    for i in range(3): a = 2 * pi * i / 3; k.loft([(-13 + 4 * math.cos(a), 13.4, 34 + 4 * math.sin(a), 3, .3, 90), (-13 + 21 * math.cos(a), 13.4, 34 + 21 * math.sin(a), 6, .3, 90)], 'dark', 8)
    for i in range(12): k.box(29, 16.2, 12 + i * 3.8, 20, .8, 1.2, 'dark', 0)
    for s in (-1, 1): k.box(s * 32, 0, 2, 8, 34, 4, 'galv', .5)
    k.sweep([(42, -6, 18), (50, -6, 18), (52, -8, 10), (52, -14, 2)], 1.6, 'white', 8); k.sweep([(42, -2, 14), (48, -2, 13), (50, -8, 4), (50, -16, 1)], 1.1, 'dark', 8)
    return k


def watertank():
    """옥상 물탱크"""
    k = Kit('watertank'); pr = [(0, 0), (.1, 78), (3, 82)]
    for i in range(6): z = 6 + i * 24; pr += [(z, 82), (z + 4, 85), (z + 8, 85), (z + 12, 82)]
    pr += [(150, 82), (166, 62), (172, 30), (173, 22)]; k.rev(pr, 'p_blue', axis='z', seg=34, smooth=50); k.rev([(173, 24), (180, 24), (182, 21), (182.2, 0)], 'p_blue', axis='z', seg=24)
    k.sweep([(70, 0, 10), (92, 0, 10), (92, 0, -20)], 2.4, 'galv', 8)
    for i in range(3): k.box(0, 0, -7, 150 - i, 14, 14, 'concrete', 1.5) if i == 0 else k.box(0, (-1) ** i * 50, -7, 150, 14, 14, 'concrete', 1.5)
    return k


def lpg():
    k = Kit('lpg'); k.rev([(0, 14), (1, 15), (5, 15), (6, 13), (10, 17), (14, 18.4), (88, 18.4), (96, 15), (101, 8), (103, 5)], 'p_grey', axis='z', seg=26, smooth=50); k.rev([(103, 3), (110, 3), (111, 5), (114, 5), (115, 2)], 'brass', axis='z', seg=14)
    k.sweep([(11 * math.cos(a), 11 * math.sin(a), 112) for a in [2 * pi * q / 22 for q in range(22)]], 1.2, 'p_grey', 6, closed=True, up=(0, 0, 1))
    for i in range(3): a = 2 * pi * i / 3; k.box(11 * math.cos(a), 11 * math.sin(a), 105, 3, 3, 14, 'p_grey', .5)
    k.rev([(56, 18.5), (56.1, 18.7), (70, 18.7), (70.1, 18.5)], 'p_orange', axis='z', seg=26); return k


def drum():
    k = Kit('drum'); k.rev([(0, 27), (0, 28.6), (1.6, 28.8), (2, 28), (27, 28), (28, 29), (30, 29), (31, 28), (57, 28), (58, 29), (60, 29), (61, 28), (85.5, 28), (86, 28.8), (87.6, 28.6), (87.6, 27), (86, 26.6), (86, 0)], 'p_blue', axis='z', seg=30, smooth=50); k.rev([(86, 3), (87.4, 3), (87.5, 2)], 'galv', 14, 0, 6, 'z', 12); k.rev([(86, 2), (87.2, 2), (87.3, 0)], 'galv', -16, 0, -4, 'z', 10); return k


def basin():
    """목욕 바가지"""
    k = Kit('basin'); k.rev([(0, 0), (.1, 8.4), (.8, 9.2), (8.2, 13.2), (8.6, 14.2), (9.1, 14.2), (9.0, 13.2), (1.4, 8.6), (1.2, 0)], 'pink', axis='z', seg=30, smooth=50); return k


def stool():
    """목욕탕 의자"""
    k = Kit('stool'); k.rev([(0, 15.5), (0, 16.6), (1.2, 16.6), (17, 13.4), (19.2, 13.8), (20.4, 13), (20.6, 11.6), (19.6, 3), (19.0, 2.6)], 'aqua', axis='z', seg=30, smooth=45); b = k.last
    for i in range(4): a = pi / 2 * i; k.cyl(-20, 20, 5.2, 'aqua', z=4, c=0) if False else None
    return k


def shower():
    """샤워 수전 + 해바라기"""
    k = Kit('shower'); k.box(0, 1.5, 0, 6, 3, 9, 'chrome', .8); k.sweep([(0, 2, 4), (0, 3, 60), (0, 6, 92), (0, 16, 100), (0, 24, 98)], 1.0, 'chrome', 8); k.rev([(-3.4, 8.2), (-3.0, 8.6), (-1.6, 7.4), (0, 1.6)], 'chrome', 0, 26, 98, 'z', 20) if False else k.rev([(-3.4, 8.2), (-3.0, 8.6), (-1.6, 7.4), (0, 1.6)], 'chrome', 0, 96.5, 26, 'z', 20)
    for s in (-1, 1): k.rev([(3, 1.6), (6, 1.8), (6.5, 1.2)], 'p_red' if s < 0 else 'p_blue', s * 6, 0, seg=14); k.pin(s * 3, s * 7, 2, 0, 1.3, 'chrome')
    k.sweep([(0, 3, -3), (0, 9, -3.4), (0, 14, -5), (0, 15, -7.5)], 1.2, 'chrome', 8); return k


def cart():
    """리어카"""
    k = Kit('cart')
    for s in (-1, 1): k.sweep([(s * 44, -90, 56), (s * 44, 70, 56), (s * 40, 130, 70), (s * 30, 150, 74)], 1.8, 'galv', 10); wheel(k, s * 56, -14, 33, 33, 6, 'galv'); k.sweep([(s * 44, -90, 58), (s * 44, -90, 88), (s * 44, 68, 88), (s * 44, 68, 58)], 1.3, 'galv', 8)
    k.sweep([(-30, 150, 74), (30, 150, 74)], 1.8, 'galv', 10); k.pin(-54, 54, -14, 33, 1.6, 'dark')
    for i in range(8): k.box(0, -82 + i * 21, 58.5, 88, 18, 2.2, 'wood_l', .4)
    k.box(0, -90, 72, 88, 1.6, 26, 'wood_l', .3); k.sweep([(30, 74, 56), (30, 78, 0)], 1.4, 'galv', 8); k.sweep([(-30, 74, 56), (-30, 78, 0)], 1.4, 'galv', 8); return k


def cone():
    k = Kit('cone'); k.box(0, 0, 1.5, 36, 36, 3, 'p_orange', 1); k.rev([(3, 14), (24, 10.4)], 'p_orange', axis='z', seg=22); k.rev([(24, 10.5), (40, 7.6)], 'white', axis='z', seg=22); k.rev([(40, 7.5), (68, 2.8), (70, 2)], 'p_orange', axis='z', seg=22); return k


def tyres():
    k = Kit('tyres')
    for i in range(4): k.rev([(-10, 20), (-10, 29), (-7, 32), (7, 32), (10, 29), (10, 20), (8, 18), (-8, 18), (-10, 20)], 'tyre', (i % 2) * 3 - 1.5, 10.5 + i * 20.5, (i % 3) * 2 - 2, 'z', 28, smooth=50)
    return k


def bollard():
    k = Kit('bollard'); k.rev([(0, 30), (3, 30), (5, 20), (30, 18), (38, 22), (42, 30), (47, 31), (52, 27), (54, 0)], 'p_yellow', axis='z', seg=26, smooth=50); k.rev([(-.2, 36), (2.4, 36), (2.5, 30)], 'rusty', axis='z', seg=26); return k


def chair():
    """플라스틱 의자"""
    k = Kit('chair'); 
    for sx in (-1, 1):
        for sy in (-1, 1): k.sweep([(sx * 23, sy * 21, 0), (sx * 20, sy * 18, 42)], 1.9, 'p_red', 8, .7)
    k.loft([(0, 0, 41, 20, 19, 0, 5), (0, 0, 43, 21, 20, 0, 5), (0, 0, 44, 20, 19, 0, 5)], 'p_red', 24); return k


def table():
    """노가리집 드럼 테이블"""
    k = Kit('table'); k.rev([(0, 27), (1.6, 28.6), (27, 28), (28, 29), (30, 29), (31, 28), (57, 28), (58, 29), (60, 29), (61, 28), (70, 28)], 'galv', axis='z', seg=28, smooth=50); k.rev([(70, 38), (70.4, 40), (72.4, 40), (73, 39), (73, 0)], 'galv', axis='z', seg=36, smooth=40)
    k.rev([(73, 3.1), (87, 3.1), (92, 1.4), (97, 1.4), (97.2, 0)], 'soju', 12, 0, 6, 'z', 16); k.rev([(80, 3.2), (86, 3.2)], 'white', 12, 0, 6, 'z', 16)
    for x, y in ((-6, 12), (-14, -8), (6, -14)): k.rev([(73, 1.9), (78.5, 2.4), (78.5, 2.1), (74, 1.5), (74, 0)], 'clearpl', x, 0, y, 'z', 14)
    k.rev([(73, 9), (74.5, 11), (75, 11), (74, 8), (74, 0)], 'white', -2, 0, 0, 'z', 22); return k


def trash():
    """종량제 봉투 더미"""
    k = Kit('trash')
    for x, y, r, h, c in ((0, 0, 26, 44, 'p_white'), (38, 8, 22, 36, 'p_yellow'), (12, 32, 24, 34, 'p_white')):
        P = []
        for i in range(15): t = i / 14; q = r * math.sin(pi * (.16 + t * .78)) ** .55; P.append((x + 1.2 * math.sin(i * 1.3), y + 1.2 * math.cos(i * 1.1), h * t, q * (1 + .03 * math.sin(i * 2.1)), q * (1 + .03 * math.cos(i * 1.7)), 0, 2.2))
        k.loft(P, c, 20); k.sweep([(x, y, h - 2), (x - 5, y + 3, h + 7)], [2.4, 3.6], c, 8); k.sweep([(x, y, h - 2), (x + 6, y - 2, h + 6)], [2.4, 3.4], c, 8)
    return k


def press():
    """활판 인쇄기"""
    k = Kit('press'); k.box(0, 0, 40, 110, 190, 80, 'p_green', 4, seg=3); k.prof([(-80, 80, 4), (30, 80, 4), (24, 150, 14), (-60, 162, 14), (-80, 140, 10)], 96, 'p_green', 4, seg=3)
    for y, z, r in ((44, 96, 15), (62, 122, 13), (78, 94, 11), (92, 112, 8)): k.pin(-46, 46, y, z, r, 'chrome', 28)
    for s in (-1, 1): k.box(s * 50, 66, 104, 7, 78, 60, 'p_green', 3); k.pin(s * 55, s * 60, 62, 122, 18, 'dark', 24); k.pin(s * 55, s * 59, 40, 92, 26, 'dark', 28); k.pin(s * 58, s * 63, 62, 122, 6, 'chrome', 14)
    k.box(0, 108, 74, 92, 46, 3, 'galv', .5); k.box(0, 108, 82, 70, 38, 12, 'paper', .3); k.box(0, -96, 98, 86, 30, 3, 'galv', .5); k.box(0, -98, 106, 66, 26, 12, 'paper', .3)
    k.box(-58, -40, 118, 8, 40, 26, 'p_grey', 1.5); cs = ['p_red', 'p_green', 'p_yellow', 'white']
    for i in range(4): k.rev([(-1.2, 1.9), (0, 1.7)], cs[i], -62, 122, -54 + i * 9, 'x', 12)
    k.sweep([(56, -60, 120), (76, -60, 124), (78, -50, 150)], 2, 'chrome', 8); k.rev([(-4, 1), (-3, 3.5), (1, 4), (4, 2)], 'p_red', 78, 154, -49, 'z', 14); return k


def lamp_st():
    """골목 보안등 갓"""
    k = Kit('lamp_st'); k.sweep([(0, 0, 0), (0, 40, 18), (0, 90, 26), (0, 118, 22)], 2.6, 'galv', 10); k.loft([(0, 112, 22, 8, 10, 0), (0, 128, 20, 15, 24, -4), (0, 130, 15, 17, 28, -4)], 'galv', 20); k.loft([(0, 130, 15, 15, 25, -4), (0, 130, 11, 11, 20, -4)], 'screen', 20); return k


def tube_l():
    """형광등 (y 방향)"""
    k = Kit('tube_l'); k.box(0, 0, 0, 14, 124, 4, 'white', .8)
    for x in (-3.4, 3.4): k.cyl(-60, 60, 1.6, 'screen', x=x, z=-3.6, seg=12); k.box(x, 61, -3.4, 4, 2.4, 5, 'white', .5); k.box(x, -61, -3.4, 4, 2.4, 5, 'white', .5)
    return k


def forklift():
    k = Kit('forklift'); k.prof([(-105, 30, 12), (55, 26, 6), (58, 62, 8), (0, 66, 5), (-14, 96, 10), (-96, 100, 16), (-112, 74, 10)], 104, 'p_yellow', 5, seg=4); b = k.last
    for y, r in ((38, 32), (-72, 26)): k.pin(-60, 60, y, r - 2, r + 6, 'p_yellow', 26); k.cut(target=b)
    for s in (-1, 1): wheel(k, s * 46, 38, 31, 31, 18, 'p_white'); wheel(k, s * 44, -72, 25, 25, 16, 'p_white'); k.sweep([(s * 44, 44, 62), (s * 42, 30, 196), (s * 42, -78, 204), (s * 44, -92, 98)], 2.8, 'dark', 10)
    for i in range(5): k.box(0, 20 - i * 22, 202 - .4 * i, 86, 5, 3, 'dark', .8)
    k.box(0, -42, 104, 50, 46, 14, 'rubber', 4, seg=3); k.box(0, -66, 130, 48, 12, 46, 'rubber', 5, seg=3); k.sweep([(0, 36, 66), (0, 18, 112)], 2, 'dark', 8); k.sweep([(17 * math.cos(a), 14 + 7 * math.sin(a), 114 + 14 * math.sin(a)) for a in [2 * pi * q / 24 for q in range(24)]], 1.5, 'dark', 8, closed=True, up=(1, 0, 0))
    for s in (-1, 1): k.box(s * 28, 70, 118, 9, 10, 220, 'dark', 1.2); k.box(s * 26, 118, 10, 12, 92, 4, 'galv', 1); k.box(s * 26, 76, 34, 12, 5, 50, 'galv', 1)
    for z in (20, 52, 200): k.box(0, 72, z, 70, 6, 8, 'dark', 1)
    k.cyl(-1, 1, .1, 'dark') if False else None; k.rev([(0, 3.2), (112, 3.2)], 'chrome', 0, 72, 60, 'z', 12) if False else k.rev([(0, 3.2), (150, 3.2)], 'chrome', 0, 40, 68, 'z', 12); return k


def crate():
    """나무 궤짝"""
    k = Kit('crate')
    for i in range(6):
        z = 8 + i * 15.6
        for s in (-1, 1): k.box(s * 47, 0, z, 2.4, 92, 14, 'wood_l', .6); k.box(0, s * 47, z, 92, 2.4, 14, 'wood_l', .6)
        k.box(0, -39 + i * 15.6, 96.5, 96, 14, 2.4, 'wood_l', .6)
    for sx in (-1, 1):
        for sy in (-1, 1): k.box(sx * 45.4, sy * 49, 48, 9, 2.2, 96, 'wood_d', .6); k.box(sx * 49, sy * 45.4, 48, 2.2, 9, 96, 'wood_d', .6)
        k.box(0, sx * 49, 48, 118, 2, 9, 'wood_d', .5); k.last.rotation_euler = (0, 0, 0)
    for s in (-1, 1): k.box(0, s * 49, 5, 82, 2.2, 9, 'wood_d', .5); k.box(0, s * 49, 91, 82, 2.2, 9, 'wood_d', .5); k.box(s * 49, 0, 5, 2.2, 82, 9, 'wood_d', .5); k.box(s * 49, 0, 91, 2.2, 82, 9, 'wood_d', .5)
    k.parts['body'] = [o for o in k.parts['body'] if max(o.dimensions) < 110]; k.box(0, 0, 47, 90, 90, 92, 'wood_d', 0); return k


def fan():
    """선풍기"""
    k = Kit('fan'); k.rev([(0, 17), (2, 17), (3.4, 14), (4, 3)], 'aqua', axis='z', seg=24, smooth=50); k.rev([(4, 1.6), (70, 1.6)], 'white', axis='z', seg=10); k.rev([(-14, 3), (-12, 6), (0, 7), (3, 5)], 'aqua', 0, 86, seg=18)
    for r in (4, 9, 14, 19):
        for y in (4, 12): k.sweep([(r * math.cos(a), y - (3 if r < 6 else 0) * (1 if y < 6 else -1), 86 + r * math.sin(a)) for a in [2 * pi * q / 26 for q in range(26)]], .28, 'chrome', 5, closed=True, up=(0, 1, 0))
    for i in range(16): a = 2 * pi * i / 16; k.sweep([(3 * math.cos(a), 14, 86 + 3 * math.sin(a)), (19 * math.cos(a), 11, 86 + 19 * math.sin(a)), (19 * math.cos(a), 5, 86 + 19 * math.sin(a))], .22, 'chrome', 4)
    for i in range(3): a = 2 * pi * i / 3; k.loft([(3 * math.cos(a), 8, 86 + 3 * math.sin(a), 2, 2, 90), (10 * math.cos(a), 8, 86 + 10 * math.sin(a), 6, 5, 90), (16 * math.cos(a), 8, 86 + 16 * math.sin(a), 3, 3, 90)], 'aqua', 10)
    return k


ALL = [truck, vending, acunit, watertank, lpg, drum, basin, stool, shower, cart, cone, tyres, bollard, chair, table, trash, press, lamp_st, tube_l, forklift, crate, fan]
if __name__ == '__main__':
    names = sys.argv[3:]; ks = []
    for f in ALL:
        if not names or f.__name__ in names: ks.append(f().bake())
    with tempfile.TemporaryDirectory() as t: add_ao(ks, sys.argv[2], t + '/ao', .35, 128)
    emit(ks, sys.argv[1])
