"""Surface-fit maintenance plates, insulation, glazing and identification."""

from kit import A, B, F, G, I, K, L, M, Matrix, R, S, Skin, W, box, line, rod


# The sides of each tapered profile carry a different work pattern. Use exact
# surface interpolation rather than bypassing a sloped panel with a flat decal.
def armor(rows, xc, gap, booms=False):
    for idx in range(1, len(rows) - 1):
        for side in (1, 2, 3, 5, 6, 7):
            face = Skin(rows, idx, side, xc, gap)
            if face.width < 0.72:
                continue
            edge = 0.036 / face.width
            phase = (idx + side + (1 if booms else 0)) % 5
            face.mark(0.057, 0.04, edge, 0.91, 0.018, M)
            face.mark(0.94, 0.05, edge, 0.89, 0.018, M)
            face.mark(0.055, 0.04, 0.89, 0.028 / face.length, 0.019, F)
            # Black recesses and flush ceramic hatches.
            if side in (1, 7):
                if phase == 2:
                    face.grille(0.17, 0.17, 0.45, 0.62, 7)
                elif phase == 0:
                    face.door(0.19, 0.22, 0.59, 0.52, paint=W if idx % 2 else S)
                elif phase == 1:
                    face.mark(0.23, 0.25, 0.51, 0.022, 0.022, F)
                    face.mark(0.23, 0.27, 0.28, 0.025, 0.023, M)
                    for j in range(3):
                        face.mark(0.23 + j * 0.116, 0.63, 0.083, 0.101, 0.024, R if j == 0 else F)
                elif phase == 3:
                    face.inset(0.19, 0.12, 0.25, 0.64, 0.05, M, K, 0.05)
                    face.mark(0.235, 0.25, 0.16, 0.23, 0.068, K)
                    face.mark(0.235, 0.50, 0.16, 0.16, 0.068, L)
                else:
                    face.mark(0.43, 0.04, 0.017, 0.90, 0.019, M)
                    face.mark(0.41, 0.23, 0.057, 0.13, 0.026, F)
                    face.mark(0.41, 0.69, 0.057, 0.13, 0.026, F)
            elif side in (2, 6):
                if booms and idx in (3, 4, 5, 6):
                    face.inset(0.15, 0.08, 0.65, 0.84, 0.096, K, M, 0.087)
                    face.inset(0.23, 0.12, 0.49, 0.76, 0.11, F)
                    for k in range(5):
                        face.mark(0.28, 0.161 + k * 0.138, 0.37, 0.091, 0.125, G if k % 3 else L)
                        face.mark(0.325, 0.171 + k * 0.138, 0.085, 0.069, 0.141, L if k % 4 else K)
                elif phase % 2:
                    face.door(0.14, 0.17, 0.73, 0.62, 0.11, S)
                elif face.width > 1.28:
                    face.grille(0.18, 0.16, 0.60, 0.67, 8)
            elif phase in (2, 3):
                face.inset(0.14, 0.16, 0.7, 0.66, 0.034, F, K, 0.059)
                face.mark(0.20, 0.19, 0.58, 0.59, 0.047, M)
                face.mark(0.42, 0.29, 0.15, 0.29, 0.054, K)
                face.mark(0.481, 0.31, 0.051, 0.25, 0.062, A if idx % 4 == 1 else I)
            # Recessed structural fasteners at major pressure joints.
            if side in (1, 7) and face.width > 1.2:
                for u in (0.1, 0.86):
                    for t in (0.105, 0.87):
                        face.mark(u, t, 0.043, 0.027, 0.029, F)


