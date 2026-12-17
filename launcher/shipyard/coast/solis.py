"""Build the original Solis 39 coastal cruiser. All axes are glTF world axes."""
from __future__ import annotations

import math
from pathlib import Path

from mesh import Mesh, Point, add, mix

OUT = Path(__file__).resolve().parent
NAVY = 0x1C3950
INK = 0x172F40
TEAL = 0x3A6C7D
RED = 0xB74032
OAK = 0xB78050
TEAK = 0x97603A
WHITE = 0xF5F2E3
OYSTER = 0xDFDACB
SILVER = 0xB0BEC1
CARBON = 0x47545D
ROPE = 0x5B615D
GLASS = 0x213D4B

# Hull stations. Each tuple gives distance along the keel, half beam and sheer.
STATIONS = (
    (-6.00, 1.355, 1.04), (-5.62, 1.50, 1.035), (-4.9, 1.665, 1.015),
    (-4.0, 1.79, 1.002), (-2.9, 1.885, .986), (-1.7, 1.943, .98),
    (-.65, 1.932, .972), (.5, 1.84, .977), (1.6, 1.682, 1.01),
    (2.5, 1.495, 1.069), (3.4, 1.236, 1.145), (4.3, .894, 1.23),
    (5.07, .524, 1.32), (5.66, .20, 1.399), (6., .013, 1.452),
)


def section(z):
    for (a, w0, h0), (b, w1, h1) in zip(STATIONS, STATIONS[1:]):
        if a <= z <= b:
            t = (z-a)/(b-a)
            return w0 + (w1-w0)*t, h0 + (h1-h0)*t
    raise ValueError(f"Outside hull: {z}")


