"""Kestrel 74, an original long-range rescue carrier. Run inside Blender."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from detailing import fit_service_panels
from export import deliver
from kit import (
    EX,
    EY,
    A,
    B,
    C,
    F,
    G,
    I,
    K,
    L,
    M,
    Matrix,
    R,
    S,
    V,
    W,
    box,
    code,
    cos,
    fin,
    line,
    loft,
    panels,
    pi,
    plate,
    poly,
    rail,
    rod,
    sin,
    turbine,
)

# Main pressure cabin, lower service keel and faceted prow.
spine = [
    (-40, 1.05, -0.75, 0.15),
    (-38, 2.7, -1.45, 1),
    (-34, 4.45, -2.3, 1.64),
    (-29, 5.3, -2.65, 1.91),
    (-23, 5.95, -2.94, 2.48),
    (-17, 6.5, -3.5, 3.1),
    (-11, 7.22, -3.75, 3.5),
    (-6, 7.55, -3.8, 3.7),
    (1, 7.88, -3.65, 3.8),
    (7, 7.98, -3.78, 3.65),
    (13, 7.74, -3.72, 3.7),
    (20, 7.15, -3.4, 3.65),
    (26, 6.46, -3.2, 3.1),
    (31, 5.4, -2.6, 2.75),
    (34, 4.2, -1.65, 1.9),
]
loft(spine, K)
porcelain = [W, W, S, M, F, M, S, W]
grey = [S, S, M, F, K, F, M, S]
orange = [R, R, R, F, K, F, R, R]
panels(
    spine,
    [
        grey,
        porcelain,
        porcelain,
        orange,
        porcelain,
        grey,
        porcelain,
        grey,
        porcelain,
        porcelain,
        grey,
        porcelain,
        orange,
        grey,
    ],
)
loft(
    [
        (-34, 1.3, -2.6, -1),
        (-21, 3.5, -4.4, -1.9),
        (14, 4.1, -5.7, -2),
        (28, 2.9, -4.9, -1.5),
        (34, 1.5, -2.4, -0.2),
    ],
    F,
)
for j in range(5):
    y = -17 + 8 * j
    box((0, y, -4.26), (6.65, 7.69, 1.62), M, 0.28)
    box((0, y, -5.12), (5.45, 6.4, 0.17), F)
    for x in (-2.3, 2.3):
        box((x, y, -5.24), (0.24, 5.94, 0.13), R)
# Faceted bridge, contrasting window frames, dark canopy.
bridge = [
    (-33, 1.65, 1.2, 2.01),
    (-29.5, 3, 1.52, 3.32),
    (-25.4, 3.74, 1.91, 4.87),
    (-23.1, 3.91, 2.2, 5.12),
    (-20, 3.85, 2.25, 5.32),
    (-16.7, 3.5, 2.65, 5.39),
    (-12.6, 2.25, 2.9, 4.93),
    (-9.2, 1.3, 3.15, 3.61),
]
loft(bridge, F)
panels(
    bridge,
    [
        [W, W, M, S, F, S, M, W],
        [G, G, G, F, F, F, G, G],
        [G, G, G, F, F, F, G, G],
        [M, G, G, S, F, S, G, G],
        [W, S, S, S, F, S, S, S],
        grey,
        porcelain,
    ],
    extra=0.10,
)
for s in (-1, 1):
    line(
        [(s * 1.94, -29.4, 3.46), (s * 2.53, -25.45, 5.01), (s * 2.62, -23, 5.28), (s * 2.52, -20.1, 5.42)], 0.10, M
    )
    line(
        [(s * 3.07, -29.45, 2.95), (s * 3.83, -25.3, 4.16), (s * 3.97, -23.1, 4.38), (s * 3.92, -20.0, 4.5)],
        0.075,
        S,
    )
    line([(s * 0.09, -29.46, 3.47), (s * 0.09, -25.38, 5.0), (s * 0.09, -23, 5.23)], 0.07, W)
    for y in (-25.5, -23.05):
        rail((s * 2.52, y, 5.09), (s * 3.96, y, 4.2), 0.095, M)
    for i in range(3):
        box((s * (3.87 - i * 0.06), -19.4 + i * 0.57, 3.85), (0.15, 0.29, 0.49), L)
    # Optics, rescue access ladders and landing lamps
    box((s * 1.15, -39.14, -0.18), (0.72, 0.78, 0.41), F, 0.11)
    box((s * 1.15, -39.56, -0.18), (0.48, 0.12, 0.23), L)
    for i in range(6):
        box((s * 3.74, -33.2 + i * 0.46, 1.07 + i * 0.082), (0.88, 0.18, 0.26), F, 0.035)
box((0, -39.92, -0.22), (1.65, 0.35, 0.38), K, 0.07)
for x in (-0.56, 0, 0.56):
    box((x, -40.11, -0.21), (0.21, 0.05, 0.12), C)
# Spine is broken into modular, ribbed service hatches down its centerline.
for j in range(5):
    y = -7.4 + j * 6.7
    box((0, y, 3.82), (6.81, 6.44, 0.81), F, 0.21)
    box((0, y, 4.21), (5.84, 5.77, 0.51), S if j in (1, 4) else W, 0.15)
    for s in (-1, 1):
        box((s * 2.1, y, 4.5), (1.09, 4.15, 0.17), F)
        for k in range(8):
            box((s * 2.12, y - 1.7 + 0.48 * k, 4.61), (0.92, 0.16, 0.16), M)
        box((s * 3.6, y, 4.01), (0.32, 5.98, 0.36), R if j in (0, 3) else S, 0.07)
        for n in (-1, 1):
            box((s * 1.1, y + n * 2.32, 4.48), (0.37, 0.34, 0.10), M)
    box((0, y, 4.53), (1.17, 4.2, 0.16), S)
    box((0, y - 1.72, 4.64), (0.92, 0.33, 0.07), R)
for x in (-4.25, 4.25):
    for y in (-4.1, 3.4, 10.8, 17.9):
        box((x, y, 3.82), (0.91, 5.85, 0.8), M, 0.09)
        box((x, y, 4.27), (0.55, 4.31, 0.17), K)
        for i in range(4):
            box((x, y - 1.74 + i * 1.16, 4.4), (0.63, 0.21, 0.08), I)
# Twin superstructure nacelles roped to the pressure hull with a cranked wing.
for s in (-1, 1):

    def wing(outline, b, t, m, edge=None, tilt: float = 0, s=s):
        plate([(s * x, y) for x, y in outline], b, t, m, edge, tilt)

    wing(
        [(4.5, -18), (8.5, -15), (22, 2.7), (26.6, 13.3), (26.8, 21), (19, 22.4), (11, 27), (4.8, 27)],
        -1.75,
        1.1,
        F,
        M,
        0.011,
    )
    wing(
        [(5.4, -17.5), (8.85, -14), (21.86, 3.07), (26.21, 13.5), (26.3, 19.9), (19.7, 21.35), (5.55, 23.4)],
        1.11,
        1.36,
        S,
        M,
        0.011,
    )
    wing(
        [(6, -16.65), (8.72, -13.5), (21.56, 3.27), (25.85, 13.4), (25.9, 19.45), (19.65, 20.95), (6.07, 22.96)],
        1.35,
        1.5,
        W,
        F,
        0.011,
    )
    wing([(7.1, -15.15), (8.53, -13.61), (21.65, 3.58), (22.09, 4.83), (8.15, -12.48)], 1.51, 1.61, R, F, 0.011)
    wing(
        [(18.2, 0.12), (20.32, 2.95), (25.73, 14.3), (25.8, 18.9), (22.65, 19.48), (17.8, 13.75)],
        1.5,
        1.65,
        S,
        F,
        0.011,
    )
    wing(
        [(22.44, 6.85), (23.1, 8.18), (25.94, 14.05), (25.98, 19.46), (24.72, 19.74), (24.65, 14.5)],
        1.67,
        1.73,
        R,
        F,
        0.011,
    )
    for j in range(4):
        box((s * (19.3 + j * 1.65), 20.4 - j * 0.28, 1.87), (1.57, 2.87, 0.32), M, 0.08)
    # Outboard vertical lift packages: deep intake discs with a copper hub and safety cage.
    for j, (x, y, rad) in enumerate(((21, 11.1, 2.25), (9.0, -6.0, 1.68))):

        def fan(h1, h2, r, m, s=s, x=x, y=y):
            rod((s * x, y, h1), (s * x, y, h2), r, m, 24)

        fan(1.34, 1.98, rad + 0.20, F)
        fan(1.99, 2.12, rad + 0.12, M)
        fan(2.13, 2.16, rad - 0.12, K)
        for k in range(14):
            a = k * pi / 7
            box(
                (s * x + cos(a) * rad * 0.51, y + sin(a) * rad * 0.51, 2.22),
                (rad * 0.73, 0.19, 0.085),
                I,
                0,
                Matrix.Rotation(a + 0.21, 3, "Z"),
            )
        fan(2.19, 2.34, rad * 0.28, B)
        fan(2.34, 2.45, rad * 0.17, F)
        for k in range(8):
            a = k * pi / 4
            rail(
                (s * x + cos(a) * 0.45, y + sin(a) * 0.45, 2.43),
                (s * x + cos(a) * rad, y + sin(a) * rad, 2.22),
                0.04,
                M,
            )
    # Twin-boom engine pods taper up from armored intake brows.
    x = s * 13.2
    boom = [
        (-13, 1.28, -0.13, 1.72),
        (-9.65, 2.79, -1.11, 2.48),
        (-5, 3.55, -2.15, 3.03),
        (-1, 4.15, -2.85, 3.6),
        (4.25, 4.6, -3.31, 4.28),
        (10.6, 4.85, -3.54, 4.96),
        (15.4, 4.9, -3.64, 5.28),
        (20.9, 4.84, -3.65, 5.14),
        (24.5, 4.36, -3.5, 4.75),
        (27.4, 4.06, -3.24, 4.14),
        (31.5, 3.91, -3.01, 3.78),
        (35.25, 3.57, -2.72, 3.42),
    ]
    loft(boom, K, x)
    panels(
        boom,
        [grey, porcelain, orange, porcelain, grey, porcelain, porcelain, orange, grey, porcelain, grey],
        x,
        0.14,
    )
    # Engine maintenance steps and external conduits.
    for r in range(4):
        z = -0.37 + r * 0.36
        line(
            [
                (x + s * 4.35, 1.9, z),
                (x + s * 5.05, 5.1, z),
                (x + s * 5.24, 16.9, z),
                (x + s * 4.96, 21.1, z),
                (x + s * 4.36, 24.1, z),
            ],
            0.12,
            I if r == 2 else F,
            8,
        )
    for y in (6.3, 10.2, 14.31, 18.34):
        box((x + s * 5.12, y, 0.1), (0.53, 0.47, 2.14), S, 0.10)
        box((x + s * 5.41, y, 0.15), (0.08, 0.22, 0.83), R)
    # Shell blisters and dorsal VHF shrouds.
    intake = [
        (-9.2, 0.62, 1.84, 2.85),
        (-3.6, 1.68, 2.68, 4.64),
        (2.1, 2.31, 3.04, 5.72),
        (8.9, 2.45, 3.59, 6.02),
        (14.2, 1.95, 4.14, 5.97),
        (16.95, 1.05, 4.5, 5.21),
    ]
    loft(intake, F, x)
    panels(intake, [grey, porcelain, grey, porcelain, orange], x, 0.06)
    for k in range(9):
        y = 1.75 + k * 0.66
        box((x, y, 5.78 + k * 0.03), (3.1, 0.51, 0.15), F)
        box((x, y, 5.9 + k * 0.03), (2.84, 0.18, 0.15), I, 0, Matrix.Rotation(0.15, 3, "X"))
    box((x, -12.96, 0.78), (1.78, 0.19, 1.07), K, 0.08)
    for k in range(3):
        box((x - 0.54 + k * 0.54, -13.075, 0.76), (0.25, 0.09, 0.66), L if k == 1 else M)
    # A metallic, dark-fluted engine stack.
    turbine(x, 38.0, 0.35, 3.45)
    for j in range(10):
        a = 2 * pi * j / 10
        rail(
            (x + cos(a) * 3.63, 32.5, 0.38 + sin(a) * 3.63),
            (x + cos(a) * 3.78, 36.8, 0.38 + sin(a) * 3.78),
            0.13,
            B if j in (1, 6) else I,
        )

    # Splayed tail surfaces, graphite inset, anti-collision stripe and lamp.
    def plane(px, s=s):
        return [(s * (12.85 + 0.35 * z), y, z) for y, z in px]

    fin(
        plane(
            [
                (14.8, 4.48),
                (20.9, 7.9),
                (28.1, 13.5),
                (31.6, 13.32),
                (30.25, 7.65),
                (35, 3.2),
                (31, 3.9),
                (22.4, 4.38),
            ]
        ),
        0.73,
        S,
        F,
    )
    for side in (-1, 1):

        def skin(yz, m, ofs=0.377, side=side):
            poly([V(a) + EX * (side * ofs) for a in plane(yz)], m, normal=EX * side)

        skin([(17.8, 5.18), (21.8, 7.78), (28.4, 12.92), (30.91, 12.81), (29.85, 7.1), (31.11, 5.01)], W)
        skin([(23.4, 8.97), (26, 10.98), (30.65, 11.42), (30.27, 9.38)], R, 0.389)
        skin([(28.45, 12.87), (31.56, 13.21), (30.23, 7.3), (29.48, 6.67)], F, 0.397)
    box((s * 17.54, 29.99, 13.49), (0.76, 1.26, 0.18), A, 0.06)
    for y in (26.45, 27.75, 29.05):
        box((x, y, 4.33 - (y - 26) * 0.095), (3.9, 0.96, 0.31), M, 0.09)
    # Wing-tip retro rockets and running lights.
    tip = [
        (5, 0.39, 1.11, 1.63),
        (9, 1.45, -0.4, 2.93),
        (14, 1.96, -0.56, 3.13),
        (19, 1.89, -0.66, 2.99),
        (24, 1.46, -0.61, 2.1),
        (25.1, 1.22, -0.48, 1.89),
    ]
    loft(tip, K, s * 26.5)
    panels(tip, [grey, orange, porcelain, grey, porcelain], s * 26.5, 0.055)
    turbine(26.5 * s, 26.55, 0.71, 1.29)
    box((s * 28.46, 15.35, 1.16), (0.31, 2.57, 0.51), F, 0.11)
    box((s * 28.64, 15.35, 1.16), (0.075, 2.16, 0.28), A if s < 0 else C)
    # Fore service booms with swept bone-white leading edge and transverse strobe.
    wing([(3.1, -32.6), (4.28, -30), (11.8, -17.4), (12.22, -14.9), (7.55, -15.78), (4.55, -22)], -0.65, 0.2, M, K)
    wing(
        [(3.87, -31.15), (4.8, -29.5), (11.46, -17.61), (11.59, -15.42), (7.7, -16.21), (4.63, -21.92)],
        0.22,
        0.41,
        W,
        S,
    )
    wing([(6.68, -25.47), (7.67, -23.77), (8.71, -17.03), (7.68, -16.6)], 0.43, 0.47, R)
    box((s * 11.17, -16.35, 0.3), (1.21, 3.88, 1.15), F, 0.20)
    box((s * 11.18, -18.33, 0.37), (0.84, 0.15, 0.48), L)
    for n in range(3):
        rail((s * (10.8 + n * 0.37), -17.9, 0.09), (s * (10.8 + n * 0.37), -21.58 + n * 0.83, 0.09), 0.079, I)
    # Lift cages and detachable re-entry packs on the underside.
    for k in range(3):
        tr = Matrix.Rotation(-s * 0.13, 3, "Y")
        box((s * 9, 1.7 + k * 7.1, -2.8), (4.4, 6.85, 3.5), F, 0.42, tr)
        box((s * 9, 1.7 + k * 7.1, -4.42), (3.81, 6.42, 0.74), R if k == 1 else S, 0.24, tr)
        box((s * 9, 1.7 + k * 7.1, -4.89), (1.85, 3.54, 0.22), K, 0.1, tr)
    # Connected flank glazing cut into the main hull.
    for k in range(13):
        y = -18.0 + k * 3.37
        width = 6.55 + max(0, min(1, (y + 18) / 12)) * 1.08 - max(0, y - 12) * 0.047
        if y > 16:
            continue
        box((s * (width + 0.06), y, 0.31), (0.85, 2.85, 1.92), F, 0.15)
        box((s * (width + 0.5), y, 0.45), (0.13, 2.44, 0.96), G)
        for j in range(3):
            box((s * (width + 0.585), y - 0.76 + 0.76 * j, 0.51), (0.04, 0.42, 0.27), L if (j + k) % 4 != 0 else K)
# Rendezvous docking collar and beacons, cabin RCS pack, finned rear intercooler.
for z1, z2, r, m in (
    (3.0, 4.13, 3.1, F),
    (4.12, 4.42, 2.89, I),
    (4.41, 4.75, 2.66, R),
    (4.76, 4.88, 2.02, K),
    (4.88, 5.07, 1.69, M),
    (5.07, 5.14, 1.37, S),
):
    rod((0, 26, z1), (0, 26, z2), r, m, 32)
for k in range(16):
    a = 2 * pi * k / 16
    x, y = 2.45 * cos(a), 26 + 2.45 * sin(a)
    box((x, y, 4.82), (0.47, 0.39, 0.21), I if k % 4 else L, 0, Matrix.Rotation(a, 3, "Z"))
for s in (-1, 1):
    turbine(s * 2.04, 35.1, 0.02, 1.65)
    for k in range(4):
        x = s * (4.05 + 0.24 * k)
        box((x, -14.2 + k * 0.49, 3.36), (0.14, 0.23, 1.1), M)
        rail((x, -14.2 + k * 0.49, 3.85), (x, -14.2 + k * 0.49, 5.05 + 0.45 * k), 0.04, I)
    for k in range(6):
        box((s * 6.12, -17 + k * 0.8, 1.96), (0.6, 0.42, 0.42), M)
    # Large service rescue roundel with an octagonal field and off-axis cross.
    x = s * 13.2
    for z1, z2, r, m in ((5.12, 5.46, 2.36, F), (5.46, 5.49, 2.2, R)):
        rod((x, 18.52, z1), (x, 18.52, z2), r, m, 24)
    box((x, 18.52, 5.55), (3.54, 1.01, 0.09), W)
    box((x, 18.52, 5.56), (1.01, 3.54, 0.09), W)
code((0, -18.34, 5.60), EX, EY, 0.88)
for s in (-1, 1):
    code((s * 26.53, 16.4, 3.255), EX, EY, 0.83)
    for k in range(3):
        box((s * 26.52, 18.03 + 0.24 * k, 3.246), (1.98, 0.11, 0.047), K if k < 2 else R)
    # Side service stripes visible from a low orbit.
    for k in range(5):
        width = 5.66 + 0.083 * k
        box((s * width, -24.68 + k * 0.61, -0.11), (0.41, 0.27, 0.81), F, 0.03)
    box((s * 4.4, -34.27, -0.15), (0.28, 1.44, 0.39), L, 0.04)

fit_service_panels(spine, boom, intake, tip)
deliver("kestrel", "Kestrel 74")