def fit_service_panels(spine, boom, intake, tip):
    armor(spine, 0, 0.08)
    for side in (-1, 1):
        armor(boom, 13.2 * side, 0.14, True)
        for n in (1, 2, 3, 4):
            for k in (1, 7):
                skin = Skin(intake, n, k, 13.2 * side, 0.06)
                skin.mark(0.17, 0.065, 0.62, 0.028, 0.024, F)
                if n == 3:
                    skin.grille(0.17, 0.21, 0.68, 0.56, 5)
                else:
                    skin.mark(0.24, 0.62, 0.50, 0.04, 0.047, M)
                    skin.mark(0.24, 0.68, 0.28, 0.05, 0.047, F)
        # Visible cables between wedge-fairing lugs, toggle latches, slat gaps.
        for y in (-3, 3.7, 10.4, 17.1):
            for j in range(3):
                x = side * (6.02 + 0.39 * j)
                line(
                    [
                        (x, y - 2.2, 3.08),
                        (x - side * 0.18, y - 1.5, 3.68),
                        (x - side * 0.23, y + 1.4, 3.67),
                        (x, y + 2, 3.05),
                    ],
                    0.101,
                    B if j == 2 else F,
                )
            for j in (-1, 1):
                box((side * 6.19, y + 1.22 * j, 3.65), (1.49, 0.19, 0.23), I, 0.05)
        # Narrow rescue-cabin rows above the cockpit cheek.
        for row in range(5):
            y = -22.64 + row * 1.38
            x = side * (5.35 + row * 0.143)
            box((x, y, 2.05 + 0.094 * row), (0.69, 1.13, 0.35), F, 0.097)
            box((x, y, 2.24 + 0.094 * row), (0.37, 0.83, 0.06), L if row in (0, 1, 3) else G)
        # Root fairing weather strip and glare shield.
        for k in (1, 7):
            skin = Skin(tip, 2, k, 26.5 * side, 0.055)
            skin.grille(0.13, 0.19, 0.69, 0.54, 6)
        # Radiator relief on the tail nacelles and maintenance rails.
        for j in range(3):
            x = side * (11.6 + j * 0.45)
            line(
                [(x, 21.8, 4.39), (x, 23.1, 5.12), (x, 24.91, 4.97), (x, 29.0, 4.23), (x, 31.91, 3.77)],
                0.125,
                F if j != 1 else B,
            )
        for j in range(8):
            x = side * 19.07
            y = 4.24 + j * 0.31
            box((x, y, 1.936), (1.65, 0.165, 0.10), F)
        # Medical-station warning marks and cleats on the wing's leading edge.
        for j in range(4):
            x = side * (21.01 + j * 0.55)
            y = 15.85
            box((x, y, 1.94), (0.23, 2.14, 0.085), F, 0, Matrix.Rotation(side * 0.23, 3, "Z"))
        for x, y in ((20.33, 14.18), (21.83, 14.18), (20.33, 17.44), (21.83, 17.44)):
            box((x * side, y, 1.94), (1.22, 0.13, 0.09), R)
        # Shallow, chamfered compressor gear bays visible below flight deck.
        for k in range(2):
            x = side * 13.2
            y = -0.35 + k * 15
            box((x, y, -3.69), (4.63, 7.81, 1.35), F, 0.36)
            box((x, y, -4.31), (4.03, 6.89, 0.46), M, 0.13)
            box((x, y, -4.54), (3.11, 5.61, 0.33), K, 0.11)
            for j in range(6):
                box((x, y - 2.11 + j * 0.82, -4.74), (2.93, 0.33, 0.26), I if j % 3 else B, 0.07)
        # Sensor masts on the outboard flight deck.
        for j in range(3):
            x = side * (25.97 + j * 0.41)
            rod((x, 12.05, 2.92), (x, 12.3, 3.54), 0.16, F, 8, 0.10)
            rod((x, 12.3, 3.54), (x, 12.97, 4.02 + j * 0.34), 0.067, M, 6, 0.037)
        for j in range(3):
            u = 0.195 + j * 0.155
            face = Skin(boom, 8, 1 if side > 0 else 7, side * 13.2, 0.14)
            face.inset(u, 0.49, 0.10, 0.43, 0.123, K, F, 0.116)
            face.mark(u + 0.019, 0.59, 0.059, 0.22, 0.145, A)
        # De-icing panels over the primary housings.
        skin = Skin(boom, 5, 0, side * 13.2, 0.14)
        for u in (0.02, 0.905):
            skin.inset(u, 0.04, 0.072, 0.91, 0.055, M, K, 0.05)
            for k in range(3):
                skin.mark(u + 0.012, 0.125 + 0.29 * k, 0.05, 0.13, 0.079, F)
        # Recessed grab points on the swept fore-spars.
        for k in range(5):
            y = -21.3 + k * 0.74
            box(
                (side * (7.1 + k * 0.37), y, 0.46), (0.71, 0.29, 0.065), F, 0, Matrix.Rotation(-side * 0.43, 3, "Z")
            )
    # A service door on the forward dorsal plate and dark split pressure seal.
    for idx in (1, 2):
        face = Skin(spine, idx, 0, 0, 0.08)
        for u in (0.10, 0.87):
            face.mark(u, 0.035, 0.023, 0.93, 0.025, M)
    for j in range(3):
        face = Skin(spine, 1, 0, 0, 0.08)
        face.mark(0.30 + j * 0.15, 0.32, 0.1, 0.049, 0.037, F)
    face.door(0.27, 0.44, 0.46, 0.44, h=0.046, paint=S)
    # Aerials and two side-facing optical horns give scale to the dorsal airlock.
    for side in (-1, 1):
        x = side * 3.23
        rod((x, 24.2, 3.26), (x, 24.2, 4.98), 0.42, M, 10, 0.31)
        rod((x, 24.2, 4.98), (x, 24.2, 5.44), 0.28, W, 10, 0.23)
        rod((x, 24.2, 5.44), (x, 24.2, 6.22), 0.095, I, 8, 0.11)
        rod((x, 24.2, 6.22), (x, 24.2, 6.44), 0.14, A, 8)
        box((x, 24.18, 4.32), (0.26, 1.24, 0.44), R, 0.057)