def topsides(m: Mesh):
    # The antifouling curve pinches in at both ends; the stem is nearly vertical.
    def station(z, w, h, side):
        water_z = z - .18 * (z/6)**5 + .08 * (z/6)**6
        return [
            (side*w*.022, -.974+.72*(z/6)**4, z*.89),
            (side*w*.46, -.76+.54*(z/6)**4, z*.91),
            (side*w*.78, -.389+.245*(z/6)**4, z*.95),
            (side*w*.90, -.06, water_z-.032*z/6),
            (side*w*.92, .036, water_z),
            (side*w*.94, .104, water_z+.1*(z-water_z)),
            (side*w*.95, .14, water_z+.2*(z-water_z)),
            (side*w*.991, h*.69, z*.997),
            (side*w*.998, h-.143, z*.999),
            (side*w, h-.103, z),
            (side*w, h-.068, z),
            (side*w*1.004, h-.03, z),
            (side*w, h, z),
        ]

    colors = [0x343D44, 0x393F43, 0x3B4345, RED, WHITE, RED, NAVY, NAVY,
              0xBDD0CC, NAVY, INK, OAK]
    frames = [[station(z, w, h, s) for z, w, h in STATIONS] for s in (-1, 1)]
    for rows in frames:
        m.patch(rows, lambda j, i: colors[i])
    for j in (0, -1):
        m.patch([frames[0][j], frames[1][j]],
                lambda row, i: colors[i] if i < 6 else WHITE, smooth=False)
    m.patch([[a[0], b[0]] for a, b in zip(*frames)], 0x363A42)
    # A slight deck crown, bright toerail, seam and continuous wooden side deck.
    cuts = (-1, -.976, -.953, -.765, -.744, 0, .744, .765, .953, .976, 1)
    deck = [[(u*w, h+.049*(1-u*u), z) for u in cuts] for z, w, h in STATIONS]
    m.patch(deck, lambda j, i: [OAK, WHITE, 0xCCA578, OYSTER, WHITE,
                                WHITE, OYSTER, 0xCCA578, WHITE, OAK][i], "Timber")
    for s in (-1, 1):
        rail = [(s*w*.988, h+.025, z) for z, w, h in STATIONS]
        m.line(rail, .025, OAK, "Timber", 5)
        # Fixed, dark, chamfered hull portlights follow the hull instead of floating.
        for z0, z1 in ((-3.59, -2.77), (-1.78, -.28), (-.15, 1.22), (2.48, 3.43)):
            def port(t, y):
                z = z0 + (z1-z0)*t
                w, h = section(z)
                return s*(w*(.956+.051*y)+.009), h*y, z
            m.patch([[port(t, .551+.014*t-d), port(t, .551+.014*t+d)]
                     for t, d in ((0, .022), (.07, .085), (.49, .085),
                                  (.93, .085), (1, .022))], GLASS, "Glass")
        # Lifelines pass through the pulpit and a swept pushpit at the stern.
        path = []
        for z in (-5.93, -5.17, -3.58, -1.93, -.31, 1.33, 2.99, 4.5, 5.38, 5.93):
            w, h = section(z)
            x = s*(w*.972-.012)
            foot = (x, h, z)
            tip = (x, h+.61, z)
            m.tube(foot, tip, .017, SILVER, n=5)
            m.tube(foot, mix(foot, tip, .13), .034, CARBON, n=5)
            path.append(tip)
        m.line(path, .011, SILVER, n=3)
        m.line([add(p, (0, -.282, 0)) for p in path], .008, SILVER, n=3)
        for start, end in ((0, 1), (-3, -1)):
            m.line(path[start:end+1 if end != -1 else None], .024, SILVER)
        m.tube(path[0], (s*.69, 1.65, -5.92), .026, SILVER)
        m.tube((s*.69, 1.65, -5.92), (s*.69, 1.05, -5.92), .022, SILVER)
        m.tube(path[-1], (0, 2.07, 5.99), .028, SILVER)
        for z in (-5.44, -.92, 4.92):
            w, h = section(z)
            x = s*w*.904
            m.block((x, h+.041, z), (.058, .076, .116), CARBON, "Alloy")
            m.block((x, h+.092, z), (.074, .031, .248), SILVER, "Alloy")
    # A bolted stem cap and a continuous bright rub strip at the cutwater.
    m.line([(0, .083, 5.903), (0, .97, 5.996), (0, 1.455, 6)], .024, SILVER)
    m.block((0, 1.467, 5.8), (.21, .069, .405), SILVER, "Alloy")
    m.tube((-.12, 1.51, 5.895), (.12, 1.51, 5.895), .055, CARBON, n=8, caps=True)
    # Narrow fin and swept rudder keep the model coherent below a rolling swell.
    m.patch([[(s*w, y, z) for s, z in ((-1, a), (-1, b), (1, b), (1, a))]
             for y, w, a, b in ((-.75, .15, -1.6, .53), (-2.08, .094, -1.31, -.42))],
            INK, close=True, smooth=False)
    m.tube((0, -2.07, -1.86), (0, -2.07, .07), .185, CARBON, "Enamel", 8, .061, True)
    m.patch([[(-.06, -.28, -5.03), (.06, -.28, -4.39)],
             [(-.06, -1.78, -5.21), (.06, -1.78, -4.78)]], INK)


def cabin(m: Mesh):
    # Curved roof and wraparound ribbon of smoked coachroof glazing.
    sections = [(-2.53, 1.12, 1.635), (-2.28, 1.205, 1.69), (-1.72, 1.221, 1.745),
                (-.60, 1.179, 1.763), (.55, 1.047, 1.723), (1.67, .887, 1.62),
                (2.53, .649, 1.443), (3.15, .424, 1.199)]

    def frame(z, w, h):
        return [(-w, .99, z), (-w, h-.385, z), (-w*.968, h-.31, z),
                (-w*.904, h-.102, z), (-w*.918, h-.072, z), (-w*.84, h, z),
                (-w*.62, h+.047, z), (0, h+.09, z), (w*.62, h+.047, z),
                (w*.84, h, z), (w*.918, h-.072, z), (w*.904, h-.102, z),
                (w*.968, h-.31, z), (w, h-.385, z), (w, .99, z)]
    rows = [frame(*f) for f in sections]
    for i in range(14):
        if i in (2, 11):
            m.patch([row[i:i+2] for row in rows], lambda j, k:
                    (0x2F4855 if j in (1, 3, 4) else GLASS) if j < 6 else WHITE, "Glass")
        else:
            m.patch([row[i:i+2] for row in rows], OYSTER if i in (0, 13) else WHITE)
    for row in (rows[0], rows[-1]):
        m.patch([row[:7], row[14:7:-1]], WHITE)
        m.tri(row[6], row[7], row[8], WHITE)
    for side in (-1, 1):
        for i in (1, 3, 5):
            z, w, h = sections[i]
            m.tube((side*w*.978, h-.325, z), (side*w*.909, h-.092, z), .029, WHITE)
        m.line([(side*.718*w, h+.07, z) for z, w, h in sections[1:6]],
               .024, TEAK, "Timber", 5)
    for z, h, span in ((-1.59, 1.824, 1.05), (-.38, 1.843, .82), (1.235, 1.771, .58)):
        m.block((0, h, z), (span, .074, .625), SILVER, "Alloy")
        m.block((0, h+.045, z), (span-.082, .027, .543), GLASS, "Glass")
    m.block((0, 1.316, -2.539), (.852, .599, .061), TEAK, "Timber")
    m.block((0, 1.348, -2.579), (.732, .52, .037), GLASS, "Glass")
    m.block((0, 1.423, -2.604), (.723, .048, .028), OAK, "Timber")
    # Cockpit sole, teak benches and stern swim platform.
    m.block((0, 1.054, -4.315), (1.521, .056, 3.237), TEAK, "Timber")
    for i in range(-5, 6):
        m.block((i*.136, 1.085, -4.315), (.121, .014, 3.221),
                0xC89864 if i%3 else 0xB78A5B, "Timber")
    m.block((0, .505, -6.011), (2.265, .527, .056), INK)
    m.block((0, .526, -6.047), (2.10, .448, .027), OAK, "Timber")
    for s in (-1, 1):
        x = s*1.022
        m.block((x, 1.18, -3.62), (.604, .388, 2.133), WHITE)
        m.block((x, 1.394, -3.644), (.562, .055, 2.031), OAK, "Timber")
        m.block((s*1.324, 1.361, -3.531), (.125, .538, 2.24), WHITE)
        m.block((s*1.324, 1.641, -3.531), (.148, .044, 2.24), TEAK, "Timber")
        for z in (-2.837, -4.46):
            p = (s*1.342, 1.669, z)
            for y, r, h, c in ((0, .117, .052, CARBON), (.052, .083, .114, SILVER),
                               (.166, .111, .028, CARBON)):
                m.tube(add(p, (0, y, 0)), add(p, (0, y+h, 0)), r, c, n=8, caps=True)
        # Twin carbon wheel pedestals, set far enough apart for a walk-through.
        x = s*.812
        m.tube((x, 1.055, -5.005), (x, 1.766, -5.216), .098, WHITE,
               "Enamel", 6, .064, True)
        hub = (x, 1.58, -5.263)
        m.tube((x, 1.58, -5.076), hub, .058, SILVER, n=8, caps=True)
        rim = [add(hub, (.406*math.cos(t), .406*math.sin(t), -.075*math.sin(t)))
               for t in (math.tau*i/20 for i in range(21))]
        m.line(rim, .021, INK, "Timber", 5)
        for p in rim[:-1:4]:
            m.tube(hub, p, .011, SILVER, n=4)
        m.block((x, 1.798, -5.22), (.257, .16, .12), CARBON)
        m.block((x, 1.809, -5.287), (.212, .109, .023), GLASS, "Glass")
    # Orange and ivory rescue ring lashed to starboard pushpit.
    ring = [(1.007+.264*math.cos(t), 1.463+.264*math.sin(t), -5.973)
            for t in (math.tau*i/20 for i in range(21))]
    for i, (a, b) in enumerate(zip(ring, ring[1:])):
        m.tube(a, b, .058, WHITE if i%5 == 1 else RED, "Timber", n=6)
